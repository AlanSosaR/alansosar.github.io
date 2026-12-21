export function createDriftWall(mountEl, options = {}) {
  if (!mountEl) return null;

  const {
    items = [],
    speed = 36,
    direction = 'up',
    variance = 0.35,
    tilt = 14,
    turn = -10,
    roll = -4,
    parallax = 6
  } = options;

  const list = Array.isArray(items) ? items.filter(it => it && it.src) : [];
  if (!list.length) return null;

  const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

  const wall = document.createElement('div');
  wall.className = 'drift-wall';
  wall.setAttribute('role', 'region');
  wall.setAttribute('aria-roledescription', 'gallery');
  wall.setAttribute('aria-label', 'Galería Café Cortero');

  const stage = document.createElement('div');
  stage.className = 'drift-wall__stage';
  wall.appendChild(stage);
  mountEl.appendChild(wall);

  // Visor enfocado full-bleed adjunto al body
  const focusOverlay = document.createElement('div');
  focusOverlay.className = 'drift-wall__focus';
  focusOverlay.setAttribute('role', 'dialog');
  focusOverlay.setAttribute('aria-modal', 'true');
  focusOverlay.setAttribute('aria-hidden', 'true');

  const focusImg = document.createElement('img');
  focusImg.className = 'drift-wall__focus-img';
  focusImg.alt = '';

  const focusScrim = document.createElement('div');
  focusScrim.className = 'drift-wall__focus-scrim';
  focusScrim.setAttribute('aria-hidden', 'true');

  const focusCloseBtn = document.createElement('button');
  focusCloseBtn.type = 'button';
  focusCloseBtn.className = 'drift-wall__focus-close';
  focusCloseBtn.setAttribute('aria-label', 'Cerrar');
  focusCloseBtn.innerHTML = '<span class="material-symbols-outlined">close</span>';

  const focusContent = document.createElement('div');
  focusContent.className = 'drift-wall__focus-content';

  const focusTitle = document.createElement('h2');
  focusTitle.className = 'drift-wall__focus-title';

  const focusSubtitle = document.createElement('p');
  focusSubtitle.className = 'drift-wall__focus-subtitle';

  const focusControls = document.createElement('div');
  focusControls.className = 'drift-wall__focus-controls';

  const focusPrevBtn = document.createElement('button');
  focusPrevBtn.type = 'button';
  focusPrevBtn.className = 'drift-wall__focus-nav prev';
  focusPrevBtn.setAttribute('aria-label', 'Imagen anterior');
  focusPrevBtn.innerHTML = '<span class="material-symbols-outlined">chevron_left</span>';

  const focusProgress = document.createElement('div');
  focusProgress.className = 'drift-wall__focus-progress';

  const focusCurrent = document.createElement('span');
  focusCurrent.className = 'drift-wall__focus-current';
  focusCurrent.textContent = '01';

  const focusBar = document.createElement('div');
  focusBar.className = 'drift-wall__focus-bar';
  const focusFill = document.createElement('div');
  focusFill.className = 'drift-wall__focus-fill';
  focusBar.appendChild(focusFill);

  const focusTotal = document.createElement('span');
  focusTotal.className = 'drift-wall__focus-total';
  focusTotal.textContent = String(list.length).padStart(2, '0');

  focusProgress.appendChild(focusCurrent);
  focusProgress.appendChild(focusBar);
  focusProgress.appendChild(focusTotal);

  const focusNextBtn = document.createElement('button');
  focusNextBtn.type = 'button';
  focusNextBtn.className = 'drift-wall__focus-nav next';
  focusNextBtn.setAttribute('aria-label', 'Siguiente imagen');
  focusNextBtn.innerHTML = '<span class="material-symbols-outlined">chevron_right</span>';

  focusControls.appendChild(focusPrevBtn);
  focusControls.appendChild(focusProgress);
  focusControls.appendChild(focusNextBtn);

  focusContent.appendChild(focusTitle);
  focusContent.appendChild(focusSubtitle);
  focusContent.appendChild(focusControls);

  // Acordeón horizontal exclusivo PC (>= 1025px)
  const accWrap = document.createElement('div');
  accWrap.className = 'drift-wall__accordion-wrap';

  const accEl = document.createElement('div');
  accEl.className = 'drift-wall__accordion';
  accEl.setAttribute('role', 'list');

  const accControls = document.createElement('div');
  accControls.className = 'drift-wall__acc-controls';

  const accPrevBtn = document.createElement('button');
  accPrevBtn.type = 'button';
  accPrevBtn.className = 'drift-wall__focus-nav prev';
  accPrevBtn.setAttribute('aria-label', 'Imagen anterior');
  accPrevBtn.innerHTML = '<span class="material-symbols-outlined">chevron_left</span>';

  const accProgress = document.createElement('div');
  accProgress.className = 'drift-wall__focus-progress';

  const accCurrent = document.createElement('span');
  accCurrent.className = 'drift-wall__focus-current';
  accCurrent.textContent = '01';

  const accBar = document.createElement('div');
  accBar.className = 'drift-wall__focus-bar';
  const accFill = document.createElement('div');
  accFill.className = 'drift-wall__focus-fill';
  accBar.appendChild(accFill);

  const accTotal = document.createElement('span');
  accTotal.className = 'drift-wall__focus-total';
  accTotal.textContent = String(list.length).padStart(2, '0');

  accProgress.appendChild(accCurrent);
  accProgress.appendChild(accBar);
  accProgress.appendChild(accTotal);

  const accNextBtn = document.createElement('button');
  accNextBtn.type = 'button';
  accNextBtn.className = 'drift-wall__focus-nav next';
  accNextBtn.setAttribute('aria-label', 'Siguiente imagen');
  accNextBtn.innerHTML = '<span class="material-symbols-outlined">chevron_right</span>';

  accControls.appendChild(accPrevBtn);
  accControls.appendChild(accProgress);
  accControls.appendChild(accNextBtn);

  accWrap.appendChild(accEl);
  accWrap.appendChild(accControls);

  focusOverlay.appendChild(focusImg);
  focusOverlay.appendChild(focusScrim);
  focusOverlay.appendChild(focusCloseBtn);
  focusOverlay.appendChild(focusContent);
  focusOverlay.appendChild(accWrap);
  document.body.appendChild(focusOverlay);

  let cols = [];
  let colCount = 0;
  let focusIndex = -1;
  let isFocusOpen = false;
  let visible = true;
  let alive = true;
  let raf = 0;
  let lastNow = performance.now();

  let aimPx = 0;
  let aimPy = 0;
  let curPx = 0;
  let curPy = 0;

  const getColCount = () => {
    const w = mountEl.clientWidth || window.innerWidth || 1200;
    if (w >= 1025) return 5;
    if (w >= 768) return 4;
    return 3;
  };

  let accSlots = [];

  const syncFocusDetails = idx => {
    const item = list[idx];
    if (!item) return;
    focusImg.src = item.src;
    focusImg.alt = item.alt || item.title || 'Café Cortero';
    focusTitle.textContent = item.title || item.alt || 'Café Cortero';
    if (item.subtitle) {
      focusSubtitle.textContent = item.subtitle;
      focusSubtitle.style.display = '';
    } else {
      focusSubtitle.textContent = '';
      focusSubtitle.style.display = 'none';
    }
    const curStr = String(idx + 1).padStart(2, '0');
    const totStr = String(list.length).padStart(2, '0');
    const pct = `${((idx + 1) / list.length) * 100}%`;
    focusCurrent.textContent = curStr;
    focusTotal.textContent = totStr;
    focusFill.style.width = pct;
    accCurrent.textContent = curStr;
    accTotal.textContent = totStr;
    accFill.style.width = pct;
  };

  const activateAccordionSlot = slotPos => {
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
    focusIndex = slot.realIdx;
    syncFocusDetails(focusIndex);
  };

  const buildAccordionWindow = centerIdx => {
    accEl.innerHTML = '';
    accSlots = [];
    const windowSize = Math.min(5, list.length);
    const centerPos = Math.floor(windowSize / 2);
    const startIdx = centerIdx - centerPos;

    for (let pos = 0; pos < windowSize; pos++) {
      const realIdx = ((startIdx + pos) % list.length + list.length) % list.length;
      const item = list[realIdx];

      const panel = document.createElement('div');
      panel.className = 'drift-wall__acc-item' + (pos === centerPos ? ' is-expanded' : '');
      panel.setAttribute('role', 'listitem');
      panel.style.setProperty('--acc-stagger', `${pos * 60}ms`);

      const img = document.createElement('img');
      img.className = 'drift-wall__acc-img';
      img.src = item.src;
      img.alt = item.alt || item.title || 'Café Cortero';

      const overlay = document.createElement('div');
      overlay.className = 'drift-wall__acc-overlay';

      const miniLabel = document.createElement('span');
      miniLabel.className = 'drift-wall__acc-mini-label';
      miniLabel.textContent = item.title || item.alt || 'Café Cortero';

      const caption = document.createElement('div');
      caption.className = 'drift-wall__acc-caption';

      const titleEl = document.createElement('h3');
      titleEl.className = 'drift-wall__acc-title';
      titleEl.textContent = item.title || item.alt || 'Café Cortero';

      const subEl = document.createElement('p');
      subEl.className = 'drift-wall__acc-subtitle';
      if (item.subtitle) {
        subEl.textContent = item.subtitle;
      } else {
        subEl.style.display = 'none';
      }

      caption.appendChild(titleEl);
      caption.appendChild(subEl);

      panel.appendChild(img);
      panel.appendChild(overlay);
      panel.appendChild(miniLabel);
      panel.appendChild(caption);

      panel.addEventListener('mouseenter', () => {
        activateAccordionSlot(pos);
      });

      panel.addEventListener('click', e => {
        e.stopPropagation();
        activateAccordionSlot(pos);
      });

      panel.addEventListener('pointermove', e => {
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
  };

  const renderFocusContent = idx => {
    syncFocusDetails(idx);
    buildAccordionWindow(idx);
  };

  const openFocus = idx => {
    focusIndex = ((idx % list.length) + list.length) % list.length;
    isFocusOpen = true;
    renderFocusContent(focusIndex);
    focusOverlay.classList.add('open');
    focusOverlay.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';
  };

  const closeFocus = () => {
    if (!isFocusOpen) return false;
    isFocusOpen = false;
    focusOverlay.classList.remove('open');
    focusOverlay.setAttribute('aria-hidden', 'true');
    document.body.style.overflow = '';
    lastNow = performance.now();
    return true;
  };

  const createTileEl = (item, itemIdx) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'drift-wall__tile';
    btn.setAttribute('aria-label', item.title || item.alt || `Ver imagen ${itemIdx + 1}`);

    const img = document.createElement('img');
    img.src = item.src;
    img.alt = item.alt || item.title || '';
    img.loading = 'eager';
    img.decoding = 'async';
    btn.appendChild(img);

    btn.addEventListener('click', e => {
      if (typeof e.clientY === 'number' && typeof e.clientX === 'number') {
        const rect = mountEl.getBoundingClientRect();
        if (
          rect.width > 0 &&
          rect.height > 0 &&
          (e.clientY > rect.bottom || e.clientY < rect.top || e.clientX < rect.left || e.clientX > rect.right)
        ) {
          return;
        }
      }
      openFocus(itemIdx);
    });

    return btn;
  };

  const buildColumns = nextCount => {
    colCount = nextCount;
    stage.innerHTML = '';
    cols = [];

    const buckets = Array.from({ length: colCount }, () => []);
    const minTilesPerCol = Math.max(4, Math.ceil(list.length / colCount));
    const totalNeeded = Math.max(list.length, minTilesPerCol * colCount);

    for (let i = 0; i < totalNeeded; i++) {
      const itemIdx = i % list.length;
      buckets[i % colCount].push({ item: list[itemIdx], itemIdx });
    }

    const baseDir = direction === 'down' ? 1 : -1;

    for (let c = 0; c < colCount; c++) {
      const colEl = document.createElement('div');
      colEl.className = 'drift-wall__col';

      const trackEl = document.createElement('div');
      trackEl.className = 'drift-wall__track';

      const bucket = buckets[c];
      // Duplicar elementos para scroll infinito continuo sin cortes
      const doubled = bucket.concat(bucket);
      doubled.forEach(({ item, itemIdx }) => {
        trackEl.appendChild(createTileEl(item, itemIdx));
      });

      colEl.appendChild(trackEl);
      stage.appendChild(colEl);

      // Variación determinística de velocidad y desfase por columna
      const spread = colCount > 1 ? (c / (colCount - 1)) * 2 - 1 : 0;
      const factor = 1 + spread * variance * 0.5;
      const colSpeed = Math.max(12, speed * factor);

      const colState = {
        el: colEl,
        track: trackEl,
        speed: colSpeed,
        dir: baseDir,
        offset: (c * 110) % 400,
        hovered: false,
        speedMul: 1
      };

      colEl.addEventListener('mouseenter', () => {
        colState.hovered = true;
      });
      colEl.addEventListener('mouseleave', () => {
        colState.hovered = false;
      });

      cols.push(colState);
    }
  };

  const applyStageTransform = () => {
    const rx = tilt - curPy * parallax;
    const ry = turn + curPx * parallax;
    const rz = roll;
    stage.style.transform = `perspective(1100px) rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg) rotateZ(${rz.toFixed(2)}deg)`;
  };

  const tick = now => {
    raf = 0;
    if (!alive) return;

    const dt = Math.min(0.05, Math.max(0.001, (now - lastNow) / 1000));
    lastNow = now;

    // Suavizado parallax
    const easeParallax = 1 - Math.exp(-dt * 7);
    curPx += (aimPx - curPx) * easeParallax;
    curPy += (aimPy - curPy) * easeParallax;
    applyStageTransform();

    const isDrawerOpen = document.getElementById("user-drawer")?.classList.contains("open");
    if (!reducedMotion && !isFocusOpen && !isDrawerOpen) {
      for (const col of cols) {
        const halfHeight = col.track.scrollHeight / 2;
        if (halfHeight <= 0) continue;

        const targetMul = col.hovered ? 0 : 1;
        col.speedMul += (targetMul - col.speedMul) * (1 - Math.exp(-dt * 8));

        col.offset += col.speed * col.speedMul * dt;
        col.offset = ((col.offset % halfHeight) + halfHeight) % halfHeight;

        const y = col.dir < 0 ? -col.offset : -(halfHeight - col.offset);
        col.track.style.transform = `translate3d(0, ${y.toFixed(2)}px, 0)`;
      }
    }

    if (visible && alive) {
      raf = requestAnimationFrame(tick);
    }
  };

  const startLoop = () => {
    if (raf || !visible || !alive) return;
    lastNow = performance.now();
    raf = requestAnimationFrame(tick);
  };

  const syncWallPointer = (clientX, clientY) => {
    const rect = mountEl.getBoundingClientRect();
    const inside =
      rect.width > 0 &&
      rect.height > 0 &&
      clientX >= rect.left &&
      clientX <= rect.right &&
      clientY >= rect.top &&
      clientY <= rect.bottom;

    if (inside) {
      if (wall.style.pointerEvents) wall.style.pointerEvents = '';
      return true;
    }

    if (wall.style.pointerEvents !== 'none') {
      wall.style.pointerEvents = 'none';
    }
    aimPx = 0;
    aimPy = 0;
    for (let i = 0; i < cols.length; i++) {
      cols[i].hovered = false;
    }
    return false;
  };

  const onWindowPointerMove = e => {
    if (e.pointerType !== 'touch') {
      syncWallPointer(e.clientX, e.clientY);
    }
  };

  const onWindowPointerDown = e => {
    syncWallPointer(e.clientX, e.clientY);
  };

  const onPointerMove = e => {
    if (e.pointerType === 'touch') return;
    const rect = wall.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    aimPx = Math.max(-1, Math.min(1, ((e.clientX - rect.left) / rect.width) * 2 - 1));
    aimPy = Math.max(-1, Math.min(1, ((e.clientY - rect.top) / rect.height) * 2 - 1));
  };

  const onPointerLeave = () => {
    aimPx = 0;
    aimPy = 0;
  };

  let focusSwiped = false;
  let focusTouchStartX = 0;
  let focusTouchStartY = 0;

  const stepFocus = delta => {
    focusIndex = (focusIndex + delta + list.length) % list.length;
    renderFocusContent(focusIndex);
  };

  const onFocusPrev = e => {
    e.stopPropagation();
    stepFocus(-1);
  };

  const onFocusNext = e => {
    e.stopPropagation();
    stepFocus(1);
  };

  const onFocusCloseClick = e => {
    e.stopPropagation();
    closeFocus();
  };

  const onFocusTouchStart = e => {
    if (!e.changedTouches.length) return;
    focusTouchStartX = e.changedTouches[0].clientX;
    focusTouchStartY = e.changedTouches[0].clientY;
    focusSwiped = false;
  };

  const onFocusTouchEnd = e => {
    if (!isFocusOpen || !e.changedTouches.length) return;
    const dx = e.changedTouches[0].clientX - focusTouchStartX;
    const dy = e.changedTouches[0].clientY - focusTouchStartY;
    if (Math.abs(dx) >= 45 && Math.abs(dx) > Math.abs(dy)) {
      focusSwiped = true;
      stepFocus(dx < 0 ? 1 : -1);
      setTimeout(() => {
        focusSwiped = false;
      }, 250);
    }
  };

  const onFocusClick = e => {
    if (focusSwiped) return;
    if (e.target.closest('.drift-wall__focus-controls, .drift-wall__accordion, .drift-wall__acc-controls')) return;
    closeFocus();
  };

  const onKeyDown = e => {
    if (!isFocusOpen) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      closeFocus();
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      stepFocus(1);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      stepFocus(-1);
    }
  };

  const onResize = () => {
    const next = getColCount();
    if (next !== colCount) {
      buildColumns(next);
    }
  };

  const onVisibilityChange = () => {
    if (!document.hidden && visible) startLoop();
  };

  wall.addEventListener('pointermove', onPointerMove);
  wall.addEventListener('pointerleave', onPointerLeave);
  window.addEventListener('pointermove', onWindowPointerMove, { passive: true });
  window.addEventListener('pointerdown', onWindowPointerDown, { capture: true, passive: true });
  focusOverlay.addEventListener('click', onFocusClick);
  focusOverlay.addEventListener('touchstart', onFocusTouchStart, { passive: true });
  focusOverlay.addEventListener('touchend', onFocusTouchEnd, { passive: true });
  focusPrevBtn.addEventListener('click', onFocusPrev);
  focusNextBtn.addEventListener('click', onFocusNext);
  accPrevBtn.addEventListener('click', onFocusPrev);
  accNextBtn.addEventListener('click', onFocusNext);
  focusCloseBtn.addEventListener('click', onFocusCloseClick);
  document.addEventListener('keydown', onKeyDown);
  document.addEventListener('visibilitychange', onVisibilityChange);

  const resizeObserver = new ResizeObserver(onResize);
  resizeObserver.observe(mountEl);

  const intersectionObserver = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (visible) startLoop();
  });
  intersectionObserver.observe(mountEl);

  buildColumns(getColCount());
  applyStageTransform();
  startLoop();

  return {
    destroy: () => {
      alive = false;
      visible = false;
      document.body.style.overflow = '';
      cancelAnimationFrame(raf);
      resizeObserver.disconnect();
      intersectionObserver.disconnect();
      wall.removeEventListener('pointermove', onPointerMove);
      wall.removeEventListener('pointerleave', onPointerLeave);
      window.removeEventListener('pointermove', onWindowPointerMove);
      window.removeEventListener('pointerdown', onWindowPointerDown, { capture: true });
      focusOverlay.removeEventListener('click', onFocusClick);
      focusOverlay.removeEventListener('touchstart', onFocusTouchStart);
      focusOverlay.removeEventListener('touchend', onFocusTouchEnd);
      focusPrevBtn.removeEventListener('click', onFocusPrev);
      focusNextBtn.removeEventListener('click', onFocusNext);
      accPrevBtn.removeEventListener('click', onFocusPrev);
      accNextBtn.removeEventListener('click', onFocusNext);
      focusCloseBtn.removeEventListener('click', onFocusCloseClick);
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      if (wall.parentNode) wall.parentNode.removeChild(wall);
      if (focusOverlay.parentNode) focusOverlay.parentNode.removeChild(focusOverlay);
    }
  };
}
