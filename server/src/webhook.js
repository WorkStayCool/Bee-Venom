import crypto from 'node:crypto';

const DEFAULT_TOLERANCE_SECONDS = 300;

/**
 * Vérifie un webhook SasPay selon la doc :
 * 1) l'horodatage ne doit pas s'écarter de plus de 300 s ;
 * 2) la signature HMAC SHA-256 doit être recalculée sur le CORPS BRUT,
 *    avec `${timestamp}.${rawBody}` comme message.
 *
 * @param {Buffer|string} rawBody corps brut reçu (jamais re-sérialisé)
 * @param {string} signatureHeader X-Webhook-Signature
 * @param {string|number} timestampHeader X-Webhook-Timestamp (secondes Unix)
 * @param {string} secret SASPAY_WEBHOOK_SECRET
 * @returns {boolean}
 */
export function verifyWebhookSignature(
  rawBody,
  signatureHeader,
  timestampHeader,
  secret,
  toleranceSeconds = DEFAULT_TOLERANCE_SECONDS,
) {
  if (!signatureHeader || !timestampHeader || !secret) return false;

  const timestamp = Number(timestampHeader);
  if (!Number.isFinite(timestamp)) return false;

  const now = Math.floor(Date.now() / 1000);
  if (Math.abs(now - timestamp) > toleranceSeconds) return false;

  const bodyBuffer = Buffer.isBuffer(rawBody) ? rawBody : Buffer.from(String(rawBody), 'utf8');
  const signed = Buffer.concat([
    Buffer.from(`${timestampHeader}.`, 'utf8'),
    bodyBuffer,
  ]);

  const expected = crypto.createHmac('sha256', secret).update(signed).digest('hex');

  const received = Buffer.from(String(signatureHeader), 'utf8');
  const expectedBuffer = Buffer.from(expected, 'utf8');
  if (received.length !== expectedBuffer.length) return false;

  return crypto.timingSafeEqual(received, expectedBuffer);
}
