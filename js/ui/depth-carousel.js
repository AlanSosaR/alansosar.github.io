/* =========================================
   DEPTH CAROUSEL — Café Cortero Edition
   Carrusel 3D en profundidad (Vanilla JS)
   ========================================= */

const DEFAULTS = {
  items: [],
  depth: 220,
  spread: 90,
  tilt: 22,
  tiltDirection: "right",
  perspective: 1400,
  visibleCards: 4,
  falloff: 0.2,
  blur: 6,
  autoplay: false,
  loop: true,
  cardWidth: 300,
  cardHeight: 380,
  radius: 18,
  tint: "#05060a",
  duration: 700,
  ease: "power3.out",
  autoplayDelay: 3200,
  showControls: true,
  showIndicators: true,
  initialIndex: 0,
  onChange: null
};

const EASE_MAP = {
  "power3.out": "cubic-bezier(0.22, 1, 0.36, 1)",
  "power2.out": "cubic-bezier(0.16, 1, 0.3, 1)",
  "power4.out": "cubic-bezier(0.16, 1, 0.3, 1)",
  linear: "linear"
};

function clamp(val, min, max) {
  return Math.min(max, Math.max(min, val));
}

/**
 * Monta un carrusel 3D con apilamiento en profundidad dentro de un contenedor HTML.
 * @param {HTMLElement} container
 * @param {Partial<typeof DEFAULTS>} options
 */
export function createDepthCarousel(container, options = {}) {
  if (!container) return null;

  const opts = { ...DEFAULTS, ...options };
  const items = Array.isArray(opts.items)
    ? opts.items.filter((item) => item && item.image)
    : [];

  if (items.length === 0) return null;

  const prefersReduced =
    typeof window !== "undefined" &&
    window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

  const depth = Math.max(0, Number(opts.depth) ?? 220);
  const spread = Math.max(0, Number(opts.spread) ?? 90);
  const tilt = Number(opts.tilt) ?? 22;
  const dir = opts.tiltDirection === "left" ? -1 : 1;
  const perspective = Math.max(200, Number(opts.perspective) || 1400);
  const visibleCards = Math.max(1, Math.round(Number(opts.visibleCards) || 4));
  const falloff = clamp(Number(opts.falloff) ?? 0.2, 0, 0.9);
  const maxBlur = Math.max(0, Number(opts.blur) ?? 6);
  const baseCardWidth = Math.max(80, Number(opts.cardWidth) || 300);
  const baseCardHeight = Math.max(80, Number(opts.cardHeight) || 380);
  const baseRadius = Math.max(0, Number(opts.radius) ?? 18);
  const duration = prefersReduced ? 0 : Math.max(100, Number(opts.duration) || 700);
  const cssEase = EASE_MAP[opts.ease] || opts.ease || EASE_MAP["power3.out"];
  const loop = opts.loop !== false;
  const stackCount = Math.min(visibleCards, items.length);

  container.innerHTML = "";

  const root = document.createElement("div");
  root.className = "depth-carousel";
  root.setAttribute("tabindex", "0");
  root.setAttribute("role", "region");
  root.setAttribute("aria-roledescription", "carrusel");

  root.style.setProperty("--dc-perspective", `${perspective}px`);
  root.style.setProperty("--dc-tint", opts.tint || "#05060a");
  root.style.setProperty("--dc-duration", `${duration}ms`);
  root.style.setProperty("--dc-ease", cssEase);

  const viewport = document.createElement("div");
  viewport.className = "depth-carousel__viewport";

  const stage = document.createElement("div");
  stage.className = "depth-carousel__stage";

  const cards = [];
  const dots = [];
  const cleanups = [];
  let activeIndex = items.length > 0
    ? clamp(Math.round(Number(opts.initialIndex) || 0), 0, items.length - 1)
    : 0;
  let fitScale = 1;
  let effDepth = depth;
  let effSpread = spread;
  let centerOffsetX = 0;
  let autoplayTimer = null;
  let pointerStartX = null;
  let justDragged = false;

  items.forEach((item, index) => {
    const card = document.createElement("div");
    card.className = "depth-carousel__card";
    card.dataset.index = String(index);

    const img = document.createElement("img");
    img.className = "depth-carousel__img";
    img.src = item.image;
    img.alt = item.alt || `Café Cortero ${index + 1}`;
    img.draggable = false;
    img.decoding = "async";

    const tintOverlay = document.createElement("div");
    tintOverlay.className = "depth-carousel__tint";

    card.appendChild(img);
    card.appendChild(tintOverlay);
    stage.appendChild(card);

    const onCardClick = () => {
      if (justDragged) return;
      if (index !== activeIndex) {
        goTo(index);
      }
    };
    card.addEventListener("click", onCardClick);
    cleanups.push(() => card.removeEventListener("click", onCardClick));

    cards.push({ el: card, tintOverlay });
  });

  viewport.appendChild(stage);
  root.appendChild(viewport);

  let prevBtn = null;
  let nextBtn = null;

  if (opts.showControls || opts.showIndicators) {
    const nav = document.createElement("div");
    nav.className = "depth-carousel__nav";

    if (opts.showControls) {
      prevBtn = document.createElement("button");
      prevBtn.type = "button";
      prevBtn.className = "depth-carousel__btn depth-carousel__btn--prev";
      prevBtn.setAttribute("aria-label", "Imagen anterior");
      prevBtn.innerHTML = '<span class="material-symbols-outlined">chevron_left</span>';
      const onPrev = () => prev();
      prevBtn.addEventListener("click", onPrev);
      cleanups.push(() => prevBtn.removeEventListener("click", onPrev));
      nav.appendChild(prevBtn);
    }

    if (opts.showIndicators) {
      const indicators = document.createElement("div");
      indicators.className = "depth-carousel__indicators";
      items.forEach((_, index) => {
        const dot = document.createElement("button");
        dot.type = "button";
        dot.className = "depth-carousel__dot";
        dot.setAttribute("aria-label", `Ver imagen ${index + 1}`);
        const onDot = () => goTo(index);
        dot.addEventListener("click", onDot);
        cleanups.push(() => dot.removeEventListener("click", onDot));
        indicators.appendChild(dot);
        dots.push(dot);
      });
      nav.appendChild(indicators);
    }

    if (opts.showControls) {
      nextBtn = document.createElement("button");
      nextBtn.type = "button";
      nextBtn.className = "depth-carousel__btn depth-carousel__btn--next";
      nextBtn.setAttribute("aria-label", "Siguiente imagen");
      nextBtn.innerHTML = '<span class="material-symbols-outlined">chevron_right</span>';
      const onNext = () => next();
      nextBtn.addEventListener("click", onNext);
      cleanups.push(() => nextBtn.removeEventListener("click", onNext));
      nav.appendChild(nextBtn);
    }

    root.appendChild(nav);
  }

  container.appendChild(root);

  function updateMetrics() {
    const vw = viewport.clientWidth || baseCardWidth;
    const vh = viewport.clientHeight || baseCardHeight;
    const rad = (Math.abs(tilt) * Math.PI) / 180;
    const cosT = Math.cos(rad);
    const sinT = Math.sin(rad);

    function measureExtent(scale) {
      const halfW = (baseCardWidth * scale) / 2;
      const sp = spread * scale;
      const dp = depth * scale;
      let offset = 0;
      let minX = -halfW;
      let maxX = halfW;

      for (let pass = 0; pass < 3; pass++) {
        minX = offset - halfW;
        maxX = offset + halfW;
        for (let step = 1; step < stackCount; step++) {
          const cx = offset + dir * step * sp;
          const cz = -step * dp;
          const zRight = cz + dir * halfW * sinT;
          const zLeft = cz - dir * halfW * sinT;
          const projRight =
            ((cx + halfW * cosT) * perspective) / Math.max(100, perspective - zRight);
          const projLeft =
            ((cx - halfW * cosT) * perspective) / Math.max(100, perspective - zLeft);
          if (projRight > maxX) maxX = projRight;
          if (projLeft < minX) minX = projLeft;
        }
        offset -= (minX + maxX) / 2;
      }

      return { spanW: maxX - minX, offset };
    }

    const maxW = Math.max(120, vw - 20);
    const maxH = Math.max(120, vh - 16);
    const maxScaleByH = clamp(maxH / Math.max(1, baseCardHeight), 0.45, 1);

    let chosenScale = maxScaleByH;
    let extent = measureExtent(chosenScale);

    if (extent.spanW > maxW) {
      let lo = 0.45;
      let hi = chosenScale;
      for (let iter = 0; iter < 10; iter++) {
        const mid = (lo + hi) / 2;
        if (measureExtent(mid).spanW <= maxW) lo = mid;
        else hi = mid;
      }
      chosenScale = lo;
      extent = measureExtent(chosenScale);
    }

    fitScale = chosenScale;
    const effCardW = baseCardWidth * fitScale;
    const effCardH = baseCardHeight * fitScale;
    const effRadius = baseRadius * fitScale;
    effDepth = depth * fitScale;
    effSpread = spread * fitScale;
    centerOffsetX = extent.offset;

    root.style.setProperty("--dc-card-w", `${effCardW.toFixed(2)}px`);
    root.style.setProperty("--dc-card-h", `${effCardH.toFixed(2)}px`);
    root.style.setProperty("--dc-radius", `${effRadius.toFixed(2)}px`);
  }

  function render() {
    const total = items.length;

    for (let i = 0; i < total; i++) {
      const { el, tintOverlay } = cards[i];
      const step = loop ? (((i - activeIndex) % total) + total) % total : i - activeIndex;

      if (step === 0) {
        el.classList.add("is-active");
        el.style.transform = `translate3d(${centerOffsetX.toFixed(2)}px, 0, 0) rotateY(0deg)`;
        el.style.opacity = "1";
        el.style.filter = "none";
        el.style.zIndex = String(stackCount + 10);
        el.style.pointerEvents = "auto";
        tintOverlay.style.opacity = "0";
      } else if (step > 0 && step < stackCount) {
        const x = centerOffsetX + dir * step * effSpread;
        const z = -step * effDepth;
        const rotY = -dir * tilt;
        const norm = stackCount > 1 ? step / (stackCount - 1) : 0;
        const opacity = clamp(1 - step * falloff, 0.05, 1);
        const blurPx = clamp(maxBlur * Math.pow(norm, 0.85), 0, maxBlur);
        const tintOpacity = clamp(step * falloff * 1.15, 0, 0.72);

        el.classList.remove("is-active");
        el.style.transform = `translate3d(${x.toFixed(2)}px, 0, ${z.toFixed(2)}px) rotateY(${rotY}deg)`;
        el.style.opacity = opacity.toFixed(3);
        el.style.filter = blurPx > 0.05 ? `blur(${blurPx.toFixed(2)}px)` : "none";
        el.style.zIndex = String(stackCount + 10 - step);
        el.style.pointerEvents = "auto";
        tintOverlay.style.opacity = tintOpacity.toFixed(3);
      } else {
        const x = centerOffsetX + dir * stackCount * effSpread;
        const z = -stackCount * effDepth;
        const rotY = -dir * tilt;

        el.classList.remove("is-active");
        el.style.transform = `translate3d(${x.toFixed(2)}px, 0, ${z.toFixed(2)}px) rotateY(${rotY}deg)`;
        el.style.opacity = "0";
        el.style.filter = maxBlur > 0 ? `blur(${maxBlur}px)` : "none";
        el.style.zIndex = "1";
        el.style.pointerEvents = "none";
        tintOverlay.style.opacity = "0.72";
      }
    }

    dots.forEach((dot, i) => {
      const active = i === activeIndex;
      dot.classList.toggle("is-active", active);
      if (active) dot.setAttribute("aria-current", "true");
      else dot.removeAttribute("aria-current");
    });

    if (!loop) {
      if (prevBtn) prevBtn.disabled = activeIndex <= 0;
      if (nextBtn) nextBtn.disabled = activeIndex >= total - 1;
    }
  }

  function goTo(index, { silent = false } = {}) {
    const total = items.length;
    if (total === 0) return;
    const prevIndex = activeIndex;
    if (loop) {
      activeIndex = ((Math.round(index) % total) + total) % total;
    } else {
      activeIndex = clamp(Math.round(index), 0, total - 1);
    }
    render();
    resetAutoplay();
    if (activeIndex !== prevIndex && !silent && typeof opts.onChange === "function") {
      opts.onChange(activeIndex, items[activeIndex]);
    }
  }

  function next() {
    goTo(activeIndex + 1);
  }

  function prev() {
    goTo(activeIndex - 1);
  }

  function stopAutoplay() {
    if (autoplayTimer) {
      clearInterval(autoplayTimer);
      autoplayTimer = null;
    }
  }

  function resetAutoplay() {
    stopAutoplay();
    if (opts.autoplay && !prefersReduced && items.length > 1) {
      const delay = Math.max(800, Number(opts.autoplayDelay) || 3200);
      autoplayTimer = setInterval(next, delay);
    }
  }

  function onPointerDown(e) {
    if (e.button !== undefined && e.button !== 0) return;
    pointerStartX = e.clientX;
    justDragged = false;
  }

  function onPointerUp(e) {
    if (pointerStartX === null) return;
    const dx = e.clientX - pointerStartX;
    pointerStartX = null;
    if (Math.abs(dx) >= 40) {
      justDragged = true;
      setTimeout(() => {
        justDragged = false;
      }, 60);
      if (dx < 0) next();
      else prev();
    }
  }

  function onPointerCancel() {
    pointerStartX = null;
  }

  function onKeyDown(e) {
    if (e.key === "ArrowRight") {
      e.preventDefault();
      next();
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      prev();
    }
  }

  viewport.addEventListener("pointerdown", onPointerDown);
  viewport.addEventListener("pointerup", onPointerUp);
  viewport.addEventListener("pointercancel", onPointerCancel);
  root.addEventListener("keydown", onKeyDown);

  let ro = null;
  const onResize = () => {
    updateMetrics();
    render();
  };

  if (typeof ResizeObserver !== "undefined") {
    ro = new ResizeObserver(onResize);
    ro.observe(viewport);
  } else {
    window.addEventListener("resize", onResize);
  }

  updateMetrics();
  render();
  resetAutoplay();

  return {
    next,
    prev,
    goTo,
    getActive() {
      return activeIndex;
    },
    destroy() {
      stopAutoplay();
      if (ro) ro.disconnect();
      else window.removeEventListener("resize", onResize);
      viewport.removeEventListener("pointerdown", onPointerDown);
      viewport.removeEventListener("pointerup", onPointerUp);
      viewport.removeEventListener("pointercancel", onPointerCancel);
      root.removeEventListener("keydown", onKeyDown);
      cleanups.forEach((fn) => fn());
      container.innerHTML = "";
    }
  };
}
