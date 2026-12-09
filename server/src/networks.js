/**
 * Catalogue des réseaux MOBILE MONEY uniquement.
 * - `card`, `crypto` et `allbanks_ng` (virement) sont volontairement exclus :
 *   l'utilisateur ne veut QUE du mobile money.
 * - La liste réelle et à jour vient de GET /pricing/my-rates/ (SasPay).
 *   Ce catalogue sert de repli si l'API est injoignable (UX uniquement).
 */

const EXCLUDED_NETWORKS = new Set(['card', 'crypto', 'allbanks_ng']);

export const MOBILE_MONEY_CATALOG = [
  // Togo
  { country: 'TG', currency: 'XOF', network: 'moov_tg', name: 'Moov Money Togo' },
  { country: 'TG', currency: 'XOF', network: 'togocel', name: 'Togocel Money' },
  // Bénin
  { country: 'BJ', currency: 'XOF', network: 'mtn_bj', name: 'MTN MoMo Bénin' },
  { country: 'BJ', currency: 'XOF', network: 'moov_bj', name: 'Moov Money Bénin' },
  { country: 'BJ', currency: 'XOF', network: 'celtiis_bj', name: 'Celtiis Cash Bénin' },
  // Côte d'Ivoire
  { country: 'CI', currency: 'XOF', network: 'orange_ci', name: 'Orange Money CI' },
  { country: 'CI', currency: 'XOF', network: 'mtn_ci', name: 'MTN MoMo CI' },
  { country: 'CI', currency: 'XOF', network: 'moov_ci', name: 'Moov Money CI' },
  { country: 'CI', currency: 'XOF', network: 'wave_ci', name: 'Wave CI' },
  // Sénégal
  { country: 'SN', currency: 'XOF', network: 'orange_sn', name: 'Orange Money Sénégal' },
  { country: 'SN', currency: 'XOF', network: 'wave_sn', name: 'Wave Sénégal' },
  { country: 'SN', currency: 'XOF', network: 'freemoney_sn', name: 'Free Money Sénégal' },
  { country: 'SN', currency: 'XOF', network: 'wizall_sn', name: 'Wizall Sénégal' },
  // Burkina Faso
  { country: 'BF', currency: 'XOF', network: 'orange_bf', name: 'Orange Money Burkina' },
  { country: 'BF', currency: 'XOF', network: 'moov_bf', name: 'Moov Money Burkina' },
  // Mali
  { country: 'ML', currency: 'XOF', network: 'orange_ml', name: 'Orange Money Mali' },
  { country: 'ML', currency: 'XOF', network: 'moov_ml', name: 'Moov Money Mali' },
  { country: 'ML', currency: 'XOF', network: 'mobi_cash_ml', name: 'Mobi Cash Mali' },
  // Niger
  { country: 'NE', currency: 'XOF', network: 'airtel_ne', name: 'Airtel Money Niger' },
];

/**
 * Normalise la réponse de GET /pricing/my-rates/ en liste d'opérateurs mobile money.
 * @param {Array} rates
 * @param {string|null} country  code ISO2, ou null pour tous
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

    seen.add(rate.network_code);
    result.push({
      country: String(rate.country_code || '').toUpperCase(),
      currency: rate.currency || 'XOF',
      network: rate.network_code,
      name: rate.network_name || rate.network_code,
      otp_required: Boolean(rate.payin.otp_required),
      otp_instructions: rate.payin.otp_instructions || '',
    });
  }

  return result;
}

/** Repli statique (sans OTP connu) filtré par pays. */
export function staticCatalog(country) {
  const wanted = country && country !== 'ALL' ? String(country).toUpperCase() : null;
  return MOBILE_MONEY_CATALOG.filter((item) => !wanted || item.country === wanted).map((item) => ({
    ...item,
    otp_required: false,
    otp_instructions: '',
  }));
}
