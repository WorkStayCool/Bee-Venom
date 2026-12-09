# Bee-Venom — Site de vente

Landing page de vente pour l'inhalateur nasal **Bee Venom** (vitalité masculine, prostate, énergie).

**Paiement : Mobile Money uniquement, via SasPay.** Aucun paiement par carte, aucun PayPal.

---

## Arborescence

```
index.html        → landing page (UI, images, vidéos, tarification dynamique, Pixel)
images/           → images
videos/           → vidéos MP4
server/           → backend Node.js (SasPay : clés, paiements, webhooks)
AGENTS.md         → règles pour l'assistant de code
README.md         → ce fichier
```

> **Architecture** : la page statique n'appelle jamais SasPay directement. Elle parle au backend `server/`, qui détient la clé API, calcule le montant, vérifie le paiement et le webhook. La livraison n'a lieu qu'après confirmation `SUCCESS`.

---

## 1. Paiement Mobile Money (SasPay)

### Comment ça marche

1. Le client remplit le formulaire et choisit son opérateur Mobile Money (ex. Moov Togo, Togocel).
2. Le frontend crée la commande via `POST /api/orders` (le **montant est recalculé côté serveur**, jamais accepté du client).
3. Le backend appelle `POST /payments/softpay/` avec une **clé d'idempotence** stable.
4. Si SasPay renvoie un `checkout_url` non vide → redirection du client. Sinon → push USSD sur son téléphone.
5. Le frontend sonde `GET /api/orders/{id}/status` ; le backend interroge `GET /payments/{id}/verify/`.
6. La commande n'est marquée **PAID / livrée** que sur `SUCCESS` (ou webhook signé vérifié), de façon **idempotente**.
7. Le vendeur reçoit une notification WhatsApp (Green API) et/ou email (Formspree) si configurés.

### Configuration du backend

```bash
cd server
npm install
copy .env.example .env      # Windows
# cp .env.example .env      # macOS / Linux
```

Renseignez `server/.env` :

```env
PORT=3000
APP_URL=http://localhost:5500
SASPAY_API_KEY=sk_test_VOTRE_CLE
SASPAY_ENV=sandbox
SASPAY_WEBHOOK_SECRET=...
SASPAY_COUNTRY=TG
```

- `SASPAY_API_KEY` : `sk_test_...` en développement, `sk_live_...` en production. **Uniquement côté serveur.**
- `SASPAY_ENV=sandbox` utilise `https://sandbox-api.saspay.me/api/v1` ; `production` utilise `https://api.saspay.me/api/v1`.
- `SASPAY_COUNTRY` : `TG`, `BJ`, `CI`… ou `ALL` pour proposer tous les pays. Avec `ALL`, la liste réelle des opérateurs (66 réseaux mobile money) est groupée par pays dans le formulaire.
- `APP_URL` = URL publique du **frontend** (la landing page). Elle sert à construire le `return_url` envoyé à SasPay. Ex. `https://workstaycool.github.io/Bee-Venom`. En local : `http://localhost:5500`.

### Paiement multi-pays (`SASPAY_COUNTRY=ALL`)

Les prix Bee-Venom sont définis en **FCFA (XOF)**. Si le client paie avec un réseau
d'un autre pays, le backend convertit automatiquement le montant dans la devise du
réseau (`GHS`, `NGN`, `KES`, `XAF`, `USD`…) :

- source des taux : `GET /exchange-rates/` de SasPay (aucun taux codé en dur) ;
- conversion faite **uniquement côté serveur**, arrondie au cent supérieur, puis
  sérialisée en chaîne décimale (`"500.00"`) ;
- le montant FCFA et le montant local sont tous les deux enregistrés sur la commande
  (`totalAmount` en XOF, `chargeAmount` / `chargeCurrency` pour le réseau) ;
- la vérification `SUCCESS` compare `requested_amount` au **montant local** envoyé ;
- si SasPay ne fournit aucun chemin de conversion (ex. `MZN`, `ETB`, `SLE`, `LSL`),
  le paiement est refusé avec un message clair (`currency_not_supported`) au lieu
  d'inventer un taux.

Le formulaire affiche un aperçu du montant local (ex. « ≈ 900 GHS à payer via MTN
MoMo Ghana ») dès qu'un opérateur non-XOF est sélectionné.

### Lancer en local

```bash
# Terminal 1 — backend
cd server
npm run dev

# Terminal 2 — frontend statique
npx serve -l 5500 .
```

Le frontend appelle `http://localhost:3000` par défaut.

### Webhook SasPay

Le webhook est une URL **de votre backend**, pas de GitHub Pages. GitHub Pages ne peut
héberger que des fichiers statiques (HTML/CSS/JS) : il ne peut pas exécuter Node.js,
donc pas recevoir de webhook. Il faut donc déployer `server/` sur un hébergeur Node.

1. Déployez `server/` (Render, Railway, Fly.io, VPS…). Vous obtenez une URL publique,
   par exemple `https://beevenom-api.onrender.com`.
2. Dans le tableau de bord SasPay → **Webhooks** → créer un point de réception :

   ```
   https://beevenom-api.onrender.com/webhooks/saspay
   ```

3. Abonnez-le à `transaction.success`, `transaction.failed`, `transaction.cancelled`.
4. Copiez le `signing_secret` **immédiatement** (affiché une seule fois) dans la
   variable `SASPAY_WEBHOOK_SECRET` de votre hébergeur, puis redéployez.
5. Vérifiez `GET /api/health` → `"webhookConfigured": true`.
6. Déclenchez un `webhook.test` depuis le dashboard : le backend doit répondre `200`.

Le backend vérifie la signature HMAC SHA-256 sur le **corps brut**, rejette tout horodatage de plus de 300 s, répond vite en 2xx et traite l'événement de façon idempotente.

#### Pourquoi `GET /webhooks/saspay` existe

Le tableau de bord SasPay valide l'URL avant de l'enregistrer et d'afficher le
`signing_secret`. Si l'endpoint renvoie `404`/`403` à cette sonde, le dashboard
affiche « Cet endpoint webhook ne répond pas correctement ». Le backend répond donc :

| Requête | Réponse | Effet |
|---|---|---|
| `GET /webhooks/saspay` | `200 {"ok":true}` | sonde de disponibilité, aucune action |
| `POST` sans signature, `event` absent ou `webhook.test` | `200 {"received":true,"verified":false}` | accusé de réception, **aucune livraison** |
| `POST transaction.*` sans signature valide | `403 invalid_signature` | refusé |
| `POST transaction.*` signé (HMAC + < 300 s) | `200` puis vérification `verify/` | livraison idempotente |

Cela permet de créer le webhook **avant** de connaître le secret, sans jamais
accepter un événement métier non authentifié.

### Endpoints du backend

| Méthode | Route | Rôle |
|---|---|---|
| `GET` | `/api/health` | état de configuration |
| `GET` | `/api/payment-options` | opérateurs mobile money (jamais card/crypto) |
| `POST` | `/api/orders` | créer une commande (montant serveur) |
| `POST` | `/api/orders/:id/pay` | initier le softpay (Idempotency-Key) |
| `POST` | `/api/orders/:id/confirm-otp` | OTP **post-push** par SMS (Coris Bénin, Wizall Sénégal…) |
| `GET` | `/api/orders/:id/status` | vérifier et livrer si `SUCCESS` |
| `POST` | `/webhooks/saspay` | webhook signé |

### Garde-fous implémentés

- **Un seul débit par commande** : si un paiement est déjà `PENDING`, `/pay` vérifie son état réel puis renvoie l'intention existante (`reused: true`) au lieu d'en créer une seconde. Une nouvelle tentative n'est possible qu'après `FAILED`/`CANCELLED`.
- **Montant recalculé côté serveur** (`server/src/money.js`), jamais accepté du client, et comparé au `requested_amount` renvoyé par `/verify/`.
- **Montant incohérent** → statut `REVIEW`, livraison bloquée, alerte WhatsApp/e-mail au vendeur. Ne jamais livrer sans vérification manuelle.
- **Notifications** (WhatsApp Green API, e-mail Formspree) et **Meta CAPI** déclenchés uniquement côté serveur, une seule fois, après confirmation.
- **Meta CAPI** : `Purchase` envoyé avec le même `eventID` (`purchase-<order_id>`) que le Pixel navigateur, pour déduplication.

### Notifications et Meta CAPI (optionnel)

Variables dans `server/.env` — laissées vides, les intégrations sont simplement désactivées :

```env
GREEN_INSTANCE_ID=...
GREEN_API_TOKEN=...
GREEN_CHAT_ID=22898722706@c.us
FORMSPREE_ENDPOINT=https://formspree.io/f/...
META_PIXEL_ID=1007613225754046
META_CAPI_TOKEN=...
```

> ⚠️ Les tokens Green API et Meta CAPI qui étaient présents dans `index.html` sont **compromis** (ils ont été servis aux navigateurs). Révoquez-les et régénérez-les avant de les remettre dans `server/.env`. Même chose pour l'ancienne clé Stripe `sk_live_...`, qui doit être **révoquée** (le projet n'utilise plus Stripe).

### Mesure Meta : tunnel complet + déduplication

Le Pixel navigateur (dans `index.html`) envoie le tunnel e-commerce complet, pas seulement les vues :

| Événement | Déclencheur | Paramètres principaux |
|---|---|---|
| `PageView` | chargement de la page | — |
| `ViewContent` | chargement de la page | `value` = prix réel du jour, `currency` = XOF, `content_ids`, `num_items` |
| `AddToCart` | clic sur une offre (jamais sur la sélection automatique) | `value`, `num_items`, `content_name` |
| `InitiateCheckout` | soumission du formulaire, après création de la commande | `value`, `num_items`, `content_name` |
| `Purchase` | confirmation serveur du paiement (`PAID`) | `value` = **montant réellement débité**, `currency` = devise locale du réseau, `num_items`, `order_id`, `eventID` |

Les `value` sont ceux facturés : un client qui paie en GHS envoie `value: 500, currency: 'GHS'`, pas des FCFA convertis à la main.

**Déduplication Pixel ↔ CAPI** : le navigateur et le backend utilisent le même
`event_id` (`purchase-<order_id>`). Meta ne compte donc qu'un seul achat, même si
les deux arrivent.

#### Activer la Conversions API (recommandé)

Sans CAPI, les achats sont comptés uniquement par le navigateur : les bloqueurs de
pub, iOS/Safari et les coupures réseau en perdent une partie. Le serveur, lui, voit
toujours le paiement confirmé.

1. Events Manager → source de données **Pixel 1007613225754046** → *Paramètres* →
   **Conversions API** → *Générer un token d'accès*.
2. Render → service `beevenom-api` → *Environment* :
   ```env
   META_PIXEL_ID=1007613225754046
   META_CAPI_TOKEN=EAAG...
   ```
3. `GET /api/health` doit afficher `"metaCapiConfigured": true`.
4. Events Manager → *Événements de test* → vérifier qu'un `Purchase` remonte avec
   « Traité : Conversions API + Pixel » (preuve de la déduplication).

Le token CAPI ne doit **jamais** être placé dans `index.html` : il vit uniquement
côté serveur.

---

## 2. En production

### Cas de ce site : frontend sur GitHub Pages

GitHub Pages héberge `index.html` (statique) mais **pas** le backend. Le déploiement
se fait donc en deux parties.

#### a) Backend sur Render (exemple, gratuit pour tester)

1. Poussez le dossier `server/` dans le dépôt GitHub.
2. Sur Render : **New → Web Service**, racine du service = `server`.
   - Build : `npm install`
   - Start : `npm start`
3. Variables d'environnement à définir dans Render :

   ```env
   APP_URL=https://workstaycool.github.io/Bee-Venom
   CORS_ORIGINS=https://workstaycool.github.io
   SASPAY_API_KEY=sk_test_...        # puis sk_live_... en réel
   SASPAY_ENV=sandbox                # puis production
   SASPAY_WEBHOOK_SECRET=...         # copié depuis le dashboard SasPay
   SASPAY_COUNTRY=ALL
   TRUST_PROXY=1
   DATA_DIR=/var/data                # voir l'avertissement ci-dessous
   ```

4. Créez le webhook dans SasPay avec `https://VOTRE-SERVICE.onrender.com/webhooks/saspay`.

> ⚠️ **Render gratuit** : le disque est éphémère et le service s'endort. Le fichier
> `orders.json` peut être perdu à chaque redéploiement, ce qui casse le suivi et
> l'idempotence. Pour vendre réellement, ajoutez un **disque persistant** (Render
> Disk monté sur `/var/data` avec `DATA_DIR=/var/data`) ou remplacez `server/src/orders.js`
> par une vraie base (PostgreSQL/SQLite hébergé).

#### b) Frontend sur GitHub Pages

Dans `index.html`, **avant** le script principal, indiquez l'URL publique du backend :

```html
<script>
  window.BEEVENOM_API_BASE = 'https://VOTRE-SERVICE.onrender.com';
</script>
```

Sans cette ligne, la page publique essaierait d'appeler `http://localhost:3000`
(la console affiche un avertissement explicite). `CORS_ORIGINS` doit contenir
l'origine exacte `https://workstaycool.github.io` (sans le chemin `/Bee-Venom`).

#### c) Passage en réel

1. Remplacez `SASPAY_API_KEY` par `sk_live_...` et `SASPAY_ENV=production`.
2. Vérifiez que l'URL de base appelée est bien `https://api.saspay.me/api/v1`.
3. Whitelistez l'IP du serveur dans SasPay **seulement si** vous faites des retraits.
4. Testez avec un petit montant réel avant d'ouvrir au public.

---

## 3. Sécurité — règles à ne jamais enfreindre

- **Aucune clé API dans `index.html`**, les logs ou Git. Les secrets vivent dans `server/.env` (ignoré par Git).
- **Montants en chaînes décimales** (`"25000.00"`), calculés côté serveur.
- **`Idempotency-Key`** sur tout appel qui déplace de l'argent (`softpay`, `payouts/initialize`, `wallet-transfers`, `retry`).
- **Livraison uniquement sur `SUCCESS`** vérifié côté serveur, une seule fois.
- **Webhook** : signature sur le corps brut + fenêtre de 300 s.
- **Aucun endpoint/champ inventé** : la référence est `https://docs.saspay.me/api-reference/openapi.json`.

Voir `AGENTS.md` et `SKILL.md` pour le détail.

---

## 4. Tarification (source de vérité : `server/src/money.js`)

| Offre | Quantité | Prix normal | Prix promo (fêtes) |
|---|---|---|---|
| Simple | 1 | 25 000 FCFA | 20 000 FCFA (unitaire) |
| Pack Promo | 2 | 46 000 FCFA (23 000/u) | 36 000 FCFA (18 000/u) |
| Pack Famille | 5 | 100 000 FCFA (20 000/u) | 75 000 FCFA (15 000/u) |

Promotions automatiques selon la date (côté client **et** serveur) :
- Fête de fin d'année : 1 nov → 3 janv
- Saint-Valentin : 25 janv → 25 fév

Livraison gratuite sur toutes les commandes.

---

## 5. Tester

1. `GET /api/health` → `saspayConfigured: true`, `environment: "sandbox"`.
2. `GET /api/payment-options` → liste des opérateurs, groupée par pays, avec `xof_rate`.
3. Passez une commande test avec un **numéro sandbox magique** (dernier chiffre) :
   `0` = succès, `1` = échec, `2` = solde insuffisant, `9` = reste PENDING.
   Ex. `+22890123450` (Togo, succès) ou `+233201234567` (Ghana, succès en GHS).
4. Vérifiez le statut jusqu'à `SUCCESS` (livraison unique).
5. Déclenchez `webhook.test` depuis le dashboard pour valider la signature.
6. Ne passez en `sk_live_` qu'après ces étapes, avec un petit montant réel.

> Si un test n'a pas pu être exécuté (pas de clé SasPay disponible), considérez-le comme **non vérifié**.
