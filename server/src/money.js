/**
 * Tarification Bee-Venom — SOURCE DE VÉRITÉ côté serveur.
 * Le montant envoyé à SasPay est TOUJOURS recalculé ici, jamais accepté du client.
 *
 * - 1 produit            : 25 000 FCFA
 * - 2 à 4 produits       : 23 000 FCFA / unité
 * - Pack Famille (5)     : 20 000 FCFA / unité
 * - Promo (fêtes)        : 20 000 FCFA (1) / 18 000 FCFA (2-4) / 15 000 FCFA (5)
 */

export const PRICING = {
  baseSingle: 25000,
  baseMulti: 23000,
  baseFamily: 20000,
  promoSingle: 20000,
  promoMulti: 18000,
  promoFamily: 15000,
};

/** Quantité associée à chaque offre (compatibilité avec l'ancien format "pack"). */
export const PACK_QUANTITY = {
  simple: 1,
  promo: 2,
  famille: 5,
};

/** Quantité maximale commandable en une seule commande. */
export const MAX_ORDER_QUANTITY = 50;

/** Palier tarifaire associé à une quantité (simple | promo | famille). */
export function packForQuantity(quantity) {
  if (quantity === 1) return 'simple';
  if (quantity >= 5) return 'famille';
  return 'promo';
}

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
      family: PRICING.promoFamily,
    };
  }

  if ((month === 1 && day >= 25) || (month === 2 && day <= 25)) {
    return {
      type: 'valentine',
      name: 'Saint-Valentin',
      single: PRICING.promoSingle,
      multi: PRICING.promoMulti,
      family: PRICING.promoFamily,
    };
  }

  return null;
}

/** Prix unitaire (en FCFA) pour une quantité donnée. */
export function unitPriceFor(quantity, now = new Date()) {
  const promo = getCurrentPromo(now);
  if (quantity >= 5) return promo ? promo.family : PRICING.baseFamily;
  if (quantity === 1) return promo ? promo.single : PRICING.baseSingle;
  return promo ? promo.multi : PRICING.baseMulti;
}

/**
 * Calcule le prix pour une quantité donnée (1 à MAX_ORDER_QUANTITY).
 * @param {number} quantity
 * @returns {{pack:string, quantity:number, unit:number, total:number, currency:string, promo:object|null}}
 */
export function computeOrderPriceForQuantity(quantity, now = new Date()) {
  const qty = Number(quantity);
  if (!Number.isInteger(qty) || qty < 1 || qty > MAX_ORDER_QUANTITY) {
    const error = new Error(`Quantité invalide (1 à ${MAX_ORDER_QUANTITY} produits).`);
    error.status = 422;
    error.code = 'invalid_quantity';
    throw error;
  }

  const promo = getCurrentPromo(now);
  const unit = unitPriceFor(qty, now);

  return {
    pack: packForQuantity(qty),
    quantity: qty,
    unit,
    total: unit * qty,
    currency: 'XOF',
    promo: promo ? { type: promo.type, name: promo.name } : null,
  };
}

/**
 * Calcule le prix d'une offre (ancien format par nom de pack).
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

  return computeOrderPriceForQuantity(quantity, now);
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

/**
 * Formate un montant pouvant être décimal (résultat d'une conversion de devise)
 * en chaîne décimale à 2 décimales, arrondie au cent supérieur.
 * @param {number} value
 */
export function formatDecimal(value) {
  if (!Number.isFinite(value) || value <= 0) {
    throw new Error('Montant invalide.');
  }
  return (Math.ceil(value * 100) / 100).toFixed(2);
}
