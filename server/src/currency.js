/**
 * Conversion de devise pour les paiements multi-pays.
 *
 * Les prix Bee-Venom sont exprimés en FCFA (XOF). Avec SASPAY_COUNTRY=ALL,
 * un client peut payer via un réseau dont la devise est différente (GHS, KES,
 * NGN, XAF...). Il faut donc convertir le montant dans la devise du réseau
 * AVANT d'appeler SasPay, sinon `/payments/softpay/` est rejeté (montant/devise
 * incohérents).
 *
 * Source des taux : `GET /exchange-rates/` (SasPay, lecture seule).
 * Les taux sont des chaînes : on ne fait aucun calcul monétaire à partir de
 * flottants « inventés » — on convertit, puis on sérialise en chaîne décimale.
 * Aucun taux n'est codé en dur : si SasPay ne fournit pas de chemin de
 * conversion, le paiement est refusé explicitement (jamais de taux deviné).
 */

import { unwrap } from './saspay.js';
import { formatDecimal } from './money.js';

const RATES_TTL_MS = 10 * 60 * 1000; // 10 minutes
const MAX_PAGES = 5;
const MAX_HOPS = 3;

const cache = { at: 0, graph: null };

function addEdge(graph, from, to, rate) {
  if (!Number.isFinite(rate) || rate <= 0) return;
  if (!graph.has(from)) graph.set(from, new Map());
  // On garde le taux le plus « direct » : premier trouvé pour cette paire.
  const edges = graph.get(from);
  if (!edges.has(to)) edges.set(to, rate);
}

/**
 * Graphe orienté des taux (les deux sens de chaque paire, l'inverse étant 1/taux).
 * @returns {Promise<Map<string, Map<string, number>>>}
 */
export async function getRateGraph(saspay) {
  if (cache.graph && Date.now() - cache.at < RATES_TTL_MS) return cache.graph;

  const graph = new Map();
  let page = 1;

  for (;;) {
    const raw = unwrap(await saspay.listExchangeRates(page));
    const rows = Array.isArray(raw?.results) ? raw.results : Array.isArray(raw) ? raw : [];

    for (const row of rows) {
      const from = String(row?.from_currency || '').toUpperCase();
      const to = String(row?.to_currency || '').toUpperCase();
      const rate = Number(row?.rate);
      if (!from || !to || from === to) continue;
      addEdge(graph, from, to, rate);
      addEdge(graph, to, from, 1 / rate);
    }

    if (!raw?.next || rows.length === 0 || page >= MAX_PAGES) break;
    page += 1;
  }

  if (graph.size === 0) {
    throw new Error('Aucun taux de change retourné par SasPay.');
  }

  cache.at = Date.now();
  cache.graph = graph;
  return graph;
}

/** 1 unité de `currency` = combien de XOF (null si aucun chemin connu). */
export function xofPerUnit(graph, currency) {
  const from = String(currency || '').toUpperCase();
  if (from === 'XOF') return 1;

  const target = 'XOF';
  const visited = new Set([from]);
  let frontier = [{ currency: from, rate: 1, hops: 0 }];

  while (frontier.length > 0) {
    const next = [];
    for (const item of frontier) {
      const edges = graph.get(item.currency);
      if (!edges) continue;
      for (const [to, rate] of edges) {
        if (visited.has(to)) continue;
        const combined = item.rate * rate;
        if (to === target) return combined;
        if (item.hops + 1 >= MAX_HOPS) continue;
        visited.add(to);
        next.push({ currency: to, rate: combined, hops: item.hops + 1 });
      }
    }
    frontier = next;
  }

  return null;
}

/**
 * Convertit un montant XOF en devise locale et renvoie une chaîne décimale
 * ("36000.00") prête pour SasPay, ainsi que le taux utilisé.
 *
 * @param {number} amountXof montant entier en FCFA
 * @param {string} currency devise cible (GHS, KES, XOF...)
 * @param {Map} graph graphe retourné par getRateGraph
 * @returns {{amount:string, currency:string, rate:number, exact:boolean}}
 */
export function quoteFromXof(amountXof, currency, graph) {
  const target = String(currency || 'XOF').toUpperCase();

  if (target === 'XOF') {
    return { amount: formatDecimal(amountXof), currency: target, rate: 1, exact: true };
  }

  const rate = xofPerUnit(graph, target);
  if (!rate) {
    const error = new Error(
      `Le paiement en ${target} n'est pas disponible pour le moment. Choisissez un autre opérateur ou contactez-nous sur WhatsApp.`,
    );
    error.status = 422;
    error.code = 'currency_not_supported';
    throw error;
  }

  const converted = amountXof / rate;
  if (!Number.isFinite(converted) || converted <= 0) {
    const error = new Error('Conversion de devise impossible pour ce montant.');
    error.status = 422;
    error.code = 'currency_conversion_failed';
    throw error;
  }

  return {
    amount: formatDecimal(converted),
    currency: target,
    rate,
    exact: false,
  };
}

/**
 * Combien de XOF vaut 1 unité de chaque devise — utilisé par /api/payment-options
 * pour que le navigateur puisse afficher un aperçu du montant local.
 */
export function ratesForCurrencies(graph, currencies) {
  const unique = [...new Set(currencies.map((value) => String(value || 'XOF').toUpperCase()))];
  const result = {};
  for (const currency of unique) {
    const rate = xofPerUnit(graph, currency);
    result[currency] = rate ? Number(rate.toFixed(8)) : null;
  }
  return result;
}

/** Vide le cache (utile en test). */
export function resetRateCache() {
  cache.at = 0;
  cache.graph = null;
}
