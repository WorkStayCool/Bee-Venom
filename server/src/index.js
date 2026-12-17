import express from 'express';
import crypto from 'node:crypto';
import path from 'node:path';

import { config, validateConfig } from './config.js';
import { SasPayError, createSasPayClient, unwrap } from './saspay.js';
import { OrderStore } from './orders.js';
import {
  MAX_ORDER_QUANTITY,
  PACK_QUANTITY,
  computeOrderPriceForQuantity,
  toDecimalString,
} from './money.js';
import { buildNetworkCatalog, staticCatalog } from './networks.js';
import { getRateGraph, quoteFromXof, ratesForCurrencies } from './currency.js';
import { createNotifier } from './notify.js';
import { createMetaCapi } from './meta.js';
import { verifyWebhookSignature } from './webhook.js';

const app = express();
app.disable('x-powered-by');
// Derrière un proxy (Render, Railway, Nginx...), nécessaire pour req.ip réel.
if (process.env.TRUST_PROXY === '1') app.set('trust proxy', 1);

const store = new OrderStore(path.resolve(config.dataDir, 'orders.json'));
const notifier = createNotifier(config);
const metaCapi = createMetaCapi({
  pixelId: config.meta.pixelId,
  token: config.meta.token,
  appUrl: config.appUrl,
});
const saspay = config.saspay.apiKey
  ? createSasPayClient({ apiKey: config.saspay.apiKey, baseUrl: config.saspay.baseUrl })
  : null;

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
class HttpError extends Error {
  constructor(status, message, code = 'error') {
    super(message);
    this.status = status;
    this.code = code;
  }
}

const asyncHandler = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

/**
 * Limiteur de débit en mémoire (suffisant pour un seul processus).
 * ⚠️ Pour plusieurs instances, utiliser un store partagé (Redis).
 */
function createRateLimiter({ windowMs, max, message }) {
  const hits = new Map();

  setInterval(() => {
    const now = Date.now();
    for (const [key, entry] of hits) {
      if (entry.resetAt <= now) hits.delete(key);
    }
  }, windowMs).unref();

  return (req, res, next) => {
    const key = `${req.ip}|${req.baseUrl}${req.path}`;
    const now = Date.now();
    let entry = hits.get(key);
    if (!entry || entry.resetAt <= now) {
      entry = { count: 0, resetAt: now + windowMs };
      hits.set(key, entry);
    }
    entry.count += 1;

    if (entry.count > max) {
      res.set('Retry-After', String(Math.ceil((entry.resetAt - now) / 1000)));
      return res.status(429).json({ error: message, code: 'rate_limited' });
    }
    next();
  };
}

const orderLimiter = createRateLimiter({
  windowMs: 10 * 60 * 1000,
  max: 6,
  message: 'Trop de commandes en peu de temps. Réessayez dans quelques minutes.',
});
const payLimiter = createRateLimiter({
  windowMs: 10 * 60 * 1000,
  max: 10,
  message: 'Trop de tentatives de paiement. Réessayez dans quelques minutes.',
});

/** Réponse publique d'une commande : aucune donnée sensible (ni PII utile à un tiers). */
function publicOrder(order) {
  return {
    id: order.id,
    status: order.status,
    pack: order.pack,
    quantity: order.quantity,
    unitPrice: order.unitPrice,
    totalAmount: order.totalAmount,
    currency: order.currency,
    promo: order.promo,
    paid: order.status === 'PAID',
    network: order.network,
    networkName: order.networkName,
    // Montant réellement demandé au réseau : peut être dans une devise locale
    // convertie depuis les FCFA (SASPAY_COUNTRY=ALL).
    chargeAmount: order.chargeAmount || order.totalAmount,
    chargeCurrency: order.chargeCurrency || order.currency,
    exchangeRate: order.exchangeRate || 1,
    paymentStatus: order.paymentStatus,
    reviewReason: order.reviewReason || null,
    createdAt: order.createdAt,
  };
}

function splitName(fullName) {
  const parts = String(fullName || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return { first_name: 'Client', last_name: 'BeeVenom' };
  if (parts.length === 1) return { first_name: parts[0], last_name: parts[0] };
  return { first_name: parts[0], last_name: parts.slice(1).join(' ') };
}

/**
 * Clé d'idempotence stable : dérivée de la commande + du payload monétaire.
 * - Même payload (retry réseau) => même clé => SasPay renvoie la réponse d'origine.
 * - Payload différent (ex. ajout d'OTP, changement d'opérateur) => clé différente.
 */
function idempotencyKeyFor(orderId, payload) {
  const fingerprint = crypto
    .createHash('sha256')
    .update(
      JSON.stringify({
        amount: payload.amount,
        currency: payload.currency,
        country: payload.country,
        network: payload.network,
        phone: payload.customer.phone,
        otp: payload.otp || '',
      }),
    )
    .digest('hex')
    .slice(0, 32);
  return `beevenom-${orderId}-${fingerprint}`;
}

// Cache court des réseaux SasPay (évite un appel API par requête).
let ratesCache = { at: 0, country: null, data: [] };
const RATES_TTL_MS = 60000;

async function getMobileMoneyNetworks(country) {
  const wanted = country === 'ALL' ? 'ALL' : String(country || 'TG').toUpperCase();

  if (saspay) {
    if (ratesCache.country === wanted && Date.now() - ratesCache.at < RATES_TTL_MS) {
      return { networks: ratesCache.data, source: 'saspay' };
    }
    try {
      const raw = unwrap(await saspay.listMyRates());
      const networks = buildNetworkCatalog(raw, wanted);
      if (networks.length > 0) {
        ratesCache = { at: Date.now(), country: wanted, data: networks };
        return { networks, source: 'saspay' };
      }
    } catch (error) {
      console.warn('[SasPay] my-rates indisponible :', error.message);
    }
  }

  return { networks: staticCatalog(wanted), source: 'fallback' };
}

async function resolveNetwork(networkCode, country) {
  const { networks } = await getMobileMoneyNetworks(country);
  return networks.find((item) => item.network === networkCode) || null;
}

/** Marque la commande payée une seule fois (idempotent) et notifie le vendeur. */
async function markPaid(order, transaction) {
  // Défense en profondeur : le montant vérifié doit correspondre au montant attendu.
  // Attention : avec une devise locale (GHS, KES...), le montant demandé au réseau
  // est `chargeAmount` (converti), pas `totalAmount` (FCFA).
  const expected = Number(order.chargeAmount || order.totalAmount);
  const received = Number(transaction?.requested_amount ?? transaction?.amount);

  if (Number.isFinite(received) && Number.isFinite(expected) && Math.abs(received - expected) > 0.01) {
    console.error(
      `[paiement] montant incohérent commande ${order.id} : attendu ${expected}, reçu ${received}`,
    );
    const alreadyFlagged = order.status === 'REVIEW' && order.reviewReason === 'amount_mismatch';
    const flagged = await store.update(order.id, {
      status: 'REVIEW',
      paymentStatus: transaction?.status || 'SUCCESS',
      netAmount: transaction?.net_amount ?? null,
      chargedAmount: transaction?.debited_amount ?? null,
      reviewReason: 'amount_mismatch',
    });
    if (!alreadyFlagged) {
      notifier.orderMismatch(flagged, transaction).catch((error) => console.error('[notify] mismatch :', error.message));
    }
    return flagged;
  }

  const patch = {
    status: 'PAID',
    paymentStatus: 'SUCCESS',
    paidAt: new Date().toISOString(),
    netAmount: transaction?.net_amount ?? transaction?.netAmount ?? null,
    chargedAmount: transaction?.debited_amount ?? transaction?.charged ?? null,
    reviewReason: null,
  };
  const { order: updated, firstTime } = await store.deliver(order.id, patch);
  if (firstTime) {
    notifier.orderPaid(updated).catch((error) => console.error('[notify] orderPaid :', error.message));
    // Conversions API : même event_id que le Pixel navigateur (déduplication Meta).
    metaCapi.sendPurchase(updated).catch((error) => console.error('[Meta CAPI] :', error.message));
  }
  return updated;
}

/**
 * Vérifie le paiement en cours auprès de SasPay et synchronise la commande.
 * Ne lève pas pour les indisponibilités (réseau, 404, 5xx) : on garde le dernier état connu.
 */
async function syncPayment(order) {
  if (!saspay || !order.paymentId || order.status === 'PAID') return order;
  try {
    const transaction = unwrap(await saspay.verifyPayment(order.paymentId));
    const status = transaction?.status;
    if (status === 'SUCCESS') return await markPaid(order, transaction);
    if (status === 'FAILED' || status === 'CANCELLED') {
      return await store.update(order.id, { status: 'FAILED', paymentStatus: status });
    }
    if (status) return await store.update(order.id, { paymentStatus: status });
    return order;
  } catch (error) {
    const status = error instanceof SasPayError ? error.status : 0;
    if (!(status === 0 || status === 404 || status >= 500)) throw error;
    console.warn('[SasPay] verify indisponible :', error.message);
    return order;
  }
}

// ---------------------------------------------------------------------------
// Middlewares
// ---------------------------------------------------------------------------
const allowedOrigins = new Set(config.corsOrigins);
try {
  allowedOrigins.add(new URL(config.appUrl).origin);
} catch {
  /* APP_URL invalide : ignoré */
}

app.use((req, res, next) => {
  const origin = req.get('Origin');
  const isLocalhost = origin && /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);
  if (origin && (allowedOrigins.has(origin) || isLocalhost)) {
    res.set('Access-Control-Allow-Origin', origin);
    res.set('Vary', 'Origin');
    res.set('Access-Control-Allow-Headers', 'Content-Type, Accept');
    res.set('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  }
  if (req.method === 'OPTIONS') return res.sendStatus(204);
  next();
});

// Webhook : capture du corps BRUT quel que soit le Content-Type, AVANT le parseur JSON.
// La signature porte sur les octets exacts reçus, jamais sur une re-sérialisation.
app.use('/webhooks/saspay', express.raw({ type: () => true, limit: '1mb' }));

// `verify` conserve aussi le corps brut pour les autres routes JSON.
app.use(
  express.json({
    limit: '1mb',
    verify: (req, _res, buffer) => {
      req.rawBody = buffer;
    },
  }),
);

// ---------------------------------------------------------------------------
// Routes
// ---------------------------------------------------------------------------
app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    saspayConfigured: Boolean(saspay),
    webhookConfigured: Boolean(config.saspay.webhookSecret),
    metaCapiConfigured: metaCapi.enabled,
    notifications: {
      whatsapp: Boolean(config.green.instanceId && config.green.token && config.green.chatId),
      email: Boolean(config.formspree.endpoint),
    },
    country: config.saspay.country,
    environment: config.saspay.baseUrl.includes('sandbox')
      ? 'sandbox'
      : config.saspay.baseUrl.includes('api.saspay.me')
        ? 'live'
        : 'custom',
  });
});

/** Opérateurs mobile money disponibles (jamais card/crypto). */
app.get(
  '/api/payment-options',
  asyncHandler(async (req, res) => {
    const country = String(req.query.country || config.saspay.country || 'TG').toUpperCase();
    const { networks, source } = await getMobileMoneyNetworks(country);

    // Taux « 1 unité de devise = X FCFA » pour afficher un aperçu du montant local.
    // Si SasPay est indisponible, on renvoie simplement xof_rate: null (le backend
    // refusera de convertir au moment du paiement, sans jamais inventer un taux).
    let xofRates = {};
    if (saspay) {
      try {
        xofRates = ratesForCurrencies(await getRateGraph(saspay), networks.map((item) => item.currency));
      } catch (error) {
        console.warn('[SasPay] taux de change indisponibles :', error.message);
      }
    }

    res.json({
      country,
      source,
      networks: networks.map((item) => ({
        ...item,
        xof_rate: item.currency === 'XOF' ? 1 : (xofRates[item.currency] ?? null),
      })),
    });
  }),
);

/** Crée une commande. Le montant est calculé côté serveur, jamais fourni par le client. */
app.post(
  '/api/orders',
  orderLimiter,
  asyncHandler(async (req, res) => {
    const body = req.body || {};
    const customer = body.customer || {};
    const pack = String(body.pack || '').toLowerCase();
    const rawQuantity = body.quantity;
    const hasQuantity = rawQuantity !== undefined && rawQuantity !== null && rawQuantity !== '';
    const nom = String(customer.nom || '').trim();
    const telephone = String(customer.telephone || '').trim();
    const adresse = String(customer.adresse || '').trim();
    const email = String(customer.email || '').trim();

    // Quantité libre (1 à 50), ou ancien format par nom de pack.
    let quantity;
    if (hasQuantity) {
      if (typeof rawQuantity !== 'number' && !/^\d+$/.test(String(rawQuantity).trim())) {
        throw new HttpError(422, 'Quantité invalide.', 'invalid_quantity');
      }
      quantity = Number(rawQuantity);
      if (!Number.isInteger(quantity) || quantity < 1 || quantity > MAX_ORDER_QUANTITY) {
        throw new HttpError(
          422,
          `Quantité invalide (1 à ${MAX_ORDER_QUANTITY} produits).`,
          'invalid_quantity',
        );
      }
    } else if (PACK_QUANTITY[pack]) {
      quantity = PACK_QUANTITY[pack];
    } else {
      throw new HttpError(422, 'Offre invalide.', 'invalid_pack');
    }

    if (nom.length < 2) throw new HttpError(422, 'Nom complet requis.', 'invalid_name');
    if (telephone.replace(/\D/g, '').length < 8) {
      throw new HttpError(422, 'Numéro de téléphone invalide.', 'invalid_phone');
    }
    if (adresse.length < 3) throw new HttpError(422, 'Adresse de livraison requise.', 'invalid_address');
    if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
      throw new HttpError(422, 'Adresse email invalide.', 'invalid_email');
    }

    const price = computeOrderPriceForQuantity(quantity);
    const order = {
      id: crypto.randomUUID(),
      createdAt: new Date().toISOString(),
      status: 'PENDING',
      delivered: false,
      customer: { nom, telephone, adresse, email },
      pack: price.pack,
      quantity: price.quantity,
      unitPrice: price.unit,
      totalAmount: toDecimalString(price.total),
      currency: price.currency,
      promo: price.promo,
      paymentId: null,
      network: null,
      networkName: null,
      country: null,
      paymentStatus: null,
      checkoutUrl: '',
      instructions: '',
      lastPaymentError: null,
      // Contexte navigateur pour la Conversions API Meta (améliore le matching
      // des campagnes). Jamais exposé par publicOrder().
      clientIp: req.ip || null,
      clientUserAgent: (req.get('user-agent') || '').slice(0, 400),
      fbp: String(body.fbp || '').slice(0, 200) || null,
      fbc: String(body.fbc || '').slice(0, 200) || null,
    };

    await store.create(order);
    notifier.orderCreated(order).catch((error) => console.error('[notify] orderCreated :', error.message));

    res.status(201).json({ order: publicOrder(order) });
  }),
);

/** Initie le paiement mobile money (softpay) pour une commande. */
app.post(
  '/api/orders/:id/pay',
  payLimiter,
  asyncHandler(async (req, res) => {
    let order = await store.get(req.params.id);
    if (!order) throw new HttpError(404, 'Commande introuvable.', 'order_not_found');

    if (order.status === 'PAID') {
      return res.json({
        payment: { id: order.paymentId, status: 'SUCCESS', checkout_url: '', instructions: '' },
        order: publicOrder(order),
      });
    }

    // Un paiement existe déjà : on vérifie son état réel AVANT toute nouvelle intention.
    // - SUCCESS  => commande payée, aucun nouveau débit
    // - PENDING  => on renvoie l'intention existante (même checkout_url / même push)
    // - FAILED   => on autorise une nouvelle tentative
    if (order.paymentId) {
      order = await syncPayment(order);

      if (order.status === 'PAID') {
        return res.json({
          payment: { id: order.paymentId, status: 'SUCCESS', checkout_url: '', instructions: '' },
          order: publicOrder(order),
        });
      }
      if (order.paymentStatus === 'PENDING') {
        return res.json({
          payment: {
            id: order.paymentId,
            status: order.paymentStatus,
            checkout_url: order.checkoutUrl || '',
            instructions: order.instructions || '',
          },
          order: publicOrder(order),
          reused: true,
        });
      }
    }
    if (!saspay) {
      throw new HttpError(503, 'Le paiement SasPay n’est pas configuré sur le serveur.', 'saspay_not_configured');
    }

    const { network, phone, otp } = req.body || {};
    const networkCode = String(network || '').trim();
    if (!networkCode) throw new HttpError(422, 'Choisissez un opérateur mobile money.', 'missing_network');

    const net = await resolveNetwork(networkCode, config.saspay.country);
    if (!net) throw new HttpError(422, 'Opérateur mobile money indisponible.', 'invalid_network');

    const msisdn = String(phone || order.customer.telephone || '').trim();
    if (msisdn.replace(/\D/g, '').length < 8) {
      throw new HttpError(422, 'Numéro de téléphone invalide.', 'invalid_phone');
    }

    const { first_name, last_name } = splitName(order.customer.nom);

    // Conversion FCFA -> devise du réseau quand le pays choisi n'utilise pas le XOF
    // (SASPAY_COUNTRY=ALL : GHS, KES, NGN, XAF, USD...). Taux uniquement fournis
    // par SasPay : si aucun chemin de conversion, on refuse au lieu d'inventer.
    let quote = {
      amount: toDecimalString(Number(order.totalAmount)),
      currency: order.currency || 'XOF',
      rate: 1,
      exact: true,
    };
    if (quote.currency !== net.currency) {
      try {
        quote = quoteFromXof(Number(order.totalAmount), net.currency, await getRateGraph(saspay));
      } catch (error) {
        throw new HttpError(error.status || 502, error.message, error.code || 'currency_conversion_failed');
      }
    }
    if (net.minAmount != null && Number(quote.amount) < net.minAmount) {
      throw new HttpError(
        422,
        `Le montant minimum accepté par ${net.name} est de ${net.minAmount} ${net.currency}.`,
        'amount_below_minimum',
      );
    }

    const payload = {
      amount: quote.amount,
      currency: quote.currency,
      country: net.country,
      network: net.network,
      description: `Bee Venom ${order.pack} x${order.quantity}`.slice(0, 255),
      customer: {
        email: order.customer.email || `commande-${order.id}@beevenom.local`,
        first_name,
        last_name,
        phone: msisdn,
      },
      metadata: { order_id: order.id, pack: order.pack, quantity: order.quantity },
      return_url: `${config.appUrl}/?order=${encodeURIComponent(order.id)}`,
    };
    if (otp && String(otp).trim()) payload.otp = String(otp).trim();

    const idempotencyKey = idempotencyKeyFor(order.id, payload);

    let data;
    try {
      data = unwrap(await saspay.softpay(payload, idempotencyKey));
    } catch (error) {
      if (error instanceof SasPayError) {
        await store.update(order.id, {
          lastPaymentError: {
            code: error.code || null,
            message: error.message,
            at: new Date().toISOString(),
          },
        });
        const status = error.status && error.status >= 400 && error.status < 500 ? error.status : 502;
        throw new HttpError(status, error.message, error.code || 'saspay_error');
      }
      throw error;
    }

    const paymentId = data?.id || data?.payment_id || null;
    const updated = await store.update(order.id, {
      paymentId,
      network: net.network,
      networkName: net.name,
      country: net.country,
      // `currency` reste la devise de référence de la commande (XOF) ;
      // le montant réellement demandé au réseau est `chargeAmount` / `chargeCurrency`.
      chargeAmount: quote.amount,
      chargeCurrency: quote.currency,
      exchangeRate: quote.rate,
      paymentStatus: data?.status || 'PENDING',
      checkoutUrl: data?.checkout_url || '',
      instructions: data?.instructions || '',
      lastPaymentError: null,
    });

    return res.json({
      payment: {
        id: paymentId,
        status: data?.status || 'PENDING',
        checkout_url: data?.checkout_url || '',
        instructions: data?.instructions || '',
      },
      order: publicOrder(updated),
    });
  }),
);

/**
 * Confirme un paiement par OTP POST-push (SMS).
 * Concerne uniquement les réseaux qui envoient un code APRÈS la demande de paiement
 * (ex. Coris Bénin, Wizall Sénégal). L'OTP PRÉ-paiement, lui, est envoyé dans le softpay.
 */
app.post(
  '/api/orders/:id/confirm-otp',
  asyncHandler(async (req, res) => {
    const order = await store.get(req.params.id);
    if (!order) throw new HttpError(404, 'Commande introuvable.', 'order_not_found');
    if (order.status === 'PAID') return res.json({ order: publicOrder(order) });
    if (!saspay) throw new HttpError(503, 'Le paiement SasPay n’est pas configuré sur le serveur.', 'saspay_not_configured');
    if (!order.paymentId) {
      throw new HttpError(409, 'Aucun paiement en cours pour cette commande.', 'no_pending_payment');
    }

    const otp = String((req.body || {}).otp || '').trim();
    if (!/^\d{4,8}$/.test(otp)) {
      throw new HttpError(422, 'Code OTP invalide (4 à 8 chiffres).', 'invalid_otp');
    }

    const fingerprint = crypto
      .createHash('sha256')
      .update(`${order.id}:${order.paymentId}:${otp}`)
      .digest('hex')
      .slice(0, 32);

    try {
      unwrap(await saspay.confirmOtp(order.paymentId, otp, `beevenom-otp-${order.id}-${fingerprint}`));
    } catch (error) {
      if (error instanceof SasPayError) {
        const status = error.status && error.status >= 400 && error.status < 500 ? error.status : 502;
        throw new HttpError(status, error.message, error.code || 'saspay_error');
      }
      throw error;
    }

    // Confirmation = vérification serveur : on ne se fie jamais à la réponse de confirm-otp.
    const updated = await syncPayment(order);

    res.json({ order: publicOrder(updated) });
  }),
);

/** Statut d'une commande : vérifie TOUJOURS auprès de SasPay avant de livrer. */
app.get(
  '/api/orders/:id/status',
  asyncHandler(async (req, res) => {
    const order = await store.get(req.params.id);
    if (!order) throw new HttpError(404, 'Commande introuvable.', 'order_not_found');

    res.json({ order: publicOrder(await syncPayment(order)) });
  }),
);

/**
 * Webhook SasPay.
 *
 * - La sonde du dashboard SasPay (validation d'URL, aperçu) se fait en GET/HEAD :
 *   elle DOIT répondre 2xx pour que le dashboard affiche le signing_secret.
 * - Les vraies livraisons arrivent en POST : signature HMAC vérifiée sur le corps
 *   brut + fenêtre de 300 s, réponse 2xx rapide, traitement asynchrone idempotent.
 * - Les événements de test (`webhook.test`, corps vide, événement inconnu SANS
 *   signature) sont acquittés 200 mais ne déclenchent AUCUNE action. Cela permet
 *   de créer le webhook avant de connaître le secret, sans jamais livrer sur une
 *   requête non authentifiée.
 */
app.get('/webhooks/saspay', (_req, res) => {
  res.json({
    ok: true,
    service: 'beevenom-saspay-webhook',
    webhookConfigured: Boolean(config.saspay.webhookSecret),
  });
});

app.post('/webhooks/saspay', (req, res) => {
  const signature = req.get('X-Webhook-Signature') || '';
  const timestamp = req.get('X-Webhook-Timestamp') || '';
  const headerEvent = req.get('X-Webhook-Event') || '';

  const rawBody = Buffer.isBuffer(req.body) ? req.body : req.rawBody || Buffer.from('');

  let payload = null;
  try {
    payload = JSON.parse(rawBody.toString('utf8'));
  } catch {
    payload = null;
  }

  const event = payload?.event || headerEvent || '';
  // Sonde/validation : pas d'événement métier → aucune conséquence possible.
  const isProbe = !event || event.startsWith('webhook.');

  if (!config.saspay.webhookSecret) {
    console.error('[webhook] SASPAY_WEBHOOK_SECRET manquante.');
    if (isProbe) {
      return res.status(200).json({ received: true, verified: false, webhookConfigured: false });
    }
    return res.status(503).json({ error: 'webhook_not_configured' });
  }

  if (!verifyWebhookSignature(rawBody, signature, timestamp, config.saspay.webhookSecret)) {
    if (isProbe) {
      console.warn('[webhook] sonde/test non signé(e) acquitté(e), aucune action.');
      return res.status(200).json({ received: true, verified: false });
    }
    return res.status(403).json({ error: 'invalid_signature' });
  }

  if (!payload) {
    return res.status(400).json({ error: 'invalid_json' });
  }

  res.status(200).json({ received: true });

  const data = payload?.data || {};
  setImmediate(() => {
    handleWebhookEvent(event, data).catch((error) => console.error('[webhook] traitement :', error.message));
  });
});

async function handleWebhookEvent(event, data) {
  const paymentId = data?.id || data?.payment_id || null;
  if (!paymentId) return;

  const order = await store.findByPaymentId(paymentId);
  if (!order) return;

  if (event === 'transaction.success') {
    if (!saspay) return;

    // On ne fait JAMAIS confiance au payload seul : /verify/ est la source de vérité.
    // En cas d'échec de vérification, l'event n'est PAS marqué traité : la livraison
    // reste possible via le polling frontend ou un renvoi manuel depuis le dashboard.
    let transaction;
    try {
      transaction = unwrap(await saspay.verifyPayment(paymentId));
    } catch (error) {
      console.error('[webhook] verify échouée, event non consommé :', error.message);
      return;
    }

    if (transaction?.status === 'SUCCESS') {
      // markPaid est idempotent (notifications/conversions envoyées une seule fois).
      await markPaid(order, transaction);
    }
    await store.markEventProcessed(`transaction.success:${paymentId}`);
    return;
  }

  if (event === 'transaction.failed' || event === 'transaction.cancelled') {
    const firstTime = await store.markEventProcessed(`${event}:${paymentId}:${data?.status || ''}`);
    if (!firstTime) return;
    if (order.status === 'PAID') return; // un succès vérifié prime
    await store.update(order.id, {
      status: 'FAILED',
      paymentStatus: data?.status || 'FAILED',
    });
    return;
  }

  // transaction.created et webhook.test : rien à faire (accusé de réception déjà envoyé).
}

// ---------------------------------------------------------------------------
// Erreurs
// ---------------------------------------------------------------------------
app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'Route inconnue.', code: 'not_found' });
});

app.use((err, _req, res, _next) => {
  const status = Number(err.status) || 500;
  // 503 = configuration manquante côté serveur : le message est utile au client.
  // Les autres 5xx sont masqués pour ne rien fuiter.
  const hideDetails = status >= 500 && status !== 503;
  if (status >= 500 && status !== 503) console.error('[serveur]', err);
  res.status(status).json({
    error: hideDetails ? 'Erreur interne du serveur.' : err.message,
    code: err.code || 'error',
  });
});

// ---------------------------------------------------------------------------
// Démarrage
// ---------------------------------------------------------------------------
app.listen(config.port, () => {
  console.log(`Bee-Venom SasPay backend : http://localhost:${config.port}`);
  console.log(`SasPay : ${config.saspay.baseUrl} | pays : ${config.saspay.country}`);
  console.log(`Webhook : POST /webhooks/saspay`);
  for (const warning of validateConfig()) console.warn(`⚠ ${warning}`);
});
