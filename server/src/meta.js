import crypto from 'node:crypto';

/**
 * Envoi d'événements Meta Conversions API (CAPI) côté serveur.
 * Le token n'est JAMAIS exposé au navigateur.
 *
 * Doc : https://developers.facebook.com/docs/marketing-api/conversions-api
 * - PII (email, téléphone, nom) doit être normalisée puis hachée en SHA-256.
 * - `event_id` partagé avec le Pixel navigateur permet à Meta de dédupliquer.
 */

const GRAPH_VERSION = 'v19.0';

function sha256(value) {
  return crypto.createHash('sha256').update(String(value).trim().toLowerCase()).digest('hex');
}

function normalizePhone(phone) {
  // Chiffres uniquement, avec indicatif. Ex. "+228 98 72 27 06" -> "22898722706"
  return String(phone || '').replace(/[^\d]/g, '');
}

function normalizeName(name) {
  return String(name || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '');
}

export function createMetaCapi(config) {
  const enabled = Boolean(config.pixelId && config.token);
  const endpoint = enabled
    ? `https://graph.facebook.com/${GRAPH_VERSION}/${config.pixelId}/events?access_token=${encodeURIComponent(config.token)}`
    : null;

  /**
   * Envoie un événement Purchase.
   * Ne lève jamais : une erreur CAPI ne doit pas impacter un paiement.
   */
  async function sendPurchase(order) {
    if (!enabled) return { skipped: true };

    const [first_name, ...rest] = String(order.customer?.nom || '')
      .trim()
      .split(/\s+/)
      .filter(Boolean);
    const last_name = rest.join(' ');

    const user_data = {
      ph: [sha256(normalizePhone(order.customer?.telephone))],
      country: [sha256(String(order.country || 'TG').toLowerCase())],
    };
    if (order.customer?.email) user_data.em = [sha256(order.customer.email)];
    if (first_name) user_data.fn = [sha256(normalizeName(first_name))];
    if (last_name) user_data.ln = [sha256(normalizeName(last_name))];
    // Signaux navigateur : améliorent nettement le taux de correspondance Meta.
    if (order.clientIp) user_data.client_ip_address = order.clientIp;
    if (order.clientUserAgent) user_data.client_user_agent = order.clientUserAgent;
    if (order.fbp) user_data.fbp = order.fbp;
    if (order.fbc) user_data.fbc = order.fbc;

    const body = {
      data: [
        {
          event_name: 'Purchase',
          event_time: Math.floor(Date.now() / 1000),
          // Même identifiant que l'événement Pixel côté navigateur (déduplication).
          event_id: `purchase-${order.id}`,
          action_source: 'website',
          event_source_url: `${config.appUrl}/`,
          user_data,
          custom_data: {
            currency: order.chargeCurrency || order.currency || 'XOF',
            value: Number(order.chargeAmount || order.totalAmount),
            content_name: `Bee Venom - ${order.pack}`,
            content_ids: ['beevenom'],
            content_type: 'product',
            num_items: order.quantity,
            order_id: order.id,
          },
        },
      ],
    };

    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      if (!response.ok) {
        const text = await response.text().catch(() => '');
        console.error(`[Meta CAPI] HTTP ${response.status} : ${text.slice(0, 300)}`);
        return { ok: false, status: response.status };
      }
      return { ok: true };
    } catch (error) {
      console.error('[Meta CAPI] réseau :', error.message);
      return { ok: false, error: error.message };
    }
  }

  return { enabled, sendPurchase };
}
