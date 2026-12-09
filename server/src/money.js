/**
 * Tarification Bee-Venom — SOURCE DE VÉRITÉ côté serveur.
 * Le montant envoyé à SasPay est TOUJOURS recalculé ici, jamais accepté du client.
 *
 * - 1 produit        : 25 000 FCFA
 * - 2+ produits      : 23 000 FCFA / unité
 * - Promo (fêtes)    : 20 000 FCFA (1) / 18 000 FCFA (2+)
 */

export const PRICING = {
  baseSingle: 25000,
  baseMulti: 23000,
  promoSingle: 20000,
  promoMulti: 18000,
};

/** Quantité associée à chaque offre (le client ne choisit que l'offre). */
export const PACK_QUANTITY = {
  simple: 1,
  promo: 2,
  famille: 5,
};

/**
 * Promo active selon la date :
 * - Fête de fin d'année : 1 nov → 3 janv
 * - Saint-Valentin      : 25 janv → 25 fév
 */
export function getCurrentPromo(now = new Date()) {
  const month = now.getMonth() + 1; // 1-12
  const day = now.getDate();

  if (month === 11 || month === 12 || (month === 1 && day <= 3)) {
    return {
      type: 'holiday',
      name: "Fête de fin d'année",
      single: PRICING.promoSingle,
      multi: PRICING.promoMulti,
    };
  }

  if ((month === 1 && day >= 25) || (month === 2 && day <= 25)) {
    return {
      type: 'valentine',
      name: 'Saint-Valentin',
      single: PRICING.promoSingle,
      multi: PRICING.promoMulti,
    };
  }

  return null;
}

/**
 * Calcule le prix d'une offre.
 * @param {string} pack  simple | promo | famille
 * @returns {{pack:string, quantity:number, unit:number, total:number, currency:string, promo:object|null}}
 */
export function computeOrderPrice(pack, now = new Date()) {
  const key = String(pack || '').toLowerCase();
  const quantity = PACK_QUANTITY[key];
  if (!quantity) {
    const error = new Error('Offre inconnue.');
    error.status = 422;
    error.code = 'invalid_pack';
    throw error;
  }

  const promo = getCurrentPromo(now);
  const unit = promo
    ? quantity === 1
      ? promo.single
      : promo.multi
    : quantity === 1
      ? PRICING.baseSingle
      : PRICING.baseMulti;

  return {
    pack: key,
    quantity,
    unit,
    total: unit * quantity,
    currency: 'XOF',
    promo: promo ? { type: promo.type, name: promo.name } : null,
  };
}

/**
 * SasPay exige des montants en chaîne décimale ("25000.00"), jamais un flottant.
 * @param {number} amount entier en FCFA
 */
export function toDecimalString(amount) {
  if (!Number.isInteger(amount) || amount < 0) {
    throw new Error('Montant invalide : entier positif attendu.');
  }
  return amount.toFixed(2);
}
