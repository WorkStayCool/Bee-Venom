# Bee-Venom
SOIS LE PILIER INÉBRANLABLE DE TA FAMILLE

# Bee Venom — Site de vente complet

Landing page de vente pour l'inhalateur nasal **Bee Venom** (vitalité masculine, prostate, énergie).
Prix de vente : **14 800 FCFA** (au lieu de 25 000 FCFA).

## Arborescence

```
index.html          → la page complète (design, images, vidéos, formulaire, Pixel)
images/             → toutes vos images (déplacées depuis E-com V2)
videos/             → toutes vos vidéos MP4 (déplacées depuis E-com V2)
```

## 1. Formspree — réception des commandes ✅ DÉJÀ CONFIGURÉ

Endpoint actif : `https://formspree.io/f/xyewayaz`

À chaque commande, vous recevez **un email** dans la boîte liée à votre compte Formspree,
avec le nom, le téléphone, la ville et l'offre choisie.

> Dans Formspree, pensez à confirmer votre adresse email de réception (Dashboard → Email notifications).

## 2. Notifications WhatsApp automatiques (recommandé)

Formspree envoie des emails. Pour recevoir **aussi un message WhatsApp à chaque commande**,
j'ai intégré **CallMeBot** (gratuit) dans `index.html`.

### Mise en place (2 minutes) :

1. Dans WhatsApp, ajoutez le numéro **+34 644 11 55 11** à vos contacts.
2. Envoyez-lui exactement ce message :
   ```
   I allow callmebot to send me messages
   ```
3. Vous recevrez une réponse contenant votre **clé API** (ex: `123456`).
4. Ouvrez `index.html` et remplacez :
   ```js
   const CALLMEBOT_API_KEY = 'VOTRE_CLE_CALLMEBOT';
   ```
   par votre clé, par exemple :
   ```js
   const CALLMEBOT_API_KEY = '123456';
   ```

Le vendeur (vous, au `+228 98 72 27 06`) recevra alors automatiquement :

```
🚨 NOUVELLE COMMANDE BEE VENOM

👤 Nom : Jean Koffi
📞 Téléphone : +228 90 12 34 56
📍 Livraison : Lomé, quartier Agoè
📦 Offre : PACK PROMO : 2 + 1 GRATUIT - 29 600 FCFA
```

### Si vous ne configurez pas CallMeBot

Le site fonctionne quand même : Formspree envoie l'email, et le client voit un bouton
**« Suivre sur WhatsApp »** après sa commande. Le bouton flottant WhatsApp est
également toujours visible (lien direct vers `+22898722706`).

## 3. Facebook Pixel

Dans `index.html`, remplacez :

```js
const PIXEL_ID = 'VOTRE_PIXEL_ID_ICI';
```

par votre ID Pixel. Les événements déjà câblés :

- `PageView` au chargement
- `Purchase` à chaque commande validée (avec le montant selon l'offre choisie)

## 4. Tests

1. Ouvrez `index.html` dans un navigateur (ou via un serveur local).
2. Remplissez le formulaire et soumettez.
3. Vérifiez la réception dans Formspree (Dashboard → Submissions).
4. Si CallMeBot est configuré, vérifiez le WhatsApp.

## 5. Hébergement

Déposez simplement le dossier complet sur Netlify / Vercel / tout hébergeur statique.
Les chemins `images/...` et `videos/...` sont relatifs : ils fonctionnent partout.

## 6. État actuel & ce qu'il reste à faire

### Déjà fait ✅
- Landing page complète (images, vidéos, offres, témoignages, FAQ)
- Pixel Facebook `TEST86966` câblé (`PageView` + `Purchase`)
- Formulaire Formspree `https://formspree.io/f/xyewayaz` (email à chaque commande)
- Notification WhatsApp via CallMeBot (à activer avec la clé API)
- Projet Firebase créé : **beevenom-2ea3f** (console déjà ouverte)
- Balises Open Graph pour le partage sur les réseaux (`og:image`, `twitter:card`, …)

### À faire pour mettre en ligne 🚀
Le login Firebase CLI est bloqué sur cette machine (`auth.firebase.tools/attest` injoignable).
Utilisez une **clé de compte de service** :

1. Console Firebase → Paramètres du projet → Comptes de service → **Générer une nouvelle clé privée** (fichier JSON téléchargé).
2. Dans un terminal :
   ```
   set GOOGLE_APPLICATION_CREDENTIALS=C:\Users\works\Downloads\beevenom-xxxxx-firebase-adminsdk-xxxxx-xxxxx.json
   deploy.bat
   ```
   ou directement : `firebase deploy --only hosting --project beevenom-2ea3f`
3. L'URL finale sera `https://beevenom-2ea3f.web.app/`.
   - Si vous créez un site d'hébergement nommé `beevenom` dans la console, l'URL devient `https://beevenom.web.app/` — mettez alors à jour l'URL dans les balises `og:url` / `og:image` de `index.html`.

### À faire pour les notifications WhatsApp
Configurez CallMeBot (voir section 2) avec votre clé API pour recevoir un WhatsApp automatique à chaque commande.