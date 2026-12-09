/**
 * Client SasPay minimal et sûr.
 * - Clé API uniquement côté serveur.
 * - Montants en chaînes décimales (gérées par l'appelant via toDecimalString).
 * - Retry UNIQUEMENT sur 429 / 5xx / erreurs réseau, avec backoff exponentiel.
 * - Ne rejoue jamais un 4xx métier (401, 403, 404, 409, 422).
 *   ⚠️ Les retries de POST monétaires ne sont sûrs QUE grâce à l'Idempotency-Key
 *   fournie par l'appelant (stable par intention).
 */

const DEFAULT_TIMEOUT_MS = 20000;
const MAX_ATTEMPTS = 4;

export class SasPayError extends Error {
  constructor(message, { status = 0, code = null, body = null } = {}) {
    super(message);
    this.name = 'SasPayError';
    this.status = status;
    this.code = code;
    this.body = body;
  }
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function backoffMs(attempt) {
  const base = Math.min(8000, 500 * 2 ** (attempt - 1));
  return base + Math.floor(Math.random() * 250);
}

function parseRetryAfter(value) {
  if (!value) return null;
  const seconds = Number(value);
  if (Number.isFinite(seconds) && seconds >= 0) return Math.min(15000, seconds * 1000);
  const date = Date.parse(value);
  if (Number.isFinite(date)) return Math.max(0, Math.min(15000, date - Date.now()));
  return null;
}

function extractCode(payload) {
  if (!payload || typeof payload !== 'object') return null;
  return payload?.error?.code || payload?.code || null;
}

function extractMessage(payload, status) {
  if (payload && typeof payload === 'object') {
    if (payload?.error?.message) return payload.error.message;
    if (payload?.message) return payload.message;
    const firstKey = Object.keys(payload)[0];
    if (firstKey && Array.isArray(payload[firstKey]) && payload[firstKey][0]) {
      return `${firstKey}: ${payload[firstKey][0]}`;
    }
  }
  return `Erreur SasPay (HTTP ${status}).`;
}

/** Déballe l'enveloppe éventuelle { success, data } — les endpoints SasPay renvoient souvent l'objet brut. */
export function unwrap(payload) {
  if (payload && typeof payload === 'object' && payload.success === true && payload.data !== undefined) {
    return payload.data;
  }
  return payload;
}

export function createSasPayClient({ apiKey, baseUrl, timeoutMs = DEFAULT_TIMEOUT_MS }) {
  if (!apiKey) {
    throw new Error('createSasPayClient : clé API manquante.');
  }
  const base = String(baseUrl).replace(/\/+$/, '');

  async function request(path, { method = 'GET', body, idempotencyKey, retry = true } = {}) {
    const url = `${base}${path}`;
    const headers = {
      Authorization: `Bearer ${apiKey}`,
      Accept: 'application/json',
    };
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    if (idempotencyKey) headers['Idempotency-Key'] = idempotencyKey;

    const maxAttempts = retry ? MAX_ATTEMPTS : 1;
    let lastError = null;

    for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      let response;

      try {
        response = await fetch(url, {
          method,
          headers,
          body: body !== undefined ? JSON.stringify(body) : undefined,
          signal: controller.signal,
        });
      } catch (error) {
        clearTimeout(timer);
        lastError = new SasPayError(
          error.name === 'AbortError' ? 'Délai dépassé en contactant SasPay.' : `Réseau SasPay indisponible : ${error.message}`,
          { code: 'network_error' },
        );
        if (attempt < maxAttempts) {
          await sleep(backoffMs(attempt));
          continue;
        }
        throw lastError;
      }
      clearTimeout(timer);

      const text = await response.text();
      let payload = null;
      if (text) {
        try {
          payload = JSON.parse(text);
        } catch {
          payload = text;
        }
      }

      if (response.ok) return payload;

      const code = extractCode(payload);
      const message = extractMessage(payload, response.status);
      const retryable = response.status === 429 || response.status >= 500;

      if (retryable && attempt < maxAttempts) {
        lastError = new SasPayError(message, { status: response.status, code, body: payload });
        const wait = parseRetryAfter(response.headers.get('retry-after')) ?? backoffMs(attempt);
        await sleep(wait);
        continue;
      }

      throw new SasPayError(message, { status: response.status, code, body: payload });
    }

    throw lastError || new SasPayError('Échec SasPay inconnu.');
  }

  return {
    /** GET /pricing/my-rates/ — tarifs et exigences OTP par réseau. */
    listMyRates: () => request('/pricing/my-rates/'),
    /** GET /exchange-rates/ — taux de conversion (lecture seule), paginé. */
    listExchangeRates: (page = 1) => request(`/exchange-rates/?page=${page}&page_size=100`),
    /** POST /payments/softpay/ — initiation d'un paiement mobile money. */
    softpay: (payload, idempotencyKey) =>
      request('/payments/softpay/', { method: 'POST', body: payload, idempotencyKey }),
    /** GET /payments/{payment_id}/verify/ — source de vérité du statut. */
    verifyPayment: (paymentId) => request(`/payments/${encodeURIComponent(paymentId)}/verify/`),
    /** POST /payments/{payment_id}/confirm-otp/ — OTP post-push si le réseau l'exige. */
    confirmOtp: (paymentId, otp, idempotencyKey) =>
      request(`/payments/${encodeURIComponent(paymentId)}/confirm-otp/`, {
        method: 'POST',
        body: { otp },
        idempotencyKey,
      }),
  };
}
