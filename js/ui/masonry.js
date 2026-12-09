/* =========================================
   MASONRY — Café Cortero Edition
   Grilla asimétrica interactiva (Vanilla JS)
   ========================================= */

const DEFAULTS = {
  items: [],
  columnWidth: 240,
  gap: 12,
  radius: 12,
  animateFrom: "bottom",
  hoverEffect: "zoom",
  captions: "hover",
  lightbox: true,
  draggable: true,
  columns: "auto",
  stagger: 0.05,
  duration: 0.6,
  bounce: 0.15,
  blurToFocus: true,
  focusOnHover: false,
  parallax: 0,
  revealOnScroll: true,
  onSelect: null
};

/**
 * Monta una grilla Masonry asimétrica con reordenamiento por arrastre y lightbox opcional.
 * @param {HTMLElement} container
 * @param {Partial<typeof DEFAULTS>} options
 */
export function createMasonry(container, options = {}) {
  if (!container) return null;

  const opts = { ...DEFAULTS, ...options };
  const items = Array.isArray(opts.items)
    ? opts.items.filter((item) => item && item.img)
    : [];

  if (items.length === 0) return null;

  const prefersReduced =
    typeof window !== "undefined" &&
    window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

  const colWidthTarget = Math.max(120, Number(opts.columnWidth) || 240);
  const gap = Math.max(0, Number(opts.gap) ?? 12);
  const radius = Math.max(0, Number(opts.radius) ?? 12);
  const duration = Math.max(0.1, Number(opts.duration) || 0.6);
  const stagger = Math.max(0, Number(opts.stagger) || 0);
  const bounce = Math.min(0.45, Math.max(0, Number(opts.bounce) ?? 0.15));
  const easeCurve = `cubic-bezier(0.22, ${(1 + bounce).toFixed(2)}, 0.36, 1)`;

  container.innerHTML = "";

  const root = document.createElement("div");
  root.className = "masonry-grid";
  if (opts.hoverEffect === "zoom") root.classList.add("has-hover-zoom");
  if (opts.blurToFocus && !prefersReduced) root.classList.add("has-blur-to-focus");
  if (opts.captions === "always") root.classList.add("has-always-captions");
  else if (opts.captions !== false && opts.captions !== "none") {
    root.classList.add("has-hover-captions");
  }

  root.style.setProperty("--masonry-radius", `${radius}px`);
  root.style.setProperty("--masonry-duration", `${prefersReduced ? 0 : duration}s`);
  root.style.setProperty("--masonry-ease", easeCurve);

  const cards = [];
  const cleanups = [];
  let order = items.map((_, i) => i);
  const cardPositions = new Array(items.length);
  let isRevealed = !opts.revealOnScroll || prefersReduced;
  if (isRevealed) root.classList.add("is-revealed");

  let staggerTimer = null;
  let io = null;
  let lightboxEl = null;
  let lightboxIndex = 0;

  // Variables de drag
  let dragIdx = -1;
  let dragPointerId = null;
  let pointerDownX = 0;
  let pointerDownY = 0;
  let initialCardX = 0;
  let initialCardY = 0;
  let dragCommitted = false;

  items.forEach((item, index) => {
    const el = document.createElement("div");
    el.className = "masonry-grid__item";
    el.dataset.index = String(index);
    el.setAttribute("role", "button");
    el.setAttribute("tabindex", "0");
    el.setAttribute("aria-label", item.title || `Elemento ${index + 1}`);

    const img = document.createElement("img");
    img.className = "masonry-grid__img";
    img.src = item.img;
    img.alt = item.title || `Café Cortero ${index + 1}`;
    img.draggable = false;
    img.decoding = "async";

    const scrim = document.createElement("div");
    scrim.className = "masonry-grid__scrim";

    el.appendChild(img);
    el.appendChild(scrim);

    if (item.title || item.icon) {
      const chip = document.createElement("div");
      chip.className = "masonry-grid__chip";
      if (item.icon) {
        const chipIcon = document.createElement("span");
        chipIcon.className = "material-symbols-outlined";
        chipIcon.setAttribute("aria-hidden", "true");
        chipIcon.textContent = item.icon;
        chip.appendChild(chipIcon);
      }
      if (item.title) {
        const chipLabel = document.createElement("span");
        chipLabel.textContent = item.title;
        chip.appendChild(chipLabel);
      }
      el.appendChild(chip);
    }

    const caption = document.createElement("div");
    caption.className = "masonry-grid__caption";

    if (item.title) {
      const titleEl = document.createElement("h3");
      titleEl.className = "masonry-grid__title";
      titleEl.textContent = item.title;
      caption.appendChild(titleEl);
    }

    if (item.desc) {
      const descEl = document.createElement("p");
      descEl.className = "masonry-grid__desc";
      descEl.textContent = item.desc;
      caption.appendChild(descEl);
    }

    if (Array.isArray(item.tags) && item.tags.length > 0) {
      const tagsEl = document.createElement("div");
      tagsEl.className = "masonry-grid__tags";
      item.tags.forEach((tag) => {
        const span = document.createElement("span");
        span.textContent = tag;
        tagsEl.appendChild(span);
      });
      caption.appendChild(tagsEl);
    }

    el.appendChild(caption);
    root.appendChild(el);
    cards.push(el);

    const onPointerDown = (e) => {
      if (!opts.draggable || (e.button !== undefined && e.button !== 0)) return;
      dragIdx = index;
      dragPointerId = e.pointerId;
      pointerDownX = e.clientX;
      pointerDownY = e.clientY;
      const pos = cardPositions[index] || { x: 0, y: 0 };
      initialCardX = pos.x;
      initialCardY = pos.y;
      dragCommitted = false;
    };

    const onClick = () => {
      if (dragCommitted) return;
      if (typeof opts.onSelect === "function") {
        opts.onSelect(index, item);
      } else if (opts.lightbox) {
        openLightbox(index);
      } else if (item.url && item.url !== "#") {
        window.open(item.url, "_blank", "noopener,noreferrer");
      }
    };

    const onKeyDown = (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        onClick();
      }
    };

    el.addEventListener("pointerdown", onPointerDown);
    el.addEventListener("click", onClick);
    el.addEventListener("keydown", onKeyDown);

    cleanups.push(() => {
      el.removeEventListener("pointerdown", onPointerDown);
      el.removeEventListener("click", onClick);
      el.removeEventListener("keydown", onKeyDown);
    });
  });

  container.appendChild(root);

  function layout() {
    const w = container.clientWidth || 480;
    const colCount =
      opts.columns === "auto" || typeof opts.columns !== "number"
        ? Math.max(w >= 340 ? 2 : 1, Math.floor((w + gap) / (colWidthTarget + gap)))
        : Math.max(1, Math.round(opts.columns));

    const colW = (w - gap * (colCount - 1)) / colCount;
    const colHeights = new Array(colCount).fill(0);
    const yOffsetInitial =
      !isRevealed && opts.animateFrom === "bottom" && !prefersReduced ? 56 : 0;

    order.forEach((itemIdx) => {
      const item = items[itemIdx];
      const el = cards[itemIdx];

      let minCol = 0;
      for (let c = 1; c < colCount; c++) {
        if (colHeights[c] < colHeights[minCol]) minCol = c;
      }

      const ratio = (Number(item.height) || 700) / Math.max(1, Number(item.width) || 600);
      const h = Math.round(colW * ratio);
      const x = minCol * (colW + gap);
      const y = colHeights[minCol];

      colHeights[minCol] += h + gap;
      cardPositions[itemIdx] = { x, y, w: colW, h };

      el.style.width = `${colW.toFixed(2)}px`;
      el.style.height = `${h}px`;

      if (itemIdx !== dragIdx || !dragCommitted) {
        el.style.transform = `translate3d(${x.toFixed(2)}px, ${(y + yOffsetInitial).toFixed(2)}px, 0)`;
      }
    });

    const totalH = Math.max(200, ...colHeights.map((ch) => Math.max(0, ch - gap)));
    root.style.height = `${Math.round(totalH)}px`;
  }

  function onPointerMove(e) {
    if (dragIdx < 0 || e.pointerId !== dragPointerId) return;
    const dx = e.clientX - pointerDownX;
    const dy = e.clientY - pointerDownY;

    if (!dragCommitted && Math.hypot(dx, dy) > 8) {
      dragCommitted = true;
      const el = cards[dragIdx];
      el.classList.add("is-dragging");
      try {
        el.setPointerCapture(dragPointerId);
      } catch (_) {}
    }

    if (!dragCommitted) return;

    const el = cards[dragIdx];
    const curX = initialCardX + dx;
    const curY = initialCardY + dy;
    el.style.transform = `translate3d(${curX.toFixed(2)}px, ${curY.toFixed(2)}px, 0)`;

    const activePos = cardPositions[dragIdx];
    if (!activePos) return;
    const cx = curX + activePos.w / 2;
    const cy = curY + activePos.h / 2;

    const fromSlot = order.indexOf(dragIdx);
    for (let slot = 0; slot < order.length; slot++) {
      const targetIdx = order[slot];
      if (targetIdx === dragIdx) continue;
      const targetPos = cardPositions[targetIdx];
      if (!targetPos) continue;
      if (
        cx >= targetPos.x &&
        cx <= targetPos.x + targetPos.w &&
        cy >= targetPos.y &&
        cy <= targetPos.y + targetPos.h
      ) {
        order.splice(fromSlot, 1);
        order.splice(slot, 0, dragIdx);
        layout();
        break;
      }
    }
  }

  function finishDrag(e) {
    if (dragIdx < 0 || (e && e.pointerId !== dragPointerId)) return;
    const el = cards[dragIdx];
    const wasDragged = dragCommitted;

    el.classList.remove("is-dragging");
    if (e && wasDragged) {
      try {
        if (el.hasPointerCapture?.(e.pointerId)) {
          el.releasePointerCapture(e.pointerId);
        }
      } catch (_) {}
    }

    dragIdx = -1;
    dragPointerId = null;

    if (wasDragged) {
      layout();
      setTimeout(() => {
        dragCommitted = false;
      }, 60);
    }
  }

  if (opts.draggable) {
    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", finishDrag);
    window.addEventListener("pointercancel", finishDrag);
  }

  // Lightbox modal
  let lbImg = null;
  let lbStage = null;
  let lbIcon = null;
  let lbTitle = null;
  let lbDesc = null;
  let lbTags = null;
  let lbCurrent = null;
  let lbTotal = null;
  let lbFill = null;
  let lbTouchStartX = 0;

  function pad2(num) {
    return String(num).padStart(2, "0");
  }

  function ensureLightbox() {
    if (lightboxEl) return;

    lightboxEl = document.createElement("div");
    lightboxEl.className = "masonry-lightbox";
    lightboxEl.setAttribute("role", "dialog");
    lightboxEl.setAttribute("aria-modal", "true");
    lightboxEl.setAttribute("aria-label", "Visor ampliado");

    const closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.className = "masonry-lightbox__close";
    closeBtn.setAttribute("aria-label", "Cerrar visor");
    closeBtn.innerHTML = '<span class="material-symbols-outlined">close</span>';
    closeBtn.addEventListener("click", closeLightbox);

    lbStage = document.createElement("div");
    lbStage.className = "masonry-lightbox__stage";

    lbImg = document.createElement("img");
    lbImg.className = "masonry-lightbox__img";

    const scrim = document.createElement("div");
    scrim.className = "masonry-lightbox__scrim";
    scrim.setAttribute("aria-hidden", "true");

    lbStage.appendChild(lbImg);
    lbStage.appendChild(scrim);

    const info = document.createElement("div");
    info.className = "masonry-lightbox__info";

    const head = document.createElement("div");
    head.className = "masonry-lightbox__info-head";
    lbIcon = document.createElement("span");
    lbIcon.className = "material-symbols-outlined";
    lbIcon.setAttribute("aria-hidden", "true");
    lbTitle = document.createElement("h3");
    lbTitle.className = "masonry-lightbox__title";
    head.appendChild(lbIcon);
    head.appendChild(lbTitle);

    lbDesc = document.createElement("p");
    lbDesc.className = "masonry-lightbox__desc";

    lbTags = document.createElement("div");
    lbTags.className = "masonry-lightbox__tags";

    const controls = document.createElement("div");
    controls.className = "masonry-lightbox__controls";

    const prevBtn = document.createElement("button");
    prevBtn.type = "button";
    prevBtn.className = "masonry-lightbox__nav masonry-lightbox__nav--prev";
    prevBtn.setAttribute("aria-label", "Imagen anterior");
    prevBtn.innerHTML = '<span class="material-symbols-outlined">chevron_left</span>';
    prevBtn.addEventListener("click", () => {
      openLightbox((lightboxIndex - 1 + items.length) % items.length);
    });

    const progress = document.createElement("div");
    progress.className = "masonry-lightbox__progress";
    lbCurrent = document.createElement("span");
    lbCurrent.className = "masonry-lightbox__current";
    const bar = document.createElement("div");
    bar.className = "masonry-lightbox__bar";
    lbFill = document.createElement("div");
    lbFill.className = "masonry-lightbox__fill";
    bar.appendChild(lbFill);
    lbTotal = document.createElement("span");
    lbTotal.className = "masonry-lightbox__total";
    lbTotal.textContent = pad2(items.length);
    progress.appendChild(lbCurrent);
    progress.appendChild(bar);
    progress.appendChild(lbTotal);

    const nextBtn = document.createElement("button");
    nextBtn.type = "button";
    nextBtn.className = "masonry-lightbox__nav masonry-lightbox__nav--next";
    nextBtn.setAttribute("aria-label", "Siguiente imagen");
    nextBtn.innerHTML = '<span class="material-symbols-outlined">chevron_right</span>';
    nextBtn.addEventListener("click", () => {
      openLightbox((lightboxIndex + 1) % items.length);
    });

    controls.appendChild(prevBtn);
    controls.appendChild(progress);
    controls.appendChild(nextBtn);

    info.appendChild(head);
    info.appendChild(lbDesc);
    info.appendChild(lbTags);
    info.appendChild(controls);

    lightboxEl.appendChild(closeBtn);
    lightboxEl.appendChild(lbStage);
    lightboxEl.appendChild(info);

    lightboxEl.addEventListener("click", (e) => {
      if (e.target === lightboxEl || e.target === lbStage) closeLightbox();
    });

    lightboxEl.addEventListener(
      "touchstart",
      (e) => {
        lbTouchStartX = e.changedTouches[0]?.screenX || 0;
      },
      { passive: true }
    );

    lightboxEl.addEventListener(
      "touchend",
      (e) => {
        const endX = e.changedTouches[0]?.screenX || 0;
        const diff = lbTouchStartX - endX;
        if (Math.abs(diff) > 40) {
          openLightbox((lightboxIndex + (diff > 0 ? 1 : -1) + items.length) % items.length);
        }
      },
      { passive: true }
    );

    document.body.appendChild(lightboxEl);
  }

  function openLightbox(index) {
    ensureLightbox();
    lightboxIndex = Math.max(0, Math.min(items.length - 1, index));
    const item = items[lightboxIndex];
    if (!item) return;

    lbImg.src = item.img;
    lbImg.alt = item.title || "";
    lbIcon.textContent = item.icon || "";
    lbIcon.style.display = item.icon ? "inline-block" : "none";
    lbTitle.textContent = item.title || "";
    lbDesc.textContent = item.desc || "";

    if (lbCurrent) lbCurrent.textContent = pad2(lightboxIndex + 1);
    if (lbTotal) lbTotal.textContent = pad2(items.length);
    if (lbFill) lbFill.style.width = `${(((lightboxIndex + 1) / items.length) * 100).toFixed(1)}%`;

    lbTags.innerHTML = "";
    if (Array.isArray(item.tags) && item.tags.length > 0) {
      lbTags.style.display = "flex";
      item.tags.forEach((tag) => {
        const span = document.createElement("span");
        span.textContent = tag;
        lbTags.appendChild(span);
      });
    } else {
      lbTags.style.display = "none";
    }

    document.body.style.overflow = "hidden";
    lightboxEl.classList.add("is-open");
  }

  function closeLightbox() {
    if (!lightboxEl) return;
    lightboxEl.classList.remove("is-open");
    document.body.style.overflow = "";
  }

  function onGlobalKeyDown(e) {
    if (!lightboxEl || !lightboxEl.classList.contains("is-open")) return;
    if (e.key === "Escape") {
      closeLightbox();
    } else if (e.key === "ArrowLeft") {
      openLightbox((lightboxIndex - 1 + items.length) % items.length);
    } else if (e.key === "ArrowRight") {
      openLightbox((lightboxIndex + 1) % items.length);
    }
  }
  document.addEventListener("keydown", onGlobalKeyDown);

  function reveal() {
    if (isRevealed) return;
    isRevealed = true;

    if (stagger > 0 && !prefersReduced) {
      order.forEach((itemIdx, slot) => {
        cards[itemIdx].style.transitionDelay = `${(slot * stagger).toFixed(3)}s`;
      });
      requestAnimationFrame(() => {
        root.classList.add("is-revealed");
        layout();
      });
      staggerTimer = setTimeout(() => {
        cards.forEach((el) => {
          el.style.transitionDelay = "";
        });
      }, Math.round((items.length * stagger + duration + 0.15) * 1000));
    } else {
      root.classList.add("is-revealed");
      layout();
    }
  }

  layout();

  if (!isRevealed && typeof IntersectionObserver !== "undefined") {
    io = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          reveal();
          io.disconnect();
          io = null;
        }
      },
      { threshold: 0.08 }
    );
    io.observe(root);
  } else {
    reveal();
  }

  let ro = null;
  if (typeof ResizeObserver !== "undefined") {
    ro = new ResizeObserver(layout);
    ro.observe(container);
  } else {
    window.addEventListener("resize", layout);
  }

  return {
    layout,
    openLightbox,
    closeLightbox,
    destroy() {
      if (staggerTimer) clearTimeout(staggerTimer);
      if (io) io.disconnect();
      if (ro) ro.disconnect();
      else window.removeEventListener("resize", layout);
      if (opts.draggable) {
        window.removeEventListener("pointermove", onPointerMove);
        window.removeEventListener("pointerup", finishDrag);
        window.removeEventListener("pointercancel", finishDrag);
      }
      document.removeEventListener("keydown", onGlobalKeyDown);
      cleanups.forEach((fn) => fn());
      document.body.style.overflow = "";
      if (lightboxEl && lightboxEl.parentNode) lightboxEl.parentNode.removeChild(lightboxEl);
      container.innerHTML = "";
    }
  };
}
