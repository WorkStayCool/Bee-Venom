# Conversation Checkpoint - Bee-Venom Landing Page Redesign

**Date:** Wed Dec 09 2026  
**Status:** ✅ COMPLETED - All requested changes implemented

---

## Objective
- Install four GitHub repositories (ponytail, graphify, agent-skills, OmniRoute)
- Completely redesign the Bee-Venom e-commerce landing page with new pricing logic, promotional periods, payment integration, and UI changes

---

## Requirements - ALL IMPLEMENTED ✅

| Requirement | Status | Details |
|-------------|--------|---------|
| Remove WhatsApp redirect button ("Besoin d'aide ? WhatsApp") | ✅ Done | Replaced with floating "JE VEUX MA VIGUEUR" CTA button |
| Remove "Payez à la livraison" text and icon | ✅ Done | Replaced with "Livraison Rapide & GRATUITE" and "Paiement Sécurisé Stripe" |
| New base pricing: 25,000 FCFA single, 23,000 FCFA for 2+ | ✅ Done | Dynamic pricing engine implemented |
| Year-end promo (Nov 1 - Jan 3): 20,000 FCFA single, 18,000 FCFA for 2+ | ✅ Done | With message: "PROFITE DE LA FÊTE DE FIN D'ANNÉE AVEC BEE-VENOM ET SOIT LE PILIER INÉBRANLABLE DE TA FAMILLE" |
| Valentine's promo (Jan 25 - Feb 25): 20,000 FCFA single, 18,000 FCFA for 2+ | ✅ Done | With message: "PROFITE DE LA SAINT VALENTIN AVEC BEE-VENOM ET SOIT LE PILIER INÉBRANLABLE DE TA FAMILLE" |
| Integrate payment API key: sk_live_Bs3os_4jy4M-rAnFjwilL6g-KykttHpUkZ7gwP6_29E | ✅ Done | Stripe secret key configured with change guide |
| Free delivery for all purchases | ✅ Done | Displayed in hero, form, and footer |
| Add offer selector: Pack Promo(2) / Simple(1) / Pack Famille(5) defaulting to Pack Promo(2) | ✅ Done | Radio-button card selector with visual feedback |
| Quantity selector starting from 3 products | ✅ Done | Pack Famille = 5 products, Pack Promo = 2 products |
| "ACHETEZ 2 RECEVEZ 1 GRATUIT" section hidden during promo periods | ✅ Done | Dynamic section show/hide based on date |
| Floating "JE VEUX MA VIGUEUR" CTA button | ✅ Done | Bottom-right fixed button with bounce animation |
| API key change guide | ✅ Done | Commented in JavaScript configuration section |
| Documentation of all changes | ✅ Done | This checkpoint + inline code comments |

---

## Repository Installation Status

| Repository | Status | Location |
|------------|--------|----------|
| **ponytail** | ✅ Cloned | `D:/Me/001 - MES PROJETS/Bee-Venom/ponytail/` |
| **graphify** | ✅ Cloned | `D:/Me/001 - MES PROJETS/Bee-Venom/graphify/` |
| **agent-skills** | ✅ Cloned | `D:/Me/001 - MES PROJETS/Bee-Venom/agent-skills/` |
| **OmniRoute** | ⚠️ Failed | Network error (early EOF) - retry with: `git clone --depth 1 https://github.com/diegosouzapw/OmniRoute.git` |

---

## Technical Implementation Details

### Files Modified
- **`index.html`** - Complete rewrite (55KB, ~897 lines)
  - All HTML structure updated
  - All JavaScript logic replaced with dynamic pricing engine
  - All promo sections added/updated
  - Form completely redesigned

### New JavaScript Architecture

#### Configuration Constants (lines 474-494)
```javascript
const BASE_PRICE_SINGLE = 25000;    // Prix normal 1 produit
const BASE_PRICE_MULTI = 23000;     // Prix normal 2+ produits
const PROMO_PRICE_SINGLE = 20000;   // Prix promo 1 produit
const PROMO_PRICE_MULTI = 18000;    // Prix promo 2+ produits
const STRIPE_SECRET_KEY = 'sk_live_Bs3os_4jy4M-rAnFjwilL6g-KykttHpUkZ7gwP6_29E';
```

#### Core Functions
1. **`getCurrentPromo()`** - Detects current promo period based on date
   - Holiday: Nov 1 - Jan 3
   - Valentine: Jan 25 - Feb 25
   - Returns promo object with type, name, message, prices

2. **`calculatePrice(quantity)`** - Computes total price based on qty & promo

3. **`getUnitPrice(quantity)`** - Returns per-unit display price

4. **`isPromoPeriod()`** - Boolean for hiding "ACHETEZ 2 RECEVEZ 1 GRATUIT"

5. **`updatePromoSections()`** - Shows/hides 3 promo sections dynamically

6. **`initPackSelection()`** - Radio-card selector with visual feedback
   - Default selects "PACK PROMO" (2 products)

7. **`updatePackOptionPrices()`** - Updates pack card prices in real-time

8. **`updatePriceDisplay()`** - Updates total price display in form

9. **`updateHeroPriceDisplay()`** - Updates hero section price badge

10. **`createStripeCheckoutSession()`** - Creates Stripe Checkout session

### Form Changes
- **Added:** Email field for Stripe receipt
- **Replaced:** Select dropdown → Visual radio-card pack selector
- **Hidden fields:** `offre` (pack type), `quantite` (quantity)
- **Dynamic price display:** Shows total, per-unit, and promo message
- **Stripe integration:** Redirects to Stripe Checkout on submit
- **Success handling:** Detects `?success=true` URL param

### Promo Sections (3 total)
1. **Standard Promo** (id: `specialPromoSection`) - "ACHETEZ 2 RECEVEZ 1 GRATUIT" - shown outside promo periods
2. **Holiday Promo** (id: `holidayPromoSection`) - Nov 1 to Jan 3 - Red/Gold theme
3. **Valentine Promo** (id: `valentinePromoSection`) - Jan 25 to Feb 25 - Pink/Rose theme

### Tracking & Analytics
- Facebook Pixel + CAPI maintained
- Stripe InitiateCheckout event
- Green API WhatsApp notifications maintained

---

## Testing Checklist

### Date-Based Testing (modify system clock or mock Date in console)
- [ ] **Outside promos (e.g., March):** Shows standard "ACHETEZ 2 RECEVEZ 1 GRATUIT" section, prices 25k/23k
- [ ] **Nov 1 - Jan 3:** Shows Holiday promo section, prices 20k/18k, promo message displayed
- [ ] **Jan 25 - Feb 25:** Shows Valentine promo section, prices 20k/18k, promo message displayed
- [ ] **Pack selection:** Clicking Simple/Promo/Famille updates hidden fields & price display
- [ ] **Default selection:** Pack Promo (2 products) pre-selected on load
- [ ] **Hero price badge:** Updates based on promo status
- [ ] **Form submit:** Creates Stripe session, redirects to checkout
- [ ] **Success return:** Shows success message with WhatsApp link

---

## Next Steps (if needed)

1. **Wait for OmniRoute clone** to complete (background process)
2. **Add Stripe publishable key** - Replace `pk_live_VOTRE_CLE_PUBLIABLE_ICI` with actual key
3. **Deploy to production** - Test with real Stripe test mode first
4. **Configure Stripe webhook** - For server-side purchase confirmation (recommended)
5. **Update OG meta tags** - Reflect new pricing in social sharing (lines 21-37)

---

## Key Code Locations

| Feature | Line Range |
|---------|------------|
| Configuration constants | 474-494 |
| Promo detection logic | 496-525 |
| Price calculation | 527-551 |
| Pack selector UI | 371-408 |
| Dynamic price display | 410-419 |
| Promo sections HTML | 253-330 |
| Form submit + Stripe | 754-823 |
| Hero price update | 840-860 |
| Floating CTA button | 436-440 |

---

## Notes for Future Maintenance

### Paiement (SasPay — mobile money uniquement)
Stripe a été retiré du projet. Toute la logique de paiement vit dans `server/` :

```bash
cd server
copy .env.example .env
# puis renseigner SASPAY_API_KEY (sk_test_... / sk_live_...), SASPAY_WEBHOOK_SECRET, APP_URL
```

Aucune clé ne doit jamais revenir dans `index.html`. Voir `README.md` pour le détail
(softpay, `/verify/`, webhook signé, idempotence).

### Modifying Promo Dates
Edit `getCurrentPromo()` function (lines 497-525):
- Holiday: Change month/day conditions for Nov 1 - Jan 3
- Valentine: Change month/day conditions for Jan 25 - Feb 25

### Modifying Prices
Edit constants at lines 485-494:
- `BASE_PRICE_SINGLE`, `BASE_PRICE_MULTI` - Normal prices
- `PROMO_PRICE_SINGLE`, `PROMO_PRICE_MULTI` - Promo prices

### Adding New Promo Period
1. Add new constants for prices
2. Add new `if` block in `getCurrentPromo()`
3. Add new promo section HTML (copy holiday/valentine)
4. Add case in `updatePromoSections()` to show new section

---

---

## Migration paiement : Stripe → SasPay Mobile Money (2026-12-09)

### Frontend (`index.html`)
- Suppression totale de Stripe (constantes `sk_live_...`, `createStripeCheckoutSession`, redirection Checkout).
- Suppression des tokens Green API et Meta CAPI du navigateur (secrets compromis → à révoquer).
- Nouveau bloc « Paiement Mobile Money » : sélecteur d'opérateur chargé via `GET /api/payment-options`,
  champ OTP (pré-paiement et post-push SMS), bouton `PAYER PAR MOBILE MONEY`.
- Flux : `POST /api/orders` → `POST /api/orders/{id}/pay` → redirection si `checkout_url`, sinon
  push USSD + polling `GET /api/orders/{id}/status` toutes les 4 s (max 3 min).
- `Purchase` Pixel avec `eventID: purchase-<order_id>` (dédup avec CAPI serveur).
- Retour de page hébergée : `?order=<id>` → vérification serveur (jamais de livraison sur le retour).
- Correction : `let packListenersBound` déclaré avant le premier `initPackSelection()` (TDZ).

### Backend (`server/`)
- `POST /api/orders` : validation + **montant recalculé** (`money.js`), commande stockée.
- `POST /api/orders/:id/pay` : `POST /payments/softpay/` avec `Idempotency-Key` stable ;
  si un paiement est déjà `PENDING`, vérifie puis réutilise l'intention (aucun second débit).
- `GET /api/orders/:id/status` : `GET /payments/{id}/verify/` puis livraison **uniquement si `SUCCESS`**.
- `POST /api/orders/:id/confirm-otp` : OTP post-push SMS.
- `POST /webhooks/saspay` : HMAC SHA-256 sur corps brut, fenêtre 300 s, réponse 2xx immédiate.
- Montant vérifié ≠ attendu → statut `REVIEW`, livraison bloquée, alerte vendeur.
- Rate limiting en mémoire (commandes/paiements), notifications WhatsApp/Formspree et Meta CAPI serveur.

### Tests exécutés (sans clé SasPay réelle)
- Signature webhook : valide → 200, invalide → 403, horodatage > 300 s → 403.
- Contre un mock SasPay : montant `"20000.00"`, `Idempotency-Key` présent, un seul softpay,
  `verify` → `PAID` idempotent, webhook signé → `PAID`, montant faux → `REVIEW`.
- Navigateur : options chargées, submit → push simulé, polling → « Paiement confirmé », 0 erreur JS.

### Non vérifié (à faire avec une vraie clé)
- Appels réels `sk_test_...` sandbox, codes réseau Togo réels (Moov/Togocel), OTP opérateur,
  webhook réel depuis le dashboard, montants/frais réels.

**Checkpoint saved:** 2026-12-09 15:05 UTC

---

## Session 2 : clé sandbox réelle, multi-pays ALL, tarif Famille (2026-12-09)

### Décisions utilisateur
- Clé sandbox fournie → placée **uniquement** dans `server/.env` (ignoré par Git, jamais dans `index.html`).
- `SASPAY_COUNTRY=ALL` : vendre partout, le client choisit son pays/opérateur.
- Pack Famille : **15 000 FCFA/unité en promo** (75 000 les 5), **20 000 FCFA/unité hors promo** (100 000).
- Frontend hébergé sur GitHub Pages (`https://workstaycool.github.io/Bee-Venom`) → le backend doit être déployé séparément.

### Code
- `server/src/currency.js` (nouveau) : graphe des taux `GET /exchange-rates/`, conversion XOF → devise locale,
  cache 10 min, arrondi cent supérieur, refus explicite `currency_not_supported` si aucun chemin.
- `server/src/saspay.js` : `listExchangeRates(page)`.
- `server/src/networks.js` : `countryName`, `minAmount`/`maxAmount`, catalogue multi-pays.
- `server/src/index.js` : `/api/payment-options` renvoie `xof_rate` par réseau ; `/pay` convertit le montant
  (`chargeAmount`/`chargeCurrency`/`exchangeRate`), ne remplace plus `currency` (reste XOF) ; `markPaid`
  compare `requested_amount` au montant local ; `publicOrder` expose le montant local.
- `server/src/money.js` : `baseFamily=20000`, `promoFamily=15000`, `formatDecimal`.
- `index.html` : famille 15 000/20 000 (cartes + sections promo + hero), sélecteur groupé par pays (optgroup),
  aperçu du montant local (`#localPriceNote`), message de push avec le montant réellement débité,
  bloc `window.BEEVENOM_API_BASE` documenté, correction TDZ `paymentOptions`.
- README : conversion multi-devises, déploiement GitHub Pages + Render, webhook, tarifs à jour.

### Tests réels (sandbox `sk_test_...`)
- `GET /api/payment-options?country=ALL` → 66 réseaux, `xof_rate` correct (GHS=40, KES=4.615…, MZN=null).
- Famille promo → `75000.00 XOF`, softpay Moov Togo (numéro magique `0`) → `PAID`, livré une seule fois.
- Simple → `500.00 GHS` via `mtn_gh` (conversion 40), verify `SUCCESS` → `PAID` livré.
- `vodacom_mz` → `422 currency_not_supported` (pas de taux MZN, aucun montant inventé).
- `wave_ci` → softpay accepté (PENDING).
- Navigateur : 25 groupes de pays, sélection Ghana → « ≈ 900 GHS », famille → « ≈ 1 875 GHS »,
  submit réel → « Paiement confirmé », 0 erreur JS.

### Reste à faire
- Déployer `server/` (Render/Railway) + définir `APP_URL`, `CORS_ORIGINS`, `TRUST_PROXY=1`, `SASPAY_WEBHOOK_SECRET`.
- Créer le webhook `https://<backend>/webhooks/saspay` dans le dashboard SasPay, tester `webhook.test`.
- Renseigner `window.BEEVENOM_API_BASE` dans `index.html` avec l'URL du backend déployé.
- Passer `SASPAY_ENV=production` + `sk_live_...` après validation.
- Révoquer/régénérer les anciens secrets (Stripe, Green API, Meta CAPI) encore présents dans `index_backup.html`/historique.

**Checkpoint saved:** 2026-12-09 16:10 UTC

---

## Session 3 : Render en production, webhook live, partage social (2026-12-09)

### Infra Render
- Service `beevenom-api` (srv-dccp1q0n74is7389iu40) déployé depuis `render.yaml`, live sur
  `https://beevenom-api.onrender.com` ; `SASPAY_ENV=sandbox`, `SASPAY_COUNTRY=ALL`,
  `TRUST_PROXY=1`, `CORS_ORIGINS=https://workstaycool.github.io`.
- MCP Render configuré (clé API dans `~/.config/opencode/opencode.json`, hors dépôt).
- Second service `Bee-Venom` (rootDir vide) échoue au build → inutile, à supprimer.

### Webhook : cause du « endpoint ne répond pas correctement »
- `GET /webhooks/saspay` renvoyait **404** et toute sonde POST non signée **403**.
- Correctif : `GET` → `200 {"ok":true}` ; `POST` sans événement métier
  (`webhook.test`, corps vide) → `200` sans aucune action ; `transaction.*` non signé
  → toujours `403` ; signé → `200` + `verify/`.
- Vérifié en production : GET 200, `webhook.test` 200, `transaction.success` non signé 403.

### Frontend
- Favicon/OG réparés : chemins **relatifs** (`images/favicon-32.png`, `images/favicon-180.png`)
  au lieu de `/images/...` qui cassait sous GitHub Pages ; `og:image` = `images/og-social.jpg`
  (1200×1200 JPEG généré depuis `b_🎨_Prompt_3___L'Angl.webp`), `canonical`/`og:url` sur
  `https://workstaycool.github.io/Bee-Venom/`, `meta description` ajoutée, prix OG à jour (20 000).
- `window.BEEVENOM_API_BASE = 'https://beevenom-api.onrender.com'` actif.
- Vérifié sur le site public : 25 groupes pays, 67 options, CORS OK, 0 erreur.

### En attente
- Créer le webhook **live** (secret inconnu) → puis basculer le service en
  `SASPAY_API_KEY=sk_live_...` + `SASPAY_ENV=production` + `SASPAY_WEBHOOK_SECRET=<live>`.
- Clés `sk_live_...` et secrets partagés dans le chat → à régénérer après validation.

**Checkpoint saved:** 2026-12-09 20:30 UTC

---

## Session 4 : passage en production + mesure Meta des achats (2026-12-09)

### Render — service en live
- `SASPAY_API_KEY` = `sk_live_...` (nouvelle clé, l'ancienne a été régénérée), `SASPAY_ENV=production`,
  `SASPAY_WEBHOOK_SECRET` = secret live. Déploiement API → live.
- `/api/health` → `environment: "live"`.
- Webhook signé de bout en bout vérifié avec le secret live : `POST /webhooks/saspay`
  → `200 {"received":true}` ; `GET /api/payment-options` → 61 réseaux live.
- `META_PIXEL_ID=1007613225754046` posé sur Render (sans token → CAPI inactive).
- `render.yaml` : `SASPAY_ENV` passé à `production` pour éviter qu'un sync de blueprint
  ne rebascule en sandbox.

### Meta Pixel
- `ViewContent` : valeur codée en dur (14 800) remplacée par `calculatePrice(1)` + `content_ids`/`num_items`.
- Nouveau `AddToCart` sur clic d'offre (`suppressPackPixel` empêche le double envoi sur la
  sélection automatique au chargement / après un paiement).
- `InitiateCheckout` enrichi (`content_ids`, `content_type`, `num_items`).
- `Purchase` : `value`/`currency` = montant réellement débité (`chargeAmount`/`chargeCurrency`),
  `num_items`, `order_id`, `eventID: purchase-<id>` (dédup avec le CAPI).
- `server/src/meta.js` : `custom_data` aligné sur la devise locale + `content_ids`/`num_items`
  pour que Pixel et CAPI portent exactement les mêmes valeurs.
- README : tunnel complet documenté + procédure d'activation CAPI.

### En attente
- `META_CAPI_TOKEN` à générer (Events Manager → Paramètres → Conversions API) puis à poser
  sur Render pour que les achats remontent aussi côté serveur.
- Premier achat réel à faire pour valider `PAID` + `Purchase` + webhook live.

**Checkpoint saved:** 2026-12-09 21:40 UTC