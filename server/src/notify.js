/**
 * Notifications côté serveur (WhatsApp via Green API + email via Formspree).
 * Aucune clé n'est exposée au navigateur.
 * Toutes les erreurs sont avalées : une notification ne doit jamais bloquer
 * ni faire échouer un paiement.
 */

function money(value) {
  return `${Number(value).toLocaleString('fr-FR')} FCFA`;
}

export function createNotifier(config) {
  const greenReady = Boolean(config.green.instanceId && config.green.token && config.green.chatId);

  async function sendWhatsApp(text) {
    if (!greenReady) return;
    const url = `https://api.green-api.com/waInstance${config.green.instanceId}/sendMessage/${config.green.token}`;
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chatId: config.green.chatId, message: text }),
    });
    if (!response.ok) {
      const body = await response.text().catch(() => '');
      throw new Error(`Green API ${response.status}: ${body.slice(0, 200)}`);
    }
  }

  async function sendFormspree(order, extra = {}) {
    if (!config.formspree.endpoint) return;
    const response = await fetch(config.formspree.endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        _subject: `Commande Bee Venom — ${order.id}`,
        nom: order.customer.nom,
        telephone: order.customer.telephone,
        email: order.customer.email || '',
        adresse: order.customer.adresse,
        offre: order.pack,
        quantite: order.quantity,
        montant: order.totalAmount,
        statut: order.status,
        ...extra,
      }),
    });
    if (!response.ok) {
      throw new Error(`Formspree ${response.status}`);
    }
  }

  return {
    async orderCreated(order) {
      const text =
        '🚨 NOUVELLE COMMANDE BEE VENOM\n\n' +
        `👤 Nom : ${order.customer.nom}\n` +
        `📞 Téléphone : ${order.customer.telephone}\n` +
        `📍 Livraison : ${order.customer.adresse}\n` +
        `📦 Offre : ${order.pack} x${order.quantity}\n` +
        `💰 Montant : ${money(order.totalAmount)}\n` +
        '⏳ Paiement mobile money en attente';
      await Promise.allSettled([sendWhatsApp(text), sendFormspree(order)]);
    },

    async orderPaid(order) {
      const text =
        '✅ PAIEMENT CONFIRMÉ BEE VENOM\n\n' +
        `👤 Nom : ${order.customer.nom}\n` +
        `📞 Téléphone : ${order.customer.telephone}\n` +
        `📍 Livraison : ${order.customer.adresse}\n` +
        `📦 Offre : ${order.pack} x${order.quantity}\n` +
        `💰 Montant : ${money(order.totalAmount)}\n` +
        `🏦 Réseau : ${order.networkName || order.network || '—'}\n` +
        `🧾 Référence : ${order.paymentId || '—'}\n\n` +
        '👉 Commande payée : à livrer.';
      await Promise.allSettled([sendWhatsApp(text), sendFormspree(order, { paiement: 'CONFIRMÉ' })]);
    },

    /** Alerte : montant vérifié différent du montant attendu — livraison bloquée. */
    async orderMismatch(order, transaction) {
      const text =
        '⚠️ CONTRÔLE MANUEL REQUIS BEE VENOM\n\n' +
        `👤 Nom : ${order.customer.nom}\n` +
        `📞 Téléphone : ${order.customer.telephone}\n` +
        `📦 Offre : ${order.pack} x${order.quantity}\n` +
        `💰 Attendu : ${money(order.totalAmount)}\n` +
        `💳 Reçu : ${transaction?.requested_amount || transaction?.amount || '—'} ${
          transaction?.currency || order.currency
        }\n` +
        `🧾 Référence : ${order.paymentId || '—'}\n\n` +
        '🚫 NE PAS LIVRER avant vérification dans le dashboard SasPay.';
      await Promise.allSettled([sendWhatsApp(text), sendFormspree(order, { paiement: 'À VÉRIFIER' })]);
    },
  };
}
