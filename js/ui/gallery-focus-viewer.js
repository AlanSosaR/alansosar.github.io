/**
 * GalleryFocusViewer — Café Cortero Edition
 * Visor modal unificado estilo index.html:
 * - PC (>= 1025px): Carrusel AccordionGallery horizontal
 * - Móvil/Tablet (<= 1024px): Visor full-bleed 100vw x 100dvh deslizable
 */

function pad2(num) {
  return String(num).padStart(2, '0');
}

function createEl(tag, className) {
  const el = document.createElement(tag);
  if (className) el.className = className;
  return el;
}

export function createGalleryFocusViewer(rawItems = [], options = {}) {
  const list = Array.isArray(rawItems)
    ? rawItems
        .filter((item) => item && (item.src || item.img))
        .map((item) => ({
          src: item.src || item.img,
          alt: item.alt || item.title || 'Café Cortero',
          title: item.title || item.alt || 'Café Cortero',
          subtitle: item.subtitle || item.desc || '',
          icon: item.icon || '',
          tags: Array.isArray(item.tags) ? item.tags : []
        }))
    : [];

  if (list.length === 0) {
    return { open() {}, close() {}, destroy() {} };
  }

  const onOpen = typeof options.onOpen === 'function' ? options.onOpen : null;
  const onClose = typeof options.onClose === 'function' ? options.onClose : null;

  let root = null;
  let mobileImg = null;
  let mobileIcon = null;
  let mobileTitle = null;
  let mobileSubtitle = null;
  let mobileTags = null;
  let mobileCurrent = null;
  let mobileTotal = null;
  let mobileFill = null;

  let accEl = null;
  let accCurrent = null;
  let accTotal = null;
  let accFill = null;
  let accSlots = [];

  let isOpen = false;
  let activeIndex = 0;
  let touchStartX = 0;
  let globalEventsBound = false;

  function populateTags(targetEl, tags) {
    if (!targetEl) return;
    targetEl.innerHTML = '';
    if (Array.isArray(tags) && tags.length > 0) {
      targetEl.style.display = 'flex';
      tags.forEach((tag) => {
        const span = document.createElement('span');
        span.textContent = tag;
        targetEl.appendChild(span);
      });
    } else {
      targetEl.style.display = 'none';
    }
  }

  function syncFocusDetails(idx) {
    const item = list[idx];
    if (!item) return;

    mobileImg.src = item.src;
    mobileImg.alt = item.alt;
    mobileTitle.textContent = item.title;

    if (item.icon) {
      mobileIcon.textContent = item.icon;
      mobileIcon.style.display = 'inline-block';
    } else {
      mobileIcon.textContent = '';
      mobileIcon.style.display = 'none';
    }

    if (item.subtitle) {
      mobileSubtitle.textContent = item.subtitle;
      mobileSubtitle.style.display = '';
    } else {
      mobileSubtitle.textContent = '';
      mobileSubtitle.style.display = 'none';
    }

    populateTags(mobileTags, item.tags);

    const curStr = pad2(idx + 1);
    const totStr = pad2(list.length);
    const pct = `${(((idx + 1) / list.length) * 100).toFixed(1)}%`;

    mobileCurrent.textContent = curStr;
    mobileTotal.textContent = totStr;
    mobileFill.style.width = pct;
    accCurrent.textContent = curStr;
    accTotal.textContent = totStr;
    accFill.style.width = pct;
  }

  function activateAccordionSlot(slotPos) {
    const slot = accSlots[slotPos];
    if (!slot) return;
    accSlots.forEach((s, i) => {
      const expanded = i === slotPos;
      s.el.classList.toggle('is-expanded', expanded);
      if (!expanded) {
        s.el.style.transform = '';
        s.img.style.transform = '';
      }
    });
    activeIndex = slot.realIdx;
    syncFocusDetails(activeIndex);
  }

  function buildAccordionWindow(centerIdx) {
    accEl.innerHTML = '';
    accSlots = [];

    const staticMode = list.length <= 5;
    const windowSize = staticMode ? list.length : 5;
    const centerPos = Math.floor(windowSize / 2);
    const startIdx = staticMode ? 0 : centerIdx - centerPos;

    for (let pos = 0; pos < windowSize; pos += 1) {
      const realIdx = staticMode
        ? pos
        : ((startIdx + pos) % list.length + list.length) % list.length;
      const item = list[realIdx];
      const expanded = staticMode ? realIdx === centerIdx : pos === centerPos;

      const panel = createEl('div', `gfv__acc-item${expanded ? ' is-expanded' : ''}`);
      panel.setAttribute('role', 'listitem');

      const img = createEl('img', 'gfv__acc-img');
      img.src = item.src;
      img.alt = item.alt;

      const overlay = createEl('div', 'gfv__acc-overlay');

      const miniLabel = createEl('span', 'gfv__acc-mini-label');
      miniLabel.textContent = item.title;

      const caption = createEl('div', 'gfv__acc-caption');

      const head = createEl('div', 'gfv__acc-head');
      if (item.icon) {
        const iconEl = createEl('span', 'material-symbols-outlined gfv__acc-icon');
        iconEl.setAttribute('aria-hidden', 'true');
        iconEl.textContent = item.icon;
        head.appendChild(iconEl);
      }

      const titleEl = createEl('h3', 'gfv__acc-title');
      titleEl.textContent = item.title;
      head.appendChild(titleEl);
      caption.appendChild(head);

      const subEl = createEl('p', 'gfv__acc-subtitle');
      if (item.subtitle) {
        subEl.textContent = item.subtitle;
      } else {
        subEl.style.display = 'none';
      }
      caption.appendChild(subEl);

      if (item.tags.length > 0) {
        const tagsEl = createEl('div', 'gfv__tags');
        populateTags(tagsEl, item.tags);
        caption.appendChild(tagsEl);
      }

      panel.appendChild(img);
      panel.appendChild(overlay);
      panel.appendChild(miniLabel);
      panel.appendChild(caption);

      panel.addEventListener('mouseenter', () => {
        activateAccordionSlot(pos);
      });

      panel.addEventListener('click', (e) => {
        e.stopPropagation();
        activateAccordionSlot(pos);
      });

      panel.addEventListener('pointermove', (e) => {
        if (e.pointerType === 'touch' || !panel.classList.contains('is-expanded')) return;
        const rect = panel.getBoundingClientRect();
        if (!rect.width || !rect.height) return;
        const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        const ny = ((e.clientY - rect.top) / rect.height) * 2 - 1;
        panel.style.transform = `rotateX(${(-ny * 5).toFixed(2)}deg) rotateY(${(nx * 5).toFixed(2)}deg)`;
        img.style.transform = `translate3d(${(-nx * 12).toFixed(1)}px, ${(-ny * 12).toFixed(1)}px, 0) scale(1.04)`;
      });

      panel.addEventListener('pointerleave', () => {
        panel.style.transform = '';
        img.style.transform = '';
      });

      accEl.appendChild(panel);
      accSlots.push({ el: panel, img, realIdx });
    }
  }

  function stepFocus(delta) {
    const nextIdx = (activeIndex + delta + list.length) % list.length;
    if (list.length <= 5 && accSlots.length === list.length) {
      activateAccordionSlot(nextIdx);
    } else {
      activeIndex = nextIdx;
      syncFocusDetails(activeIndex);
      buildAccordionWindow(activeIndex);
    }
  }

  function handleKeyDown(e) {
    if (!isOpen) return;
    if (e.key === 'Escape') {
      close();
    } else if (e.key === 'ArrowLeft') {
      stepFocus(-1);
    } else if (e.key === 'ArrowRight') {
      stepFocus(1);
    }
  }

  function createProgressBlock(isAccordion) {
    const controls = createEl('div', isAccordion ? 'gfv__acc-controls' : 'gfv__controls');

    const prevBtn = createEl('button', 'gfv__nav gfv__nav--prev');
    prevBtn.type = 'button';
    prevBtn.setAttribute('aria-label', 'Imagen anterior');
    prevBtn.innerHTML = '<span class="material-symbols-outlined">chevron_left</span>';
    prevBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      stepFocus(-1);
    });

    const progress = createEl('div', 'gfv__progress');
    const curEl = createEl('span', 'gfv__current');
    const barEl = createEl('div', 'gfv__bar');
    const fillEl = createEl('div', 'gfv__fill');
    barEl.appendChild(fillEl);
    const totEl = createEl('span', 'gfv__total');
    totEl.textContent = pad2(list.length);

    progress.appendChild(curEl);
    progress.appendChild(barEl);
    progress.appendChild(totEl);

    const nextBtn = createEl('button', 'gfv__nav gfv__nav--next');
    nextBtn.type = 'button';
    nextBtn.setAttribute('aria-label', 'Siguiente imagen');
    nextBtn.innerHTML = '<span class="material-symbols-outlined">chevron_right</span>';
    nextBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      stepFocus(1);
    });

    controls.appendChild(prevBtn);
    controls.appendChild(progress);
    controls.appendChild(nextBtn);

    return { controls, curEl, totEl, fillEl };
  }

  function ensureDOM() {
    if (root) return;

    root = createEl('div', 'gfv');
    root.setAttribute('role', 'dialog');
    root.setAttribute('aria-modal', 'true');
    root.setAttribute('aria-hidden', 'true');
    root.setAttribute('aria-label', 'Galería ampliada');

    const closeBtn = createEl('button', 'gfv__close');
    closeBtn.type = 'button';
    closeBtn.setAttribute('aria-label', 'Cerrar galería');
    closeBtn.innerHTML = '<span class="material-symbols-outlined">close</span>';
    closeBtn.addEventListener('click', close);

    // Mobile full-bleed layers
    mobileImg = createEl('img', 'gfv__mobile-img');
    const mobileScrim = createEl('div', 'gfv__mobile-scrim');
    mobileScrim.setAttribute('aria-hidden', 'true');

    const mobileContent = createEl('div', 'gfv__mobile-content');
    const mobileHead = createEl('div', 'gfv__mobile-head');
    mobileIcon = createEl('span', 'material-symbols-outlined gfv__mobile-icon');
    mobileIcon.setAttribute('aria-hidden', 'true');
    mobileTitle = createEl('h3', 'gfv__mobile-title');
    mobileHead.appendChild(mobileIcon);
    mobileHead.appendChild(mobileTitle);

    mobileSubtitle = createEl('p', 'gfv__mobile-subtitle');
    mobileTags = createEl('div', 'gfv__tags');

    const mobileCtrl = createProgressBlock(false);
    mobileCurrent = mobileCtrl.curEl;
    mobileTotal = mobileCtrl.totEl;
    mobileFill = mobileCtrl.fillEl;

    mobileContent.appendChild(mobileHead);
    mobileContent.appendChild(mobileSubtitle);
    mobileContent.appendChild(mobileTags);
    mobileContent.appendChild(mobileCtrl.controls);

    // PC Accordion layers
    const accWrap = createEl('div', 'gfv__accordion-wrap');
    accEl = createEl('div', 'gfv__accordion');
    accEl.setAttribute('role', 'list');

    const accCtrl = createProgressBlock(true);
    accCurrent = accCtrl.curEl;
    accTotal = accCtrl.totEl;
    accFill = accCtrl.fillEl;

    accWrap.appendChild(accEl);
    accWrap.appendChild(accCtrl.controls);

    root.appendChild(closeBtn);
    root.appendChild(mobileImg);
    root.appendChild(mobileScrim);
    root.appendChild(mobileContent);
    root.appendChild(accWrap);

    root.addEventListener('click', (e) => {
      if (e.target === root || e.target === accWrap) {
        close();
      }
    });

    root.addEventListener(
      'touchstart',
      (e) => {
        touchStartX = e.changedTouches[0]?.screenX || 0;
      },
      { passive: true }
    );

    root.addEventListener(
      'touchend',
      (e) => {
        const endX = e.changedTouches[0]?.screenX || 0;
        const diff = touchStartX - endX;
        if (Math.abs(diff) > 40) {
          stepFocus(diff > 0 ? 1 : -1);
        }
      },
      { passive: true }
    );

    document.body.appendChild(root);

    if (!globalEventsBound) {
      document.addEventListener('keydown', handleKeyDown);
      globalEventsBound = true;
    }
  }

  function open(index = 0) {
    ensureDOM();
    activeIndex = ((index % list.length) + list.length) % list.length;
    isOpen = true;
    syncFocusDetails(activeIndex);
    buildAccordionWindow(activeIndex);
    root.classList.add('is-open');
    root.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';
    if (onOpen) onOpen(activeIndex);
  }

  function close() {
    if (!root || !isOpen) return;
    isOpen = false;
    root.classList.remove('is-open');
    root.setAttribute('aria-hidden', 'true');
    document.body.style.overflow = '';
    if (onClose) onClose();
  }

  function destroy() {
    close();
    if (globalEventsBound) {
      document.removeEventListener('keydown', handleKeyDown);
      globalEventsBound = false;
    }
    if (root && root.parentNode) {
      root.parentNode.removeChild(root);
    }
    root = null;
  }

  return { open, close, destroy };
}
