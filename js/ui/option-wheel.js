/* =========================================
   OPTION WHEEL — Café Cortero Edition
   Selector curvo interactivo (Vanilla JS)
   ========================================= */

const DEFAULTS = {
  items: [],
  defaultSelected: 2,
  textColor: "#6B6B6B",
  activeColor: "#377b4c",
  side: "left",
  fontSize: 2.05,
  spacing: 1.55,
  curve: 1,
  tilt: 6,
  blur: 2,
  fade: 0.25,
  smoothing: 200,
  inset: 44,
  loop: false,
  draggable: true,
  soundUrl: null,
  soundVolume: 0.5,
  onChange: null
};

function clamp(val, min, max) {
  return Math.min(max, Math.max(min, val));
}

/**
 * Monta una rueda curva interactiva de selección dentro de un contenedor HTML.
 * @param {HTMLElement} container
 * @param {Partial<typeof DEFAULTS>} options
 */
export function createOptionWheel(container, options = {}) {
  if (!container) return null;

  const opts = { ...DEFAULTS, ...options };
  const rawItems = Array.isArray(opts.items) ? opts.items : [];
  if (rawItems.length === 0) return null;

  const items = rawItems.map((entry, idx) =>
    typeof entry === "string"
      ? { label: entry, index: idx }
      : { ...entry, label: entry?.label || String(entry || idx + 1) }
  );

  const prefersReduced =
    typeof window !== "undefined" &&
    window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

  const baseFontRem = Math.max(0.9, Number(opts.fontSize) || 2.05);
  const baseFontPx = baseFontRem * 16;
  const spacing = Math.max(1, Number(opts.spacing) || 1.55);
  const curve = Number(opts.curve) ?? 1;
  const tilt = Number(opts.tilt) ?? 6;
  const maxBlur = Math.max(0, Number(opts.blur) ?? 2);
  const minOpacity = clamp(Number(opts.fade) ?? 0.25, 0.05, 1);
  const smoothingMs = Math.max(40, Number(opts.smoothing) || 200);
  const baseInset = Math.max(12, Number(opts.inset) ?? 44);
  const loop = Boolean(opts.loop);
  const draggable = opts.draggable !== false;
  const sideSign = opts.side === "right" ? -1 : 1;
  const soundVolume = clamp(Number(opts.soundVolume) ?? 0.5, 0, 1);

  container.innerHTML = "";

  const root = document.createElement("div");
  root.className = "option-wheel";
  if (opts.side === "right") root.classList.add("option-wheel--right");
  root.setAttribute("role", "listbox");
  root.setAttribute("tabindex", "0");
  root.style.setProperty("--ow-text-color", opts.textColor || "#6B6B6B");
  root.style.setProperty("--ow-active-color", opts.activeColor || "#377b4c");

  const indicator = document.createElement("div");
  indicator.className = "option-wheel__indicator";
  indicator.setAttribute("aria-hidden", "true");

  const track = document.createElement("div");
  track.className = "option-wheel__track";

  root.appendChild(indicator);
  root.appendChild(track);
  container.appendChild(root);

  const buttons = [];
  const cleanups = [];
  const total = items.length;
  let selectedIndex = clamp(Math.round(Number(opts.defaultSelected) || 0), 0, total - 1);
  let targetIndex = selectedIndex;
  let visualIndex = selectedIndex;

  let effFontSizePx = baseFontPx;
  let effInset = baseInset;
  let rowStep = effFontSizePx * spacing;
  let rafId = null;
  let lastTime = performance.now();
  let audioCtx = null;

  // Variables de arrastre
  let pointerId = null;
  let dragStartY = 0;
  let dragStartVisual = 0;
  let isDragging = false;
  let dragCommitted = false;

  function playTickSound() {
    if (soundVolume <= 0) return;
    if (opts.soundUrl) {
      try {
        const audio = new Audio(opts.soundUrl);
        audio.volume = soundVolume;
        audio.play().catch(() => {});
      } catch (_) {}
      return;
    }

    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      if (!audioCtx) audioCtx = new Ctx();
      if (audioCtx.state === "suspended") {
        audioCtx.resume().catch(() => {});
      }
      const now = audioCtx.currentTime;
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.exponentialRampToValueAtTime(180, now + 0.015);
      gain.gain.setValueAtTime(0.05 * soundVolume, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.016);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start(now);
      osc.stop(now + 0.018);
    } catch (_) {}
  }

  function updateMetrics() {
    const w = container.clientWidth || 460;
    const scale = clamp(w / 480, 0.62, 1);
    effFontSizePx = clamp(baseFontPx * scale, 18, baseFontPx);
    effInset = Math.max(20, Math.round(baseInset * scale));
    rowStep = effFontSizePx * spacing;

    root.style.setProperty("--ow-font-size", `${effFontSizePx.toFixed(2)}px`);
    root.style.setProperty("--ow-inset", `${effInset}px`);
  }

  function wrapDiff(i, center) {
    let diff = i - center;
    if (loop && total > 1) {
      const half = total / 2;
      diff = ((diff % total) + total) % total;
      if (diff >= half) diff -= total;
    }
    return diff;
  }

  function renderWheel() {
    const activeRounded = clamp(
      loop ? ((Math.round(targetIndex) % total) + total) % total : Math.round(targetIndex),
      0,
      total - 1
    );

    for (let i = 0; i < total; i++) {
      const btn = buttons[i];
      const diff = wrapDiff(i, visualIndex);
      const absDiff = Math.abs(diff);

      const y = diff * rowStep;
      const curveX = sideSign * (diff * diff) * 14 * curve;
      const rotZ = sideSign * diff * tilt;
      const scale = clamp(1 - absDiff * 0.11, 0.72, 1);
      const opacity = clamp(1 - absDiff * 0.34, minOpacity, 1);
      const blurPx = clamp(absDiff * maxBlur, 0, maxBlur * 2.5);

      const isActive = i === activeRounded;
      btn.classList.toggle("is-active", isActive);
      btn.setAttribute("aria-selected", isActive ? "true" : "false");

      btn.style.opacity = opacity.toFixed(3);
      btn.style.filter = blurPx > 0.05 ? `blur(${blurPx.toFixed(2)}px)` : "none";
      btn.style.transform =
        `translate3d(${curveX.toFixed(2)}px, calc(-50% + ${y.toFixed(2)}px), 0) ` +
        `rotate(${rotZ.toFixed(2)}deg) scale(${scale.toFixed(4)})`;
    }
  }

  function stepAnimation(now) {
    const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
    lastTime = now;

    if (!isDragging) {
      if (prefersReduced) {
        visualIndex = targetIndex;
      } else {
        const tau = Math.max(0.04, smoothingMs / 1000);
        const factor = 1 - Math.exp(-dt / tau);
        visualIndex += (targetIndex - visualIndex) * factor;
      }

      if (Math.abs(targetIndex - visualIndex) < 0.0015) {
        visualIndex = targetIndex;
        renderWheel();
        rafId = null;
        return;
      }
    }

    renderWheel();
    rafId = requestAnimationFrame(stepAnimation);
  }

  function ensureAnimLoop() {
    if (rafId !== null) return;
    lastTime = performance.now();
    rafId = requestAnimationFrame(stepAnimation);
  }

  function select(index, { silent = false } = {}) {
    const resolved = loop
      ? ((Math.round(index) % total) + total) % total
      : clamp(Math.round(index), 0, total - 1);

    const changed = resolved !== selectedIndex;
    selectedIndex = resolved;
    targetIndex = resolved;

    if (changed && !silent) {
      playTickSound();
      if (typeof opts.onChange === "function") {
        opts.onChange(selectedIndex, items[selectedIndex]);
      }
    }

    if (prefersReduced) {
      visualIndex = targetIndex;
      renderWheel();
    } else {
      ensureAnimLoop();
    }
  }

  items.forEach((item, index) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "option-wheel__item";
    btn.setAttribute("role", "option");
    btn.setAttribute("aria-selected", index === selectedIndex ? "true" : "false");
    btn.textContent = item.label;

    const onClick = () => {
      if (dragCommitted) return;
      select(index);
    };

    btn.addEventListener("click", onClick);
    cleanups.push(() => btn.removeEventListener("click", onClick));

    track.appendChild(btn);
    buttons.push(btn);
  });

  function onPointerDown(e) {
    if (!draggable || (e.button !== undefined && e.button !== 0)) return;
    pointerId = e.pointerId;
    dragStartY = e.clientY;
    dragStartVisual = visualIndex;
    isDragging = true;
    dragCommitted = false;
  }

  function onPointerMove(e) {
    if (!isDragging || e.pointerId !== pointerId) return;
    const dy = e.clientY - dragStartY;
    if (!dragCommitted && Math.abs(dy) > 6) {
      dragCommitted = true;
      root.classList.add("is-dragging");
      try {
        root.setPointerCapture(pointerId);
      } catch (_) {}
    }
    if (!dragCommitted) return;

    let nextVisual = dragStartVisual - dy / Math.max(24, rowStep);
    if (!loop) {
      nextVisual = clamp(nextVisual, -0.25, total - 1 + 0.25);
    }
    visualIndex = nextVisual;
    renderWheel();
  }

  function finishDrag(e) {
    if (!isDragging || (e && e.pointerId !== pointerId)) return;
    const wasDragged = dragCommitted;
    isDragging = false;
    pointerId = null;
    root.classList.remove("is-dragging");

    if (e && wasDragged) {
      try {
        if (root.hasPointerCapture?.(e.pointerId)) {
          root.releasePointerCapture(e.pointerId);
        }
      } catch (_) {}
    }

    if (wasDragged) {
      const snapped = loop
        ? ((Math.round(visualIndex) % total) + total) % total
        : clamp(Math.round(visualIndex), 0, total - 1);
      select(snapped);
      setTimeout(() => {
        dragCommitted = false;
      }, 60);
    }
  }

  function onKeyDown(e) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      select(selectedIndex + 1);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      select(selectedIndex - 1);
    }
  }

  root.addEventListener("pointerdown", onPointerDown);
  window.addEventListener("pointermove", onPointerMove);
  window.addEventListener("pointerup", finishDrag);
  window.addEventListener("pointercancel", finishDrag);
  root.addEventListener("keydown", onKeyDown);

  let ro = null;
  const onResize = () => {
    updateMetrics();
    renderWheel();
  };

  if (typeof ResizeObserver !== "undefined") {
    ro = new ResizeObserver(onResize);
    ro.observe(container);
  } else {
    window.addEventListener("resize", onResize);
  }

  updateMetrics();
  renderWheel();

  return {
    select,
    getSelected() {
      return selectedIndex;
    },
    destroy() {
      if (rafId !== null) cancelAnimationFrame(rafId);
      if (ro) ro.disconnect();
      else window.removeEventListener("resize", onResize);
      root.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", finishDrag);
      window.removeEventListener("pointercancel", finishDrag);
      root.removeEventListener("keydown", onKeyDown);
      cleanups.forEach((fn) => fn());
      if (audioCtx) audioCtx.close().catch(() => {});
      container.innerHTML = "";
    }
  };
}
