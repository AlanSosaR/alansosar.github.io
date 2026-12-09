/* =========================================
   SHINY TEXT (recorrido en serpiente) — Café Cortero Edition
   Un destello suave recorre letra por letra: título -> subtítulo
   ========================================= */

export function createShinyText(container, options = {}) {
  if (!container) return null;

  const opts = {
    text: "La esencia de Honduras\nen cada sorbo",
    eyebrow: "Café Cortero",
    subtitle: "Café de altura cultivado a 1100 msnm, fresco y directo de la finca.",
    color: "#F5F7F6",
    subtitleColor: "#FFFFFF",
    shineColor: "#4CAF50",
    sweep: 5,
    rest: 1.8,
    glow: 0.12,
    ...options
  };

  const lines = String(opts.text || "").split("\n").map((l) => l.trim()).filter(Boolean);
  const total = String(opts.eyebrow || "").replace(/\s/g, "").length + lines.join("").replace(/\s/g, "").length + String(opts.subtitle || "").replace(/\s/g, "").length;
  const cycle = Math.max(1, opts.sweep + opts.rest);
  const pulse = 0.14; // fracción del ciclo que dura el destello en cada letra

  const wrapper = document.createElement("div");
  wrapper.className = "drift-shiny-hero";
  wrapper.setAttribute("aria-label", (opts.eyebrow ? opts.eyebrow + ". " : "") + lines.join(" ") + (opts.subtitle ? " — " + opts.subtitle : ""));
  wrapper.style.setProperty("--st-color", opts.color);
  wrapper.style.setProperty("--st-sub-color", opts.subtitleColor);
  wrapper.style.setProperty("--st-shine", opts.shineColor);
  wrapper.style.setProperty("--st-cycle", `${cycle}s`);
  wrapper.style.setProperty("--st-pulse-end", `${(pulse * 100).toFixed(1)}%`);
  wrapper.style.setProperty("--st-pulse-peak", `${(pulse * 50).toFixed(1)}%`);
  wrapper.style.setProperty("--st-glow", `${Math.round(opts.glow * 60)}px`);

  let index = 0;
  const stepDelay = total > 1 ? opts.sweep / (total - 1) : 0;

  function fill(el, textStr) {
    const words = textStr.split(/(\s+)/);
    words.forEach((w) => {
      if (/^\s+$/.test(w)) {
        el.appendChild(document.createTextNode(" "));
        return;
      }
      if (!w) return;
      const wordEl = document.createElement("span");
      wordEl.className = "st-word";
      for (const ch of w) {
        const c = document.createElement("span");
        c.className = "st-char";
        c.textContent = ch;
        c.style.animationDelay = `${(index * stepDelay).toFixed(3)}s`;
        index += 1;
        wordEl.appendChild(c);
      }
      el.appendChild(wordEl);
    });
  }

  if (opts.eyebrow) {
    const eb = document.createElement("h1");
    eb.className = "drift-shiny-hero__eyebrow";
    fill(eb, opts.eyebrow);
    wrapper.appendChild(eb);
  }

  const heading = document.createElement("h2");
  heading.className = "drift-shiny-hero__title";
  lines.forEach((l, i) => {
    if (i > 0) heading.appendChild(document.createElement("br"));
    fill(heading, l);
  });
  wrapper.appendChild(heading);

  if (opts.subtitle) {
    const sub = document.createElement("p");
    sub.className = "drift-shiny-hero__subtitle";
    fill(sub, opts.subtitle);
    wrapper.appendChild(sub);
  }

  container.appendChild(wrapper);

  return {
    el: wrapper,
    destroy() {
      if (wrapper.parentNode) wrapper.parentNode.removeChild(wrapper);
    }
  };
}
