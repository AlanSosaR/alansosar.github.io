/* =========================================
   INFINITE SPIRAL — Café Cortero Edition
   Hélice 3D infinita (Vanilla JS)
   ========================================= */

const DEFAULTS = {
  items: [],
  animationMode: "auto",
  speed: 0.55,
  radius: 170,
  cardWidth: 100,
  cardHeight: 100,
  verticalSpacing: 60,
  perspective: 1000,
  cardRadius: 10,
  centerScale: 1.2,
  edgeBlur: 6,
  cardsPerTurn: 7,
  pauseOnHover: true,
  direction: "up",
  rotation: 0,
  cardTilt: 0,
  edgeFade: 0.3,
  imageFit: "cover",
  grayscale: 1,
  onSelect: null
};

function clamp(val, min, max) {
  return Math.min(max, Math.max(min, val));
}

function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / Math.max(0.0001, edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/**
 * Monta una galería helicoidal 3D infinita sobre un contenedor HTML.
 * @param {HTMLElement} container
 * @param {Partial<typeof DEFAULTS>} options
 */
export function createInfiniteSpiral(container, options = {}) {
  if (!container) return null;

  const opts = { ...DEFAULTS, ...options };
  const items = Array.isArray(opts.items)
    ? opts.items.filter((item) => item && item.src)
    : [];

  if (items.length === 0) return null;

  const prefersReduced =
    typeof window !== "undefined" &&
    window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

  const cardWidth = Number(opts.cardWidth) || 100;
  const cardHeight = Number(opts.cardHeight) || 100;
  const radius = Number(opts.radius) || 170;
  const verticalSpacing = Number(opts.verticalSpacing) || 60;
  const perspective = Number(opts.perspective) || 1000;
  const cardRadius = Number(opts.cardRadius) || 0;
  const centerScale = Number(opts.centerScale) || 1;
  const edgeBlur = Math.max(0, Number(opts.edgeBlur) || 0);
  const cardsPerTurn = Math.max(1, Number(opts.cardsPerTurn) || 7);
  const edgeFade = clamp(Number(opts.edgeFade) || 0, 0, 1);
  const grayscaleTarget = clamp(Number(opts.grayscale) || 0, 0, 1);
  const baseSpeed = Number(opts.speed) || 0;
  const rotationDeg = Number(opts.rotation) || 0;
  const cardTiltDeg = Number(opts.cardTilt) || 0;
  const dirSign = opts.direction === "down" ? -1 : 1;
  const allowAuto = opts.animationMode === "auto" || opts.animationMode === "all";
  const allowDrag = opts.animationMode === "drag" || opts.animationMode === "all";

  let containerWidth = container.clientWidth || 500;
  let containerHeight = container.clientHeight || 600;
  let fitScale = 1;
  let effRadius = radius;
  let effSpacing = verticalSpacing;

  const minNeeded =
    Math.ceil(
      (Math.max(containerHeight, 600) + cardHeight * centerScale * 2) /
        Math.max(verticalSpacing, 20)
    ) + 4;
  const totalSlots = Math.max(
    items.length * 2,
    Math.ceil(minNeeded / items.length) * items.length
  );

  // Limpiar e inyectar estructura
  container.innerHTML = "";

  const root = document.createElement("div");
  root.className = "infinite-spiral";

  const stage = document.createElement("div");
  stage.className = "infinite-spiral__stage";
  stage.style.perspective = `${perspective}px`;

  const helix = document.createElement("div");
  helix.className = "infinite-spiral__helix";
  if (rotationDeg !== 0) {
    helix.style.transform = `rotate(${rotationDeg}deg)`;
  }

  const slots = [];
  let hoveredIndex = -1;

  for (let i = 0; i < totalSlots; i++) {
    const realIdx = i % items.length;
    const item = items[realIdx];
    const card = document.createElement("div");
    card.className = "infinite-spiral__card";
    card.dataset.spiralIndex = String(i);
    if (typeof opts.onSelect === "function") {
      card.setAttribute("role", "button");
      card.tabIndex = 0;
      card.setAttribute("aria-label", item.title || item.alt || `Ver imagen ${realIdx + 1}`);
    }

    const img = document.createElement("img");
    img.className = "infinite-spiral__img";
    img.src = item.src;
    img.alt = item.alt || `Café Cortero ${i + 1}`;
    img.draggable = false;
    img.decoding = "async";

    card.appendChild(img);
    helix.appendChild(card);

    card.addEventListener("pointerenter", () => {
      hoveredIndex = i;
      card.classList.add("is-hovered");
    });
    card.addEventListener("pointerleave", () => {
      if (hoveredIndex === i) hoveredIndex = -1;
      card.classList.remove("is-hovered");
    });

    if (typeof opts.onSelect === "function") {
      let downX = 0;
      let downY = 0;
      let moved = false;

      card.addEventListener("pointerdown", (e) => {
        downX = e.clientX;
        downY = e.clientY;
        moved = false;
      });
      card.addEventListener("pointermove", (e) => {
        if (Math.hypot(e.clientX - downX, e.clientY - downY) > 6) {
          moved = true;
        }
      });
      card.addEventListener("click", () => {
        if (moved) return;
        opts.onSelect(realIdx, item);
      });
      card.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          opts.onSelect(realIdx, item);
        }
      });
    }

    slots.push({ el: card, hoverT: 0 });
  }

  stage.appendChild(helix);
  root.appendChild(stage);
  container.appendChild(root);

  function updateMetrics() {
    containerWidth = container.clientWidth || 500;
    containerHeight = container.clientHeight || 600;
    fitScale = clamp(
      (containerWidth - 24) / Math.max(1, 2 * radius + cardWidth * centerScale),
      0.55,
      1
    );

    effRadius = radius * fitScale;
    effSpacing = verticalSpacing * fitScale;

    root.style.setProperty("--spiral-card-w", `${(cardWidth * fitScale).toFixed(2)}px`);
    root.style.setProperty("--spiral-card-h", `${(cardHeight * fitScale).toFixed(2)}px`);
    root.style.setProperty("--spiral-card-radius", `${(cardRadius * fitScale).toFixed(2)}px`);
    root.style.setProperty("--spiral-image-fit", opts.imageFit || "cover");
  }

  updateMetrics();

  let offset = 0;
  let speedMul = 1;
  let containerHovered = false;
  let dragging = false;
  let dragLastY = 0;
  let isInView = true;
  let isManuallyPaused = false;
  let destroyed = false;
  let rafId = null;
  let lastTime = performance.now();

  function renderFrame(dt) {
    if (dt > 0) {
      const targetMul = opts.pauseOnHover && containerHovered ? 0 : 1;
      speedMul += (targetMul - speedMul) * (1 - Math.exp(-8 * dt));

      if (allowAuto && !prefersReduced && !dragging && !isManuallyPaused) {
        offset += dirSign * baseSpeed * speedMul * dt;
      }
    }

    const halfSlots = totalSlots / 2;
    const halfHeight = Math.max(1, containerHeight / 2);
    const angleStep = (2 * Math.PI) / cardsPerTurn;
    const fadeStart = Math.max(0, 1 - edgeFade);

    for (let i = 0; i < totalSlots; i++) {
      const slot = slots[i];
      const card = slot.el;

      const targetHover = hoveredIndex === i ? 1 : 0;
      if (dt > 0) {
        slot.hoverT += (targetHover - slot.hoverT) * (1 - Math.exp(-10 * dt));
      } else {
        slot.hoverT = targetHover;
      }
      const hoverT = slot.hoverT;

      let rel = ((i - offset) % totalSlots + totalSlots) % totalSlots;
      if (rel >= halfSlots) rel -= totalSlots;

      const y = rel * effSpacing;
      const theta = rel * angleStep;
      const cosT = Math.cos(theta);
      const x = Math.sin(theta) * effRadius;
      const z = cosT * effRadius;
      const thetaDeg = (theta * 180) / Math.PI;

      const normY = Math.min(1.2, Math.abs(y) / halfHeight);
      const depthFactor = (cosT + 1) / 2;
      const centerProx = normY >= 1 ? 0 : 0.5 * (1 + Math.cos(Math.PI * normY));

      const depthScale = 0.86 + 0.14 * depthFactor;
      const focusScale =
        1 + (centerScale - 1) * centerProx * (0.45 + 0.55 * depthFactor);
      const scale = depthScale * focusScale * (1 + 0.08 * hoverT);

      const fadeAlpha =
        edgeFade > 0 && normY > fadeStart ? 1 - smoothstep(fadeStart, 1, normY) : 1;
      const depthOpacity = 0.48 + 0.52 * depthFactor;
      const opacity = clamp(fadeAlpha * depthOpacity + 0.25 * hoverT * fadeAlpha, 0, 1);

      if (opacity < 0.015) {
        card.style.visibility = "hidden";
        card.style.pointerEvents = "none";
        card.style.opacity = "0";
        continue;
      }

      const edgeProx =
        edgeFade > 0
          ? clamp((normY - fadeStart * 0.6) / Math.max(0.001, 1 - fadeStart * 0.6), 0, 1)
          : clamp(normY, 0, 1);
      const rawBlur = edgeBlur * (0.65 * edgeProx + 0.35 * (1 - depthFactor));
      const blurPx = clamp(rawBlur, 0, edgeBlur) * (1 - hoverT);
      const grayVal = grayscaleTarget * (1 - hoverT);

      const filters = [];
      if (grayVal > 0.01) filters.push(`grayscale(${grayVal.toFixed(3)})`);
      if (blurPx > 0.05) filters.push(`blur(${blurPx.toFixed(2)}px)`);

      card.style.visibility = "visible";
      card.style.pointerEvents = "auto";
      card.style.opacity = opacity.toFixed(3);
      card.style.zIndex = String(
        Math.round(z + effRadius) + 1 + (hoverT > 0.2 ? 500 : 0)
      );
      card.style.filter = filters.length > 0 ? filters.join(" ") : "none";
      card.style.transform =
        `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, ${z.toFixed(2)}px) ` +
        `rotateY(${thetaDeg.toFixed(2)}deg)` +
        (cardTiltDeg !== 0 ? ` rotateZ(${cardTiltDeg}deg)` : "") +
        ` scale(${scale.toFixed(4)})`;
    }
  }

  function tick(now) {
    if (destroyed) return;
    const dt = Math.min(0.05, Math.max(0, (now - lastTime) / 1000));
    lastTime = now;

    if (isInView && !document.hidden) {
      renderFrame(dt);
      rafId = requestAnimationFrame(tick);
    } else {
      rafId = null;
    }
  }

  function ensureLoop() {
    if (destroyed || rafId !== null || !isInView || document.hidden) return;
    lastTime = performance.now();
    rafId = requestAnimationFrame(tick);
  }

  function onPointerEnterRoot() {
    containerHovered = true;
  }

  function onPointerLeaveRoot() {
    containerHovered = false;
    dragging = false;
    hoveredIndex = -1;
    slots.forEach((s) => s.el.classList.remove("is-hovered"));
  }

  function onPointerDown(e) {
    if (!allowDrag || e.button !== 0) return;
    dragging = true;
    dragLastY = e.clientY;
  }

  function onPointerMove(e) {
    if (!dragging) return;
    const dy = e.clientY - dragLastY;
    dragLastY = e.clientY;
    offset -= dy / Math.max(20, effSpacing);
  }

  function onPointerUp() {
    dragging = false;
  }

  function onVisibilityChange() {
    if (!document.hidden) {
      ensureLoop();
    } else if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
  }

  root.addEventListener("pointerenter", onPointerEnterRoot);
  root.addEventListener("pointerleave", onPointerLeaveRoot);
  if (allowDrag) {
    root.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
  }
  document.addEventListener("visibilitychange", onVisibilityChange);

  let resizeObserver = null;
  const onResize = () => {
    updateMetrics();
    renderFrame(0);
  };

  if (typeof ResizeObserver !== "undefined") {
    resizeObserver = new ResizeObserver(onResize);
    resizeObserver.observe(container);
  } else {
    window.addEventListener("resize", onResize);
  }

  let io = null;
  if (typeof IntersectionObserver !== "undefined") {
    io = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry) return;
        isInView = entry.isIntersecting;
        if (isInView) {
          ensureLoop();
        } else if (rafId !== null) {
          cancelAnimationFrame(rafId);
          rafId = null;
        }
      },
      { threshold: 0.01 }
    );
    io.observe(container);
  }

  // Pintar primer frame inmediatamente para evitar estado vacío
  renderFrame(0);
  ensureLoop();

  return {
    pause() {
      isManuallyPaused = true;
    },
    resume() {
      isManuallyPaused = false;
      ensureLoop();
    },
    destroy() {
      destroyed = true;
      if (rafId !== null) cancelAnimationFrame(rafId);
      rafId = null;
      if (resizeObserver) resizeObserver.disconnect();
      else window.removeEventListener("resize", onResize);
      if (io) io.disconnect();
      root.removeEventListener("pointerenter", onPointerEnterRoot);
      root.removeEventListener("pointerleave", onPointerLeaveRoot);
      if (allowDrag) {
        root.removeEventListener("pointerdown", onPointerDown);
        window.removeEventListener("pointermove", onPointerMove);
        window.removeEventListener("pointerup", onPointerUp);
      }
      document.removeEventListener("visibilitychange", onVisibilityChange);
      container.innerHTML = "";
    }
  };
}
