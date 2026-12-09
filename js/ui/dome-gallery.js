/**
 * DomeGallery 3D hemispherical image gallery (Vanilla JS)
 * Matches React Bits DomeGallery props and interaction physics.
 */

export function createDomeGallery(container, options = {}) {
  if (!container) return { destroy() {} };

  const {
    images = [],
    fit = 0.8,
    minRadius = 600,
    maxVerticalRotationDeg = 0,
    segments = 34,
    dragDampening = 2,
    grayscale = true,
    autoRotateSpeed = 2.4,
    enableLightbox = true
  } = options;

  if (!Array.isArray(images) || images.length === 0) {
    return { destroy() {} };
  }

  const cols = Math.max(8, Math.round(segments / 2));
  const colStep = 360 / cols;
  const rows = [-2, -1, 0, 1, 2];
  const rowStep = 18;
  const prefersReducedMotion =
    typeof window !== 'undefined' &&
    window.matchMedia &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const root = document.createElement('div');
  root.className = `dome-gallery${grayscale ? ' is-grayscale' : ''}`;

  const stage = document.createElement('div');
  stage.className = 'dome-gallery__stage';

  const sphere = document.createElement('div');
  sphere.className = 'dome-gallery__sphere';

  const vignette = document.createElement('div');
  vignette.className = 'dome-gallery__vignette';

  const tiles = [];

  rows.forEach((rLat, rIdx) => {
    const angleX = rLat * rowStep;
    const rowOffset = rIdx % 2 === 1 ? colStep * 0.5 : 0;

    for (let cIdx = 0; cIdx < cols; cIdx += 1) {
      const angleY = cIdx * colStep + rowOffset;
      const imgData = images[(rIdx * 5 + cIdx) % images.length];

      const tile = document.createElement('button');
      tile.type = 'button';
      tile.className = 'dome-gallery__tile';
      tile.setAttribute('aria-label', imgData.alt || `Fotografía ${tiles.length + 1}`);
      tile.dataset.src = imgData.src;
      tile.dataset.alt = imgData.alt || '';

      const img = document.createElement('img');
      img.src = imgData.src;
      img.alt = imgData.alt || '';
      img.decoding = 'async';
      img.draggable = false;

      tile.appendChild(img);
      sphere.appendChild(tile);
      tiles.push({ el: tile, angleX, angleY });
    }
  });

  stage.appendChild(sphere);
  root.appendChild(stage);
  root.appendChild(vignette);

  let lightboxEl = null;
  let lightboxImg = null;
  let lightboxCaption = null;
  let lightboxOpen = false;

  function closeLightbox() {
    if (!lightboxEl || !lightboxOpen) return;
    lightboxOpen = false;
    lightboxEl.classList.remove('is-open');
    lightboxEl.setAttribute('aria-hidden', 'true');
  }

  function openLightbox(src, alt) {
    if (!enableLightbox || !lightboxEl) return;
    lightboxImg.src = src;
    lightboxImg.alt = alt || '';
    lightboxCaption.textContent = alt || '';
    lightboxOpen = true;
    lightboxEl.classList.add('is-open');
    lightboxEl.setAttribute('aria-hidden', 'false');
  }

  if (enableLightbox) {
    lightboxEl = document.createElement('div');
    lightboxEl.className = 'dome-gallery__lightbox';
    lightboxEl.setAttribute('role', 'dialog');
    lightboxEl.setAttribute('aria-modal', 'true');
    lightboxEl.setAttribute('aria-hidden', 'true');

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'dome-gallery__lightbox-close';
    closeBtn.setAttribute('aria-label', 'Cerrar vista ampliada');
    closeBtn.textContent = '×';

    lightboxImg = document.createElement('img');
    lightboxImg.className = 'dome-gallery__lightbox-img';
    lightboxImg.alt = '';

    lightboxCaption = document.createElement('p');
    lightboxCaption.className = 'dome-gallery__lightbox-caption';

    closeBtn.addEventListener('click', closeLightbox);
    lightboxEl.addEventListener('click', (e) => {
      if (e.target === lightboxEl) closeLightbox();
    });

    lightboxEl.appendChild(closeBtn);
    lightboxEl.appendChild(lightboxImg);
    lightboxEl.appendChild(lightboxCaption);
    document.body.appendChild(lightboxEl);
  }

  container.innerHTML = '';
  container.appendChild(root);

  let radius = Math.max(minRadius, 600);
  let rotY = 0;
  let rotX = 0;
  let velY = 0;
  let velX = 0;
  let isDragging = false;
  let dragStartX = 0;
  let dragStartY = 0;
  let lastX = 0;
  let lastY = 0;
  let totalDrag = 0;
  let activePointerId = null;
  let pressedTile = null;
  let isVisible = true;
  let rafId = 0;
  let lastTime = 0;

  function applySphereTransform() {
    sphere.style.transform = `translateZ(${-radius}px) rotateX(${rotX.toFixed(3)}deg) rotateY(${rotY.toFixed(3)}deg)`;
  }

  function updateRadius() {
    const rect = container.getBoundingClientRect();
    const w = rect.width || window.innerWidth;
    const h = rect.height || window.innerHeight;
    const basis = Math.min(w, h);
    radius = Math.max(minRadius, Math.round(basis * fit));

    const arcW = (2 * Math.PI * radius) / cols;
    const tileW = Math.round(arcW * 0.76);
    const tileH = Math.round(radius * ((rowStep * Math.PI) / 180) * 0.86);

    root.style.setProperty('--dome-radius', `${radius}px`);
    root.style.setProperty('--dome-tile-w', `${tileW}px`);
    root.style.setProperty('--dome-tile-h', `${tileH}px`);

    for (let i = 0; i < tiles.length; i += 1) {
      const t = tiles[i];
      t.el.style.transform = `rotateY(${t.angleY.toFixed(3)}deg) rotateX(${t.angleX.toFixed(3)}deg) translateZ(${radius}px)`;
    }

    applySphereTransform();
  }

  const sensitivity = 0.22;

  function handlePointerDown(e) {
    if (e.button !== undefined && e.button !== 0 && e.pointerType !== 'touch') return;
    if (e.target.closest('a, .ns-btn-primary, .ns-scroll-indicator')) return;

    activePointerId = e.pointerId;
    isDragging = true;
    dragStartX = e.clientX;
    dragStartY = e.clientY;
    lastX = e.clientX;
    lastY = e.clientY;
    totalDrag = 0;
    velY = 0;
    velX = 0;
    pressedTile = e.target.closest('.dome-gallery__tile');

    root.classList.add('is-dragging');
    try {
      root.setPointerCapture(e.pointerId);
    } catch (_) {
      // Ignore pointer capture errors on synthetic events
    }
  }

  function handlePointerMove(e) {
    if (!isDragging || e.pointerId !== activePointerId) return;

    const dx = e.clientX - lastX;
    const dy = e.clientY - lastY;
    lastX = e.clientX;
    lastY = e.clientY;
    totalDrag = Math.hypot(e.clientX - dragStartX, e.clientY - dragStartY);

    const deltaY = dx * sensitivity;
    rotY += deltaY;
    velY = deltaY * 26;

    if (maxVerticalRotationDeg > 0) {
      const deltaX = -dy * sensitivity;
      rotX = Math.max(-maxVerticalRotationDeg, Math.min(maxVerticalRotationDeg, rotX + deltaX));
      velX = deltaX * 26;
    } else {
      rotX = 0;
      velX = 0;
    }

    applySphereTransform();
  }

  function finishDrag(e, allowClick) {
    if (!isDragging || e.pointerId !== activePointerId) return;
    isDragging = false;
    activePointerId = null;
    root.classList.remove('is-dragging');

    try {
      root.releasePointerCapture(e.pointerId);
    } catch (_) {
      // Ignore if capture already released
    }

    if (allowClick && totalDrag < 6 && pressedTile && enableLightbox) {
      openLightbox(pressedTile.dataset.src, pressedTile.dataset.alt);
    }
    pressedTile = null;
  }

  function handlePointerUp(e) {
    finishDrag(e, true);
  }

  function handlePointerCancel(e) {
    finishDrag(e, false);
  }

  function handleKeyDown(e) {
    if (e.key === 'Escape' && lightboxOpen) {
      closeLightbox();
    }
  }

  root.addEventListener('pointerdown', handlePointerDown);
  root.addEventListener('pointermove', handlePointerMove);
  root.addEventListener('pointerup', handlePointerUp);
  root.addEventListener('pointercancel', handlePointerCancel);
  if (enableLightbox) {
    document.addEventListener('keydown', handleKeyDown);
  }

  let resizeObserver = null;
  if (typeof ResizeObserver !== 'undefined') {
    resizeObserver = new ResizeObserver(() => updateRadius());
    resizeObserver.observe(container);
  }
  window.addEventListener('resize', updateRadius);

  function tick(now) {
    if (!isVisible) {
      rafId = 0;
      return;
    }
    const dt = lastTime ? Math.min(0.05, (now - lastTime) / 1000) : 0.016;
    lastTime = now;

    let changed = false;

    if (!isDragging) {
      if (Math.abs(velY) > 0.01 || Math.abs(velX) > 0.01) {
        rotY += velY * dt;
        const dampingFactor = Math.exp(-Math.max(0.2, dragDampening) * 2.2 * dt);
        velY *= dampingFactor;

        if (maxVerticalRotationDeg > 0) {
          rotX = Math.max(-maxVerticalRotationDeg, Math.min(maxVerticalRotationDeg, rotX + velX * dt));
          velX *= dampingFactor;
        } else {
          rotX = 0;
          velX = 0;
        }
        changed = true;
      } else if (!prefersReducedMotion && !lightboxOpen && autoRotateSpeed) {
        rotY += autoRotateSpeed * dt;
        changed = true;
      }
    }

    if (changed) {
      applySphereTransform();
    }

    rafId = requestAnimationFrame(tick);
  }

  function startLoop() {
    if (rafId || !isVisible) return;
    lastTime = 0;
    rafId = requestAnimationFrame(tick);
  }

  function stopLoop() {
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
  }

  let intersectionObserver = null;
  if (typeof IntersectionObserver !== 'undefined') {
    intersectionObserver = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          isVisible = entry.isIntersecting;
          if (isVisible) startLoop();
          else stopLoop();
        });
      },
      { threshold: 0.01 }
    );
    intersectionObserver.observe(container);
  }

  updateRadius();
  startLoop();

  return {
    destroy() {
      stopLoop();
      if (resizeObserver) resizeObserver.disconnect();
      if (intersectionObserver) intersectionObserver.disconnect();
      window.removeEventListener('resize', updateRadius);
      root.removeEventListener('pointerdown', handlePointerDown);
      root.removeEventListener('pointermove', handlePointerMove);
      root.removeEventListener('pointerup', handlePointerUp);
      root.removeEventListener('pointercancel', handlePointerCancel);
      if (enableLightbox) {
        document.removeEventListener('keydown', handleKeyDown);
        if (lightboxEl && lightboxEl.parentNode) {
          lightboxEl.parentNode.removeChild(lightboxEl);
        }
      }
      container.innerHTML = '';
    }
  };
}
