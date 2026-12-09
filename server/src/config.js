import 'dotenv/config';

function normalizeBaseUrl(value, env) {
  if (value && value.trim()) return value.trim().replace(/\/+$/, '');
  if (String(env || '').toLowerCase() === 'production') return 'https://api.saspay.me/api/v1';
  return 'https://sandbox-api.saspay.me/api/v1';
}

function parseList(value) {
  return String(value || '')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}

export const config = {
  port: Number(process.env.PORT || 3000),
  appUrl: (process.env.APP_URL || 'http://localhost:5500').replace(/\/+$/, ''),
  corsOrigins: parseList(process.env.CORS_ORIGINS),
  dataDir: process.env.DATA_DIR || './data',
  saspay: {
    apiKey: (process.env.SASPAY_API_KEY || '').trim(),
    baseUrl: normalizeBaseUrl(process.env.SASPAY_BASE_URL, process.env.SASPAY_ENV),
    webhookSecret: (process.env.SASPAY_WEBHOOK_SECRET || '').trim(),
    country: (process.env.SASPAY_COUNTRY || 'TG').toUpperCase(),
  },
  green: {
    instanceId: (process.env.GREEN_INSTANCE_ID || '').trim(),
    token: (process.env.GREEN_API_TOKEN || '').trim(),
    chatId: (process.env.GREEN_CHAT_ID || '').trim(),
  },
  formspree: {
    endpoint: (process.env.FORMSPREE_ENDPOINT || '').trim(),
  },
  meta: {
    pixelId: (process.env.META_PIXEL_ID || '').trim(),
    token: (process.env.META_CAPI_TOKEN || '').trim(),
  },
};

export function validateConfig() {
  const warnings = [];
  if (!config.saspay.apiKey) {
    warnings.push('SASPAY_API_KEY absente : les paiements renverront 503 et les tarifs viendront du catalogue statique.');
  } else if (config.saspay.apiKey.startsWith('sk_live_')) {
    warnings.push('SASPAY_API_KEY est une clé LIVE : transactions réelles. Utilisez sk_test_... en développement.');
  }
  if (!config.saspay.webhookSecret) {
    warnings.push('SASPAY_WEBHOOK_SECRET absente : les webhooks seront rejetés (403).');
  }
  return warnings;
}
