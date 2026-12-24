# Bee Venom — site vitrine

## Lancer le site en local

Depuis le dossier du projet, lance :

```bash
python -m http.server 8087
```

Puis ouvre http://localhost:8087 dans ton navigateur. Arrête le serveur avec `Ctrl+C`.

## Ajouter une image à la galerie

1. Copie l’image dans le dossier `images/`. Utilise de préférence un nom simple, par exemple `visuel-produit-02.webp`.
2. Ouvre `index.html` dans un éditeur de texte.
3. Dans `<div class="gallery-stage">`, copie un bloc d’image et change le chemin, le texte alternatif et la légende :

```html
<article class="gallery-item">
  <img src="images/visuel-produit-02.webp" alt="Description du visuel">
  <p>NOUVEAU VISUEL</p>
</article>
```

Le carrousel détecte automatiquement le format portrait, paysage ou carré. Les flèches et les points de navigation sont créés automatiquement.

## Ajouter une vidéo à la galerie

1. Copie la vidéo MP4 dans `videos/` et son image d’aperçu (poster) dans `images/`.
2. Dans `index.html`, copie un bloc `<article class="gallery-item video-slide">` existant, puis remplace `videos/video1.mp4`, le poster et la légende :

```html
<article class="gallery-item video-slide">
  <video muted playsinline preload="metadata" poster="images/apercu-video.webp" aria-label="Présentation Bee Venom">
    <source src="videos/ma-video.mp4" type="video/mp4">
    Votre navigateur ne prend pas en charge les vidéos.
  </video>
  <button class="video-center-play" type="button" aria-label="Lire la vidéo"><span aria-hidden="true">▶</span></button>
  <div class="video-controls" aria-label="Commandes vidéo">
    <button class="video-play-toggle" type="button" aria-label="Lire la vidéo">▶</button>
    <input class="video-progress" type="range" min="0" max="100" value="0" step="0.1" aria-label="Progression de la vidéo">
    <span class="video-time">0:00</span>
    <button class="video-mute-toggle" type="button" aria-label="Activer le son">🔇</button>
    <button class="video-fullscreen" type="button" aria-label="Plein écran">⛶</button>
  </div>
  <p>MA NOUVELLE VIDÉO</p>
</article>
```

Les commandes de lecture, progression, son et plein écran sont initialisées automatiquement par `script.js`. La vidéo ne démarre pas seule : l’utilisateur appuie sur Lecture.

## Commandes

Le formulaire est dans `index.html`; son calcul et son envoi sont gérés par `script.js`. Prix promo configuré : 18 000 FCFA l’unité, quantité de 1 à 10, livraison gratuite.

## Suivi Meta (Pixel)

Le Pixel Meta **1007613225754046**, indiqué dans le dossier `Bee-Venom`, est installé dans l’en-tête de `index.html`. Le suivi automatique des clics Meta est désactivé afin de ne conserver que les événements prévus ci-dessous :

- `PageView` : chargement de la page ;
- `ViewContent` : consultation de Bee Venom ;
- `InitiateCheckout` : ouverture du formulaire ;
- `AddToCart` : augmentation de la quantité ;
- `Lead` : demande transmise au formulaire de commande.

Les événements envoient le produit, la quantité, la valeur et la devise XOF, jamais le nom, le téléphone ou la ville du client. **Aucun événement `Purchase` ni CAPI n’est activé** : ce site enregistre une demande dans Google Sheets, mais ne reçoit pas de confirmation de paiement. Selon l’architecture décrite dans le dossier, `Purchase`/Conversions API doivent être ajoutés au backend uniquement après vérification serveur d’un paiement réussi ; le token CAPI ne doit jamais être placé dans les fichiers du navigateur.

Sur le site publié, le Pixel se charge dès l’ouverture de la page. Il est désactivé sur `localhost`, `127.0.0.1`, `::1` et via `file://` pour éviter de mélanger les tests locaux aux données des campagnes. Vérifie le domaine publié dans Meta Events Manager / Meta Pixel Helper. Prévois une information de confidentialité et le mécanisme de consentement requis pour les pays où le site est accessible.
