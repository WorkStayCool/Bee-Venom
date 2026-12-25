const slides = [...document.querySelectorAll('.gallery-item')];
const stage = document.querySelector('.gallery-stage');
const dotsContainer = document.querySelector('.gallery-dots');
let current = 0;
let timer;
let hasUserInteracted = false;

const META_PRODUCT_ID = 'beevenom';
const META_CURRENCY = 'XOF';
const META_UNIT_PRICE = 18000;

function trackMeta(eventName, parameters = {}) {
  if (typeof window.fbq === 'function') window.fbq('track', eventName, parameters);
}

function productEventData(quantity = 1) {
  return {
    value: quantity * META_UNIT_PRICE,
    currency: META_CURRENCY,
    content_ids: [META_PRODUCT_ID],
    content_type: 'product',
    content_name: 'Bee Venom',
    num_items: quantity
  };
}

trackMeta('ViewContent', productEventData());

function setOrientation(slide, width, height) {
  if (!width || !height) return;
  slide.classList.remove('is-portrait', 'is-landscape', 'is-square');
  const ratio = width / height;
  if (ratio > 1.12) slide.classList.add('is-landscape');
  else if (ratio < 0.88) slide.classList.add('is-portrait');
  else slide.classList.add('is-square');
  if (slide.classList.contains('is-active')) requestAnimationFrame(positionSides);
}

function prepareMedia() {
  slides.forEach(slide => {
    const image = slide.querySelector('img');
    const video = slide.querySelector('video');
    if (image) {
      const update = () => setOrientation(slide, image.naturalWidth, image.naturalHeight);
      image.addEventListener('load', update);
      if (image.complete) update();
    }
    if (video) {
      const update = () => setOrientation(slide, video.videoWidth, video.videoHeight);
      video.addEventListener('loadedmetadata', update);
      if (video.readyState >= 1) update();
    }
  });
}

function positionSides() {
  const active = slides[current];
  const previous = slides[(current - 1 + slides.length) % slides.length];
  const next = slides[(current + 1) % slides.length];
  if (!active || !previous || !next) return;

  const activeWidth = active.offsetWidth;
  const previousWidth = previous.offsetWidth;
  const nextWidth = next.offsetWidth;
  const overlap = Math.min(34, stage.clientWidth * 0.035);
  previous.style.setProperty('--offset-x', `${-(activeWidth / 2 + previousWidth * 0.74 / 2 - overlap)}px`);
  next.style.setProperty('--offset-x', `${activeWidth / 2 + nextWidth * 0.74 / 2 - overlap}px`);
}

function playActiveVideoWithSound(video) {
  if (!video) return;
  video.muted = false;
  video.volume = 1;
  const playAttempt = video.play();
  if (playAttempt) {
    playAttempt.catch(() => {
      video.muted = true;
      video.play().catch(() => {});
    });
  }
}

function show(index) {
  clearTimeout(timer);
  current = (index + slides.length) % slides.length;
  const previousIndex = (current - 1 + slides.length) % slides.length;
  const nextIndex = (current + 1) % slides.length;

  slides.forEach((slide, i) => {
    slide.classList.toggle('is-active', i === current);
    slide.classList.toggle('is-previous', i === previousIndex);
    slide.classList.toggle('is-next', i === nextIndex);
    slide.classList.toggle('is-away', i !== current && i !== previousIndex && i !== nextIndex);

    const video = slide.querySelector('video');
    if (video && i !== current) {
      video.pause();
      video.currentTime = 0;
    }
  });

  dotsContainer.querySelectorAll('button').forEach((dot, i) => {
    dot.classList.toggle('active', i === current);
    dot.setAttribute('aria-current', i === current ? 'true' : 'false');
  });

  requestAnimationFrame(positionSides);
  const activeVideo = slides[current].querySelector('video');
  if (activeVideo) {
    activeVideo.muted = false;
    activeVideo.volume = 1;
    activeVideo.currentTime = 0;
    activeVideo.onended = () => {
      if (slides[current].contains(activeVideo)) show(current + 1);
    };
    if (hasUserInteracted) playActiveVideoWithSound(activeVideo);
  } else {
    timer = setTimeout(() => show(current + 1), 4500);
  }
}

slides.forEach((_, index) => {
  const dot = document.createElement('button');
  dot.type = 'button';
  dot.setAttribute('aria-label', `Afficher le visuel ${index + 1}`);
  dot.addEventListener('click', () => show(index));
  dotsContainer.appendChild(dot);
});

document.querySelector('.gallery-next')?.addEventListener('click', () => show(current + 1));
document.querySelector('.gallery-prev')?.addEventListener('click', () => show(current - 1));

stage.addEventListener('touchstart', event => {
  stage.dataset.touchX = event.changedTouches[0].clientX;
}, { passive: true });
stage.addEventListener('touchend', event => {
  const startX = Number(stage.dataset.touchX || 0);
  const deltaX = event.changedTouches[0].clientX - startX;
  if (Math.abs(deltaX) > 45) show(current + (deltaX < 0 ? 1 : -1));
}, { passive: true });

window.addEventListener('resize', () => requestAnimationFrame(positionSides));

document.addEventListener('keydown', event => {
  if (event.target.closest('video,button,a,input,textarea')) return;
  if (event.key === 'ArrowRight') show(current + 1);
  if (event.key === 'ArrowLeft') show(current - 1);
});

function formatTime(seconds) {
  if (!Number.isFinite(seconds)) return '0:00';
  const minutes = Math.floor(seconds / 60);
  const remainder = Math.floor(seconds % 60).toString().padStart(2, '0');
  return `${minutes}:${remainder}`;
}

function prepareVideoPlayers() {
  document.querySelectorAll('.video-slide').forEach(slide => {
    const video = slide.querySelector('video');
    const centerPlay = slide.querySelector('.video-center-play');
    const playToggle = slide.querySelector('.video-play-toggle');
    const muteToggle = slide.querySelector('.video-mute-toggle');
    const fullscreenToggle = slide.querySelector('.video-fullscreen');
    const progress = slide.querySelector('.video-progress');
    const timeLabel = slide.querySelector('.video-time');

    const togglePlayback = () => {
      if (video.paused) video.play().catch(() => {});
      else video.pause();
    };
    const updatePlayButtons = () => {
      const playing = !video.paused;
      slide.classList.toggle('is-playing', playing);
      playToggle.textContent = playing ? 'Ⅱ' : '▶';
      playToggle.setAttribute('aria-label', playing ? 'Mettre en pause' : 'Lire la vidéo');
      centerPlay.setAttribute('aria-label', playing ? 'Mettre en pause' : 'Lire la vidéo');
      centerPlay.querySelector('span').textContent = playing ? 'Ⅱ' : '▶';
    };
    const updateTime = () => {
      timeLabel.textContent = `${formatTime(video.currentTime)} / ${formatTime(video.duration)}`;
      if (Number.isFinite(video.duration) && video.duration > 0) {
        progress.value = String((video.currentTime / video.duration) * 100);
      }
    };

    centerPlay.addEventListener('click', togglePlayback);
    playToggle.addEventListener('click', togglePlayback);
    video.addEventListener('click', togglePlayback);
    video.addEventListener('play', updatePlayButtons);
    video.addEventListener('pause', updatePlayButtons);
    video.addEventListener('timeupdate', updateTime);
    video.addEventListener('loadedmetadata', updateTime);
    video.addEventListener('ended', updatePlayButtons);

    progress.addEventListener('input', () => {
      if (Number.isFinite(video.duration)) {
        video.currentTime = (Number(progress.value) / 100) * video.duration;
      }
    });

    muteToggle.addEventListener('click', () => {
      video.muted = !video.muted;
      muteToggle.textContent = video.muted ? '🔇' : '🔊';
      muteToggle.setAttribute('aria-label', video.muted ? 'Activer le son' : 'Couper le son');
    });

    fullscreenToggle.addEventListener('click', async () => {
      try {
        if (document.fullscreenElement) await document.exitFullscreen();
        else await slide.requestFullscreen();
      } catch (error) {
        // Le mode plein écran peut être indisponible sur certains navigateurs.
      }
    });

    updatePlayButtons();
    updateTime();
  });
}

prepareMedia();
prepareVideoPlayers();
show(0);

function unlockMediaAndPlay() {
  hasUserInteracted = true;
  const activeVideo = slides[current]?.querySelector('video');
  if (activeVideo) playActiveVideoWithSound(activeVideo);
}

document.addEventListener('pointerdown', unlockMediaAndPlay, { once: true, passive: true });
document.addEventListener('keydown', unlockMediaAndPlay, { once: true });

const orderForm = document.querySelector('#orderForm');
const orderDialog = document.querySelector('#orderDialog');
const openOrderButton = document.querySelector('#openOrder');
const floatingBuyButton = document.querySelector('#floatingBuy');
const closeOrderButton = document.querySelector('#closeOrder');

function openOrderForm(quantity = 1) {
  if (!orderDialog?.open) {
    orderDialog?.showModal();
  }
  const quantityInput = orderForm?.querySelector('#orderQuantity');
  if (quantityInput) {
    quantityInput.value = quantity;
    quantityInput.dispatchEvent(new Event('change', { bubbles: true }));
  }
  trackMeta('InitiateCheckout', productEventData(quantity));
  requestAnimationFrame(() => orderForm?.querySelector('#orderName')?.focus({ preventScroll: true }));
}

openOrderButton?.addEventListener('click', () => openOrderForm(1));
floatingBuyButton?.addEventListener('click', () => openOrderForm(2));

closeOrderButton?.addEventListener('click', () => orderDialog?.close());
orderDialog?.addEventListener('click', event => {
  if (event.target === orderDialog) orderDialog.close();
});
orderDialog?.addEventListener('close', () => openOrderButton?.focus());

if (orderForm) {
  const quantityInput = orderForm.querySelector('#orderQuantity');
  const totalOutput = orderForm.querySelector('#orderTotal');
  const statusOutput = orderForm.querySelector('#orderStatus');
  const submitButton = orderForm.querySelector('#submitOrder');
  const sendingOverlay = document.querySelector('#sendingOverlay');
  const unitPrice = 18000;
  const minQuantity = 1;
  const maxQuantity = 10;
  let lastSelectedQuantity = minQuantity;

  function formatFcfa(amount) {
    return `${new Intl.NumberFormat('fr-FR').format(amount)} FCFA`;
  }

  function normalizedQuantity() {
    const entered = Number.parseInt(quantityInput.value, 10);
    if (!Number.isFinite(entered)) return minQuantity;
    return Math.min(maxQuantity, Math.max(minQuantity, entered));
  }

  function updateOrderTotal() {
    const quantity = normalizedQuantity();
    quantityInput.value = quantity;
    totalOutput.textContent = formatFcfa(quantity * unitPrice);
    if (quantity > lastSelectedQuantity) {
      trackMeta('AddToCart', productEventData(quantity));
    }
    lastSelectedQuantity = quantity;
  }

  orderForm.querySelector('#quantityMinus').addEventListener('click', () => {
    quantityInput.value = Math.max(minQuantity, normalizedQuantity() - 1);
    updateOrderTotal();
  });

  orderForm.querySelector('#quantityPlus').addEventListener('click', () => {
    quantityInput.value = Math.min(maxQuantity, normalizedQuantity() + 1);
    updateOrderTotal();
  });

  quantityInput.addEventListener('input', updateOrderTotal);
  quantityInput.addEventListener('change', updateOrderTotal);

  orderForm.addEventListener('submit', async event => {
    event.preventDefault();
    statusOutput.classList.remove('error');

    if (orderForm.elements.companyWebsite.value) return;
    if (!orderForm.reportValidity()) return;

    const quantity = normalizedQuantity();
    const orderData = new URLSearchParams({
      name: orderForm.elements.name.value.trim(),
      phone: orderForm.elements.phone.value.trim(),
      city: orderForm.elements.city.value.trim(),
      quantity: String(quantity)
    });

    submitButton.disabled = true;
    submitButton.innerHTML = '<span class="sending-bird" aria-hidden="true">🐦</span><span class="sending-text">ENVOI EN COURS</span>';
    if (sendingOverlay) {
      sendingOverlay.classList.add('is-visible');
      sendingOverlay.setAttribute('aria-hidden', 'false');
    }
    submitButton.classList.add('is-sending');
    statusOutput.className = 'order-status sending-status';
    statusOutput.innerHTML = '<span class="status-bird" aria-hidden="true">🐦</span> Transmission de la commande…';

    try {
      const response = await fetch(orderForm.dataset.endpoint, {
        method: 'POST',
        redirect: 'follow',
        body: orderData
      });

      const result = await response.json().catch(() => null);
      if (!response.ok || !result?.success) {
        throw new Error(
          result?.message ||
          result?.error ||
          'Google Sheet n’a pas confirmé l’enregistrement'
        );
      }

      trackMeta('Lead', productEventData(quantity));
      submitButton.classList.remove('is-sending');
      submitButton.innerHTML = 'ENVOYER MA COMMANDE <span>→</span>';
      if (sendingOverlay) {
        sendingOverlay.classList.remove('is-visible');
        sendingOverlay.setAttribute('aria-hidden', 'true');
      }
      statusOutput.className = 'order-status thank-you-status';
      statusOutput.innerHTML = '<span class="thank-you-mark" aria-hidden="true">✓</span><strong>MERCI DE VOTRE ACHAT</strong><small>Votre commande est confirmée dans Google Sheets.</small>';
      orderForm.reset();
      quantityInput.value = minQuantity;
      updateOrderTotal();
    } catch (error) {
      if (sendingOverlay) {
        sendingOverlay.classList.remove('is-visible');
        sendingOverlay.setAttribute('aria-hidden', 'true');
      }
      statusOutput.classList.add('error');
      statusOutput.textContent = `Enregistrement refusé : ${error.message || 'Impossible de confirmer la commande.'}`;
    } finally {
      submitButton.disabled = false;
      submitButton.classList.remove('is-sending');
      if (!statusOutput.classList.contains('thank-you-status')) {
        submitButton.innerHTML = 'ENVOYER MA COMMANDE <span>→</span>';
      }
    }
  });

  updateOrderTotal();
}
