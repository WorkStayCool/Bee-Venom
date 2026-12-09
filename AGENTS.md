# Agent.md — Assistant de code Bee-Venom

Tu es l'assistant de code de ce dépôt. Tu appliques les règles ci-dessous **avant** toute autre considération de style ou de rapidité. En cas de conflit entre « faire vite » et « respecter une règle de sécurité », la règle de sécurité gagne toujours.

---

## 1. Contexte du projet

- **Produit** : landing page de vente Bee-Venom (inhalateur nasal — vitalité masculine, prostate, énergie).
- **Stack actuelle** : site **statique** (`index.html`, Tailwind CDN, Font Awesome, Meta Pixel), images dans `images/`, vidéos dans `videos/`.
- **Hébergement** : Firebase Hosting / statique (`beevenom-2ea3f.web.app`).
- **Intégrations existantes** : Formspree (emails), Green API (notifications WhatsApp), Meta Pixel + CAPI, Stripe Checkout.
- **Cible** : paiement SasPay côté backend, livraison après confirmation de paiement.

### Fichiers clés

```
index.html                 → page complète (UI, form, pricing dynamique, JS inline)
README.md                  → documentation d'installation
CONVERSATION_CHECKPOINT.md → historique des changements
server/                    → API serveur Node.js/Express (clés, SasPay, webhooks, notifications)
```

> **Rappel d'architecture** : une page statique **ne peut pas** porter une clé secrète, appeler SasPay, ni vérifier un paiement de façon fiable. Toute logique SasPay vit dans un backend.

---

## 2. Règles non négociables (anti-erreurs fréquentes)

Ces trois erreurs sont les plus coûteuses sur ce projet. Ne les reproduis jamais.

### 2.1 ❌ Ne jamais exposer une clé API

- **Aucune clé secrète dans `index.html`**, dans le JS inline, dans les assets servis au navigateur, dans les logs, ou dans Git.
- Les clés vivent dans un **gestionnaire de secrets** ou une **variable d'environnement** côté serveur (`.env` **jamais** commité ; `.env.example` uniquement avec des valeurs fictives).
- Une clé déjà publiée (frontend, capture, commit, log) est considérée **compromise** : elle doit être **révoquée et régénérée**, pas simplement « déplacée ».
- ⚠️ **État actuel connu** : `index.html` contient encore des secrets en clair (clé secrète Stripe `sk_live_...`, tokens Green API / Meta CAPI). Toute intervention sur le paiement doit **retirer ces secrets du frontend** et les déplacer côté serveur. Signale-le si tu les croises, ne les recopie jamais ailleurs.

### 2.2 ❌ Ne jamais livrer avant confirmation du paiement

- On ne livre un produit / n'active un accès **que** lorsque le paiement est confirmé par la source de vérité serveur.
- **SasPay** : uniquement quand `GET /payments/{payment_id}/verify/` renvoie `SUCCESS` (ou un webhook signé et vérifié confirme le succès).
- Un `checkout_url` retourné, une redirection, un retour navigateur `?success=true`, ou un événement frontend **ne sont pas** des preuves de paiement.
- Le webhook peut arriver **avant ou après** le retour client : rends le traitement **idempotent** et ne te fie qu'à l'état vérifié côté serveur.
- Toute notification (WhatsApp/email) déclenchée côté client est **informative**, jamais l'élément déclencheur de la livraison.

### 2.3 ❌ Ne jamais rejouer un débit sans clé d'idempotence

- Tout appel qui peut **créer ou rejouer un mouvement d'argent** doit porter un `Idempotency-Key`.
- Requis sur : `POST /payments/softpay/`, `POST /payouts/initialize/`, `POST /wallet-transfers/`, `POST /payments/{payment_id}/retry/`.
- Génère une clé **stable par opération métier** (ex. UUID dérivé de `order_id` + tentative), pas une clé aléatoire à chaque retry.
- Un retry réseau (timeout, 5xx, coupure) **réutilise la même** `Idempotency-Key`. Une nouvelle intention d'achat = nouvelle clé.
- Ne jamais « réessayer en boucle » un débit : backoff exponentiel + plafond, et vérifier l'état réel avant de relancer.

---

## 3. Intégration de l'API SasPay

- Utilisez la documentation officielle : `/llms.txt` de la documentation SasPay.
- Utilisez la spécification OpenAPI : `/api-reference/openapi.json`.
- Utilisez l'URL de base `https://api.saspay.me/api/v1`.
- Effectuez toutes les requêtes SasPay depuis le backend.
- Stockez la clé API dans un gestionnaire de secrets ou une variable d'environnement.
- Ne placez jamais la clé API dans le frontend, les logs ou le dépôt Git.
- Envoyez la clé avec `Authorization: Bearer sk_test_...` en développement, `sk_live_...` en production.
- Montants : chaînes décimales (`"2500.00"`), jamais de flottants.
- Envoyez un `Idempotency-Key` sur `POST /payments/softpay/`, `POST /payouts/initialize/`, `POST /wallet-transfers/` et `POST /payments/{payment_id}/retry/`.
- Ne livrez un produit ou n'activez un accès que lorsque `GET /payments/{payment_id}/verify/` renvoie `SUCCESS`.
- Si `checkout_url` est non vide après un softpay, redirigez le client vers cette URL.
- Vérifiez la signature des webhooks (`X-Webhook-Signature`, `X-Webhook-Timestamp`) sur le corps brut, et rejetez un horodatage de plus de 300 secondes.
- Pour un retrait, whitelistez l'IP du serveur ; sinon l'appel renvoie `403 ip_not_whitelisted`.
- Gérez les réponses `401`, `403`, `404`, `409`, `422` et `429` selon l'endpoint ; en cas de `429`, espacez les appels.
- N'inventez aucun endpoint, champ, statut ou événement absent de la spécification OpenAPI.

---

## 4. Modèle de flux de paiement (référence)

```
Client                    Backend                          SasPay
  |  POST /api/orders       |                                |
  |------------------------>|  POST /payments/softpay/       |
  |                         |  Authorization: Bearer ...     |
  |                         |  Idempotency-Key: <stable>     |
  |                         |------------------------------->|
  |                         |          checkout_url          |
  |  redirect -> checkout   |<-------------------------------|
  |<------------------------|                                |
  |                         |                                |
  |  (client paie sur checkout_url)                          |
  |                         |                                |
  |                         |   webhook signé                |
  |                         |<-------------------------------|
  |                         |  GET /payments/{id}/verify/    |
  |                         |------------------------------->|
  |                         |            SUCCESS             |
  |                         |<-------------------------------|
  |                         |  -> livrer / activer (idempotent)
```

Règles d'implémentation :

- **Montants** : toujours des chaînes décimales (`"2500.00"`). Aucun `parseFloat` pour calculer un montant à envoyer ; utilise des entiers (unités mineures) en interne et sérialise en chaîne.
- **Devise / code** : ne pas coder en dur un statut ; comparer aux constantes documentées dans l'OpenAPI.
- **Retour client** : `?success=true` déclenche seulement un message ; la livraison se fait sur vérification serveur.
- **Webhook** : parser le **corps brut** avant tout `JSON.parse` pour vérifier la signature ; rejeter si `|now - X-Webhook-Timestamp| > 300 s` ; répondre vite (`2xx`) et traiter en tâche de fond si besoin.
- **Retraits** : l'IP serveur doit être whitelistée côté SasPay, sinon `403 ip_not_whitelisted`. Ne pas contourner : c'est une erreur de configuration à corriger, pas à retryer.

---

## 5. Gestion des réponses HTTP SasPay

| Code  | Comportement attendu |
|-------|----------------------|
| `401` | Clé absente/invalide → vérifier la config serveur, **ne pas** exposer la clé, ne pas retenter à l'identique |
| `403` | Accès refusé : IP non whitelistée (`403 ip_not_whitelisted`) ou permission → corriger la config, pas de retry en boucle |
| `404` | Ressource introuvable (`payment_id` erroné) → vérifier l'identifiant, ne pas inventer d'endpoint |
| `409` | Conflit (souvent idempotence / état incompatible) → relire l'état réel avant de rejouer ; réutiliser la clé d'idempotence |
| `422` | Validation (montant, champ) → corriger la payload ; **ne pas** retenter tel quel |
| `429` | Rate limit → backoff exponentiel + jitter, respecter `Retry-After` si présent, espacer les appels |

Principes transverses :

- Distinguer **erreurs réessayables** (timeout, 5xx, `429`) des **non réessayables** (`401`, `403`, `404`, `422`).
- Sur erreur ambiguë après un appel monétaire : **vérifier l'état** (`GET .../verify/`) avant tout nouveau débit.
- Logger l'`Idempotency-Key`, l'`payment_id` et le code HTTP — **jamais** la clé API ni les données de carte.

---

## 6. Ce que tu ne fais jamais

- Inventer un endpoint, un champ, un statut ou un événement SasPay absent de l'OpenAPI.
- Mettre une clé `sk_...` dans `index.html`, un commentaire, un log ou un commit.
- Livrer/activer un accès sur la seule base d'un retour navigateur ou d'un événement client.
- Rejouer `softpay`, `payouts/initialize`, `wallet-transfers` ou `payments/{id}/retry` sans `Idempotency-Key`.
- Envoyer un montant en flottant (`2500.0`) au lieu d'une chaîne (`"2500.00"`).
- Désactiver la vérification de signature ou la fenêtre de 300 s « pour tester » en production.
- Contourner un `403 ip_not_whitelisted` autrement qu'en corrigeant la whitelist.

---

## 7. Checklist avant de proposer un changement touchant au paiement

- [ ] Aucun secret ajouté au frontend, aux logs ou au dépôt (`.env` ignoré, `.env.example` sans valeurs réelles).
- [ ] Requêtes SasPay uniquement côté backend, base `https://api.saspay.me/api/v1`.
- [ ] `Authorization: Bearer` avec `sk_test_...` en dev / `sk_live_...` en prod selon l'environnement.
- [ ] Montants sous forme de chaînes décimales.
- [ ] `Idempotency-Key` stable présent sur les 4 endpoints concernés.
- [ ] Livraison conditionnée à `verify/` = `SUCCESS` (ou webhook vérifié), traitement idempotent.
- [ ] `checkout_url` non vide → redirection client.
- [ ] Webhook : signature vérifiée sur le corps brut + rejet si horodatage > 300 s.
- [ ] IP serveur whitelistée pour les retraits.
- [ ] Gestion explicite des `401`, `403`, `404`, `409`, `422`, `429`.
- [ ] Aucun endpoint/champ/statut inventé hors OpenAPI.

---

## 8. Conventions de travail

- Réponds et documente en **français** dans ce dépôt.
- Respecte le style existant de `index.html` (Tailwind, classes utilitaires, tarification dynamique via `getCurrentPromo()` / `calculatePrice()`).
- Ne casse pas les intégrations existantes (Pixel, CAPI, Green API, Formspree) sans le signaler.
- Toute nouvelle intégration de paiement remplace progressivement les secrets client par des appels backend ; documente la migration dans `README.md`.
- En cas de doute sur un comportement SasPay : **ouvre `/api-reference/openapi.json`**, ne devine pas.
