/**
 * Catalogue des réseaux MOBILE MONEY uniquement.
 * - `card`, `crypto` et `allbanks_ng` (virement) sont volontairement exclus :
 *   l'utilisateur ne veut QUE du mobile money.
 * - La liste réelle et à jour vient de GET /pricing/my-rates/ (SasPay).
 *   Ce catalogue sert de repli si l'API est injoignable (UX uniquement).
 */

const EXCLUDED_NETWORKS = new Set(['card', 'crypto', 'allbanks_ng']);

const COUNTRY_NAMES = {
  TG: 'Togo',
  BJ: 'Bénin',
  CI: "Côte d'Ivoire",
  SN: 'Sénégal',
  BF: 'Burkina Faso',
  ML: 'Mali',
  NE: 'Niger',
};

export const MOBILE_MONEY_CATALOG = [
  // Togo
  { country: 'TG', countryName: 'Togo', currency: 'XOF', network: 'moov_tg', name: 'Moov Money Togo' },
  { country: 'TG', countryName: 'Togo', currency: 'XOF', network: 'togocel', name: 'Togocel Money' },
  // Bénin
  { country: 'BJ', countryName: 'Bénin', currency: 'XOF', network: 'mtn_bj', name: 'MTN MoMo Bénin' },
  { country: 'BJ', countryName: 'Bénin', currency: 'XOF', network: 'moov_bj', name: 'Moov Money Bénin' },
  { country: 'BJ', countryName: 'Bénin', currency: 'XOF', network: 'celtiis_bj', name: 'Celtiis Cash Bénin' },
  // Côte d'Ivoire
  { country: 'CI', countryName: "Côte d'Ivoire", currency: 'XOF', network: 'orange_ci', name: 'Orange Money CI' },
  { country: 'CI', countryName: "Côte d'Ivoire", currency: 'XOF', network: 'mtn_ci', name: 'MTN MoMo CI' },
  { country: 'CI', countryName: "Côte d'Ivoire", currency: 'XOF', network: 'moov_ci', name: 'Moov Money CI' },
  { country: 'CI', countryName: "Côte d'Ivoire", currency: 'XOF', network: 'wave_ci', name: 'Wave CI' },
  // Sénégal
  { country: 'SN', countryName: 'Sénégal', currency: 'XOF', network: 'orange_sn', name: 'Orange Money Sénégal' },
  { country: 'SN', countryName: 'Sénégal', currency: 'XOF', network: 'wave_sn', name: 'Wave Sénégal' },
  { country: 'SN', countryName: 'Sénégal', currency: 'XOF', network: 'freemoney_sn', name: 'Free Money Sénégal' },
  { country: 'SN', countryName: 'Sénégal', currency: 'XOF', network: 'wizall_sn', name: 'Wizall Sénégal' },
  // Burkina Faso
  { country: 'BF', countryName: 'Burkina Faso', currency: 'XOF', network: 'orange_bf', name: 'Orange Money Burkina' },
  { country: 'BF', countryName: 'Burkina Faso', currency: 'XOF', network: 'moov_bf', name: 'Moov Money Burkina' },
  // Mali
  { country: 'ML', countryName: 'Mali', currency: 'XOF', network: 'orange_ml', name: 'Orange Money Mali' },
  { country: 'ML', countryName: 'Mali', currency: 'XOF', network: 'moov_ml', name: 'Moov Money Mali' },
  { country: 'ML', countryName: 'Mali', currency: 'XOF', network: 'mobi_cash_ml', name: 'Mobi Cash Mali' },
  // Niger
  { country: 'NE', countryName: 'Niger', currency: 'XOF', network: 'airtel_ne', name: 'Airtel Money Niger' },
];

/**
 * Normalise la réponse de GET /pricing/my-rates/ en liste d'opérateurs mobile money.
 * @param {Array} rates
 * @param {string|null} country  code ISO2, ou 'ALL' / null pour tous
 */
export function buildNetworkCatalog(rates, country) {
  if (!Array.isArray(rates)) return [];
  const wanted = country && country !== 'ALL' ? String(country).toUpperCase() : null;

  const seen = new Set();
  const result = [];

  for (const rate of rates) {
    if (!rate || !rate.network_code) continue;
    if (EXCLUDED_NETWORKS.has(rate.network_code)) continue;
    if (!rate.payin || rate.payin.available === false) continue;
    if (wanted && String(rate.country_code || '').toUpperCase() !== wanted) continue;
    if (seen.has(rate.network_code)) continue;

    const tiers = Array.isArray(rate.payin.tiers) ? rate.payin.tiers : [];
    const mins = tiers.map((tier) => Number(tier?.min_amount)).filter(Number.isFinite);
    const maxs = tiers.map((tier) => Number(tier?.max_amount)).filter(Number.isFinite);

    seen.add(rate.network_code);
    result.push({
      country: String(rate.country_code || '').toUpperCase(),
      countryName: rate.country_name || COUNTRY_NAMES[String(rate.country_code || '').toUpperCase()] || String(rate.country_code || ''),
      currency: rate.currency || 'XOF',
      network: rate.network_code,
      name: rate.network_name || rate.network_code,
      otp_required: Boolean(rate.payin.otp_required),
      otp_instructions: rate.payin.otp_instructions || '',
      minAmount: mins.length > 0 ? Math.min(...mins) : null,
      maxAmount: maxs.length > 0 ? Math.max(...maxs) : null,
    });
  }

  return result;
}

/** Repli statique (sans OTP connu) filtré par pays. */
export function staticCatalog(country) {
  const wanted = country && country !== 'ALL' ? String(country).toUpperCase() : null;
  return MOBILE_MONEY_CATALOG.filter((item) => !wanted || item.country === wanted).map((item) => ({
    ...item,
    countryName: item.countryName || COUNTRY_NAMES[item.country] || item.country,
    otp_required: false,
    otp_instructions: '',
    minAmount: null,
    maxAmount: null,
  }));
}
