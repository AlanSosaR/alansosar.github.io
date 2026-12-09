/* =========================================
   ACCORDION GALLERY — Café Cortero Edition
   Galería acordeón interactiva (Vanilla JS)
   ========================================= */

const DEFAULTS = {
  items: [],
  defaultIndex: 2,
  expandRatio: 0.52,
  trigger: "hover",
  accentColor: "#ffffff",
  overlayColor: "#060010",
  textColor: "#ffffff",
  grayscale: true,
  showLabels: true,
  duration: 0.6,
  ease: "power3.out",
  parallax: 0.5,
  tilt: 8,
  stagger: 0.06,
  height: 460,
  gap: 10,
  radius: 16,
  orientation: "horizontal"
};

const EASE_MAP = {
  "power3.out": "cubic-bezier(0.22, 1, 0.36, 1)",
  "power2.out": "cubic-bezier(0.16, 1, 0.3, 1)",
  "power4.out": "cubic-bezier(0.16, 1, 0.3, 1)",
  linear: "linear"
};

function hexToRgb(color) {
  if (typeof color !== "string") return "6, 0, 16";
  const raw = color.trim().replace(/^#/, "");
  if (/^[0-9a-f]{3}$/i.test(raw)) {
    const r = parseInt(raw[0] + raw[0], 16);
    const g = parseInt(raw[1] + raw[1], 16);
    const b = parseInt(raw[2] + raw[2], 16);
    return `${r}, ${g}, ${b}`;
  }
  if (/^[0-9a-f]{6}$/i.test(raw)) {
    const r = parseInt(raw.slice(0, 2), 16);
    const g = parseInt(raw.slice(2, 4), 16);
    const b = parseInt(raw.slice(4, 6), 16);
    return `${r}, ${g}, ${b}`;
  }
  return "6, 0, 16";
}

function clampIndex(index, length) {
  if (length <= 0) return -1;
  return Math.min(length - 1, Math.max(0, Math.round(Number(index) || 0)));
}

/**
 * Monta una galería tipo acordeón expandible dentro de un contenedor HTML.
 * @param {HTMLElement} container
 * @param {Partial<typeof DEFAULTS>} options
 */
export function createAccordionGallery(container, options = {}) {
  if (!container) return null;

  const opts = { ...DEFAULTS, ...options };
  const items = Array.isArray(opts.items)
    ? opts.items.filter((item) => item && item.image)
    : [];

  if (items.length === 0) return null;

  const prefersReduced =
    typeof window !== "undefined" &&
    window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

  const expandRatio = Math.min(0.85, Math.max(0.25, Number(opts.expandRatio) || 0.52));
  const expandedGrow =
    items.length > 1
      ? (expandRatio * (items.length - 1)) / Math.max(0.05, 1 - expandRatio)
      : 1;

  const duration = Math.max(0.1, Number(opts.duration) || 0.6);
  const stagger = Math.max(0, Number(opts.stagger) || 0);
  const parallaxFactor = Math.max(0, Number(opts.parallax) || 0);
  const tiltDeg = Math.max(0, Number(opts.tilt) || 0);
  const cssEase = EASE_MAP[opts.ease] || opts.ease || EASE_MAP["power3.out"];

  container.innerHTML = "";

  const root = document.createElement("div");
  root.className = "accordion-gallery";
  if (opts.orientation === "vertical") root.classList.add("accordion-gallery--vertical");
  if (opts.grayscale) root.classList.add("has-grayscale");
  if (opts.showLabels) root.classList.add("has-labels");

  root.style.setProperty("--acc-expanded-grow", expandedGrow.toFixed(3));
  root.style.setProperty("--acc-duration", `${duration}s`);
  root.style.setProperty("--acc-ease", cssEase);
  root.style.setProperty("--acc-height", `${Number(opts.height) || 460}px`);
  root.style.setProperty("--acc-gap", `${Math.max(0, Number(opts.gap) ?? 10)}px`);
  root.style.setProperty("--acc-radius", `${Math.max(0, Number(opts.radius) ?? 16)}px`);
  root.style.setProperty("--acc-accent", opts.accentColor || "#ffffff");
  root.style.setProperty("--acc-overlay-rgb", hexToRgb(opts.overlayColor));
  root.style.setProperty("--acc-text", opts.textColor || "#ffffff");

  const panels = [];
  const dots = [];
  const cleanups = [];
  const mobileMq =
    typeof window !== "undefined" ? window.matchMedia("(max-width: 768px)") : null;
  let activeIndex = clampIndex(opts.defaultIndex, items.length);
  let mobileActiveIndex = 0;
  let staggerTimer = null;
  let scrollRafId = null;
  let io = null;

  const shell = document.createElement("div");
  shell.className = "accordion-gallery-shell";

  const dotsWrap = document.createElement("div");
  dotsWrap.className = "accordion-gallery__dots";

  function resetPanelMotion(panelObj) {
    panelObj.el.style.transform = "";
    panelObj.img.style.transform = "";
  }

  function setMobileActive(nextIndex) {
    const resolved = clampIndex(nextIndex, items.length);
    if (resolved < 0) return;
    mobileActiveIndex = resolved;
    panels.forEach((p, i) => {
      p.el.classList.toggle("is-mobile-active", i === resolved);
    });
    dots.forEach((d, i) => {
      const active = i === resolved;
      d.classList.toggle("is-active", active);
      if (active) d.setAttribute("aria-current", "true");
      else d.removeAttribute("aria-current");
    });
  }

  function scrollToMobileSlide(nextIndex) {
    const resolved = clampIndex(nextIndex, items.length);
    const target = panels[resolved]?.el;
    if (!target) return;
    setMobileActive(resolved);
    const left = Math.max(
      0,
      root.scrollLeft + target.getBoundingClientRect().left - root.getBoundingClientRect().left - 2
    );
    root.scrollTo({
      left,
      behavior: prefersReduced ? "auto" : "smooth"
    });
  }

  function setActive(nextIndex) {
    const resolved = clampIndex(nextIndex, items.length);
    if (resolved < 0 || resolved === activeIndex) return;

    const prev = panels[activeIndex];
    if (prev) {
      prev.el.classList.remove("is-expanded");
      prev.el.setAttribute("aria-expanded", "false");
      resetPanelMotion(prev);
    }

    activeIndex = resolved;
    const current = panels[activeIndex];
    if (current) {
      current.el.classList.add("is-expanded");
      current.el.setAttribute("aria-expanded", "true");
    }
  }

  items.forEach((item, index) => {
    const el = document.createElement("div");
    el.className = "accordion-gallery__item";
    if (index === activeIndex) el.classList.add("is-expanded");
    if (index === mobileActiveIndex) el.classList.add("is-mobile-active");
    el.setAttribute("role", "button");
    el.setAttribute("tabindex", "0");
    el.setAttribute("aria-expanded", index === activeIndex ? "true" : "false");
    el.setAttribute("aria-label", item.label || `Panel ${index + 1}`);
    el.dataset.index = String(index);

    const img = document.createElement("img");
    img.className = "accordion-gallery__img";
    img.src = item.image;
    img.alt = item.label || `Etapa ${index + 1}`;
    img.draggable = false;
    img.decoding = "async";

    const overlay = document.createElement("div");
    overlay.className = "accordion-gallery__overlay";

    el.appendChild(img);
    el.appendChild(overlay);

    if (item.badge) {
      const badge = document.createElement("span");
      badge.className = "accordion-gallery__badge";
      badge.textContent = item.badge;
      el.appendChild(badge);
    }

    if (opts.showLabels && item.label) {
      const mini = document.createElement("span");
      mini.className = "accordion-gallery__mini-label";
      mini.textContent = item.label;
      el.appendChild(mini);
    }

    const caption = document.createElement("div");
    caption.className = "accordion-gallery__caption";

    if (item.icon) {
      const icon = document.createElement("span");
      icon.className = "material-symbols-outlined accordion-gallery__icon";
      icon.setAttribute("aria-hidden", "true");
      icon.textContent = item.icon;
      caption.appendChild(icon);
    }

    if (item.label) {
      const title = document.createElement("h3");
      title.className = "accordion-gallery__title";
      title.textContent = item.label;
      caption.appendChild(title);
    }

    if (item.desc) {
      const desc = document.createElement("p");
      desc.className = "accordion-gallery__desc";
      desc.textContent = item.desc;
      caption.appendChild(desc);
    }

    const accentBar = document.createElement("div");
    accentBar.className = "accordion-gallery__accent-bar";

    el.appendChild(caption);
    el.appendChild(accentBar);
    root.appendChild(el);

    const dot = document.createElement("button");
    dot.type = "button";
    dot.className = "accordion-gallery__dot";
    dot.setAttribute("aria-label", `Ir a ${item.label || `etapa ${index + 1}`}`);
    if (index === mobileActiveIndex) {
      dot.classList.add("is-active");
      dot.setAttribute("aria-current", "true");
    }
    const onDotClick = () => scrollToMobileSlide(index);
    dot.addEventListener("click", onDotClick);
    dotsWrap.appendChild(dot);
    dots.push(dot);

    const panelObj = { el, img, item };
    panels.push(panelObj);

    const onPointerEnter = (e) => {
      if (mobileMq?.matches) return;
      if (opts.trigger === "hover" && e.pointerType !== "touch") {
        setActive(index);
      }
    };

    const onClick = () => {
      if (mobileMq?.matches) {
        if (index !== mobileActiveIndex) {
          scrollToMobileSlide(index);
          return;
        }
        if (item.link && item.link !== "#") {
          window.location.href = item.link;
        }
        return;
      }

      if (activeIndex !== index) {
        setActive(index);
        return;
      }
      if (item.link && item.link !== "#") {
        window.location.href = item.link;
      }
    };

    const onKeyDown = (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        onClick();
        return;
      }
      if (e.key === "ArrowRight" || e.key === "ArrowDown") {
        e.preventDefault();
        const next = (index + 1) % items.length;
        if (mobileMq?.matches) scrollToMobileSlide(next);
        else setActive(next);
        panels[next]?.el.focus();
        return;
      }
      if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
        e.preventDefault();
        const prev = (index - 1 + items.length) % items.length;
        if (mobileMq?.matches) scrollToMobileSlide(prev);
        else setActive(prev);
        panels[prev]?.el.focus();
      }
    };

    const onPointerMove = (e) => {
      if (mobileMq?.matches || prefersReduced || e.pointerType === "touch") return;
      if (activeIndex !== index || (tiltDeg === 0 && parallaxFactor === 0)) return;

      const rect = el.getBoundingClientRect();
      if (!rect.width || !rect.height) return;

      const nx = (e.clientX - rect.left) / rect.width - 0.5;
      const ny = (e.clientY - rect.top) / rect.height - 0.5;

      if (tiltDeg > 0) {
        const rotY = nx * tiltDeg;
        const rotX = -ny * tiltDeg;
        el.style.transform = `rotateX(${rotX.toFixed(2)}deg) rotateY(${rotY.toFixed(2)}deg)`;
      }

      if (parallaxFactor > 0) {
        const shiftX = -nx * 18 * parallaxFactor;
        const shiftY = -ny * 14 * parallaxFactor;
        img.style.transform = `translate3d(${shiftX.toFixed(2)}px, ${shiftY.toFixed(2)}px, 0) scale(1.03)`;
      }
    };

    const onPointerLeave = () => {
      resetPanelMotion(panelObj);
    };

    el.addEventListener("pointerenter", onPointerEnter);
    el.addEventListener("click", onClick);
    el.addEventListener("keydown", onKeyDown);
    el.addEventListener("pointermove", onPointerMove);
    el.addEventListener("pointerleave", onPointerLeave);

    cleanups.push(() => {
      el.removeEventListener("pointerenter", onPointerEnter);
      el.removeEventListener("click", onClick);
      el.removeEventListener("keydown", onKeyDown);
      el.removeEventListener("pointermove", onPointerMove);
      el.removeEventListener("pointerleave", onPointerLeave);
      dot.removeEventListener("click", onDotClick);
    });
  });

  function syncMobileFromScroll() {
    scrollRafId = null;
    if (!mobileMq?.matches) return;
    const rootRect = root.getBoundingClientRect();
    let bestIdx = mobileActiveIndex;
    let bestDist = Infinity;
    panels.forEach((p, i) => {
      const dist = Math.abs(p.el.getBoundingClientRect().left - rootRect.left);
      if (dist < bestDist) {
        bestDist = dist;
        bestIdx = i;
      }
    });
    setMobileActive(bestIdx);
  }

  const onRootScroll = () => {
    if (!mobileMq?.matches || scrollRafId !== null) return;
    scrollRafId = requestAnimationFrame(syncMobileFromScroll);
  };
  root.addEventListener("scroll", onRootScroll, { passive: true });
  cleanups.push(() => {
    root.removeEventListener("scroll", onRootScroll);
  });

  shell.appendChild(root);
  shell.appendChild(dotsWrap);
  container.appendChild(shell);

  function triggerEntrance() {
    if (root.classList.contains("is-entered")) return;

    if (stagger > 0 && !prefersReduced) {
      panels.forEach((p, i) => {
        p.el.style.transitionDelay = `${(i * stagger).toFixed(3)}s`;
      });
      requestAnimationFrame(() => {
        root.classList.add("is-entered");
      });
      staggerTimer = setTimeout(() => {
        panels.forEach((p) => {
          p.el.style.transitionDelay = "";
        });
      }, Math.round((items.length * stagger + duration + 0.15) * 1000));
    } else {
      root.classList.add("is-entered");
    }
  }

  if (typeof IntersectionObserver !== "undefined" && !prefersReduced) {
    io = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          triggerEntrance();
          io.disconnect();
          io = null;
        }
      },
      { threshold: 0.12 }
    );
    io.observe(root);
  } else {
    triggerEntrance();
  }

  return {
    setActive,
    getActive() {
      return activeIndex;
    },
    destroy() {
      if (staggerTimer) clearTimeout(staggerTimer);
      if (scrollRafId !== null) cancelAnimationFrame(scrollRafId);
      if (io) io.disconnect();
      cleanups.forEach((fn) => fn());
      container.innerHTML = "";
    }
  };
}
