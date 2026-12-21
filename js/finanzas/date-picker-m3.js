/* ============================================================
   M3 DATE PICKER — CAFÉ CORTERO
   Selector Material 3 con control separado de Mes y Año
   ============================================================ */

(function () {
  const MONTHS_SHORT = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];
  const MONTHS_FULL = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"];
  const WEEKDAYS = ["D", "L", "M", "M", "J", "V", "S"];

  function formatCompact(dateObj) {
    const d = String(dateObj.getDate()).padStart(2, "0");
    const m = String(dateObj.getMonth() + 1).padStart(2, "0");
    const y = dateObj.getFullYear();
    return `${d}/${m}/${y}`;
  }

  function formatIso(dateObj) {
    const d = String(dateObj.getDate()).padStart(2, "0");
    const m = String(dateObj.getMonth() + 1).padStart(2, "0");
    const y = dateObj.getFullYear();
    return `${y}-${m}-${d}`;
  }

  window.initM3DatePicker = function ({ inputDisplay, inputHidden, onSelect }) {
    document.querySelectorAll(".m3-dp-overlay, .m3-dp-dialog").forEach((el) => el.remove());

    const fecha = inputHidden?.value ? new Date(inputHidden.value + "T12:00:00") : new Date();
    const safeFecha = Number.isNaN(fecha.getTime()) ? new Date() : fecha;

    let viewYear = safeFecha.getFullYear();
    let viewMonth = safeFecha.getMonth();
    let selectedDate = new Date(safeFecha);
    let viewMode = "days"; // "days" | "months" | "years"
    let yearPageStart = viewYear - (viewYear % 12);
    let closing = false;

    const overlay = document.createElement("div");
    const dialog = document.createElement("div");

    function commitDate(dateObj) {
      const iso = formatIso(dateObj);
      if (inputHidden) inputHidden.value = iso;
      if (inputDisplay) inputDisplay.value = formatCompact(dateObj);
      if (typeof onSelect === "function") onSelect(iso);
    }

    function updateToolbarLabels() {
      const monthLabel = dialog.querySelector("#m3-dp-month-label");
      const yearLabel = dialog.querySelector("#m3-dp-year-label");
      const monthBtn = dialog.querySelector("#m3-dp-month-trigger");
      const yearBtn = dialog.querySelector("#m3-dp-year-trigger");
      if (monthLabel) monthLabel.textContent = MONTHS_SHORT[viewMonth];
      if (yearLabel) yearLabel.textContent = String(viewYear);
      if (monthBtn) monthBtn.classList.toggle("active", viewMode === "months");
      if (yearBtn) yearBtn.classList.toggle("active", viewMode === "years");
    }

    function renderDays() {
      const container = dialog.querySelector("#m3-dp-content");
      if (!container) return;

      const firstDay = new Date(viewYear, viewMonth, 1).getDay();
      const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
      const today = new Date();
      const todayStr = `${today.getFullYear()}-${today.getMonth()}-${today.getDate()}`;
      const selStr = `${selectedDate.getFullYear()}-${selectedDate.getMonth()}-${selectedDate.getDate()}`;

      let dayCells = "";
      for (let i = 0; i < firstDay; i++) {
        dayCells += `<span class="m3-dp-empty"></span>`;
      }
      for (let d = 1; d <= daysInMonth; d++) {
        const dateStr = `${viewYear}-${viewMonth}-${d}`;
        const isToday = dateStr === todayStr;
        const isSel = dateStr === selStr;
        dayCells += `<button type="button" class="m3-dp-day${isToday ? " today" : ""}${isSel ? " selected" : ""}" data-day="${d}">${d}</button>`;
      }

      container.innerHTML = `
        <div class="m3-dp-weekdays">${WEEKDAYS.map((w) => `<span>${w}</span>`).join("")}</div>
        <div class="m3-dp-grid">${dayCells}</div>
      `;

      container.querySelectorAll(".m3-dp-day").forEach((btn) => {
        btn.addEventListener("click", () => {
          container.querySelectorAll(".m3-dp-day").forEach((c) => c.classList.remove("selected"));
          btn.classList.add("selected");
          selectedDate = new Date(viewYear, viewMonth, parseInt(btn.dataset.day, 10), 12, 0, 0);
        });
      });
    }

    function renderMonths() {
      const container = dialog.querySelector("#m3-dp-content");
      if (!container) return;

      container.innerHTML = `
        <div class="m3-dp-picker-grid">
          ${MONTHS_SHORT.map((m, idx) => `
            <button type="button" class="m3-dp-picker-item${idx === viewMonth ? " selected" : ""}" data-month="${idx}" title="${MONTHS_FULL[idx]}">${m}</button>
          `).join("")}
        </div>
      `;

      container.querySelectorAll(".m3-dp-picker-item").forEach((btn) => {
        btn.addEventListener("click", () => {
          viewMonth = parseInt(btn.dataset.month, 10);
          viewMode = "days";
          renderView();
        });
      });
    }

    function renderYears() {
      const container = dialog.querySelector("#m3-dp-content");
      if (!container) return;

      const items = [];
      for (let i = 0; i < 12; i++) {
        const y = yearPageStart + i;
        items.push(`<button type="button" class="m3-dp-picker-item${y === viewYear ? " selected" : ""}" data-year="${y}">${y}</button>`);
      }

      container.innerHTML = `<div class="m3-dp-picker-grid">${items.join("")}</div>`;

      container.querySelectorAll(".m3-dp-picker-item").forEach((btn) => {
        btn.addEventListener("click", () => {
          viewYear = parseInt(btn.dataset.year, 10);
          viewMode = "days";
          renderView();
        });
      });
    }

    function renderView() {
      updateToolbarLabels();
      if (viewMode === "months") renderMonths();
      else if (viewMode === "years") renderYears();
      else renderDays();
    }

    function onKeyDown(e) {
      if (e.key === "Escape") close();
    }

    function close() {
      if (closing) return;
      closing = true;
      document.removeEventListener("keydown", onKeyDown);
      overlay.classList.remove("open");
      dialog.classList.remove("open");
      setTimeout(() => {
        overlay.remove();
        dialog.remove();
      }, 220);
    }

    function build() {
      const isMobileDp = window.matchMedia("(max-width: 768px)").matches;
      overlay.className = isMobileDp ? "m3-dp-overlay is-sheet" : "m3-dp-overlay";
      dialog.className = isMobileDp ? "m3-dp-dialog is-sheet" : "m3-dp-dialog";
      dialog.setAttribute("role", "dialog");
      dialog.setAttribute("aria-modal", "true");
      dialog.setAttribute("aria-label", "Seleccionar fecha");

      dialog.innerHTML = `
        ${isMobileDp ? `<div class="m3-dp-drag-handle" aria-hidden="true"></div>` : ""}
        <div class="m3-dp-toolbar">
          <div class="m3-dp-nav-group">
            <button type="button" class="m3-dp-nav-btn" id="m3-dp-prev-month" aria-label="Mes anterior">
              <span class="material-symbols-outlined">chevron_left</span>
            </button>
            <button type="button" class="m3-dp-select-btn" id="m3-dp-month-trigger" aria-label="Elegir mes">
              <span id="m3-dp-month-label">${MONTHS_SHORT[viewMonth]}</span>
              <span class="material-symbols-outlined m3-dp-drop-icon">arrow_drop_down</span>
            </button>
            <button type="button" class="m3-dp-nav-btn" id="m3-dp-next-month" aria-label="Mes siguiente">
              <span class="material-symbols-outlined">chevron_right</span>
            </button>
          </div>
          <div class="m3-dp-nav-group">
            <button type="button" class="m3-dp-nav-btn" id="m3-dp-prev-year" aria-label="Año anterior">
              <span class="material-symbols-outlined">chevron_left</span>
            </button>
            <button type="button" class="m3-dp-select-btn" id="m3-dp-year-trigger" aria-label="Elegir año">
              <span id="m3-dp-year-label">${viewYear}</span>
              <span class="material-symbols-outlined m3-dp-drop-icon">arrow_drop_down</span>
            </button>
            <button type="button" class="m3-dp-nav-btn" id="m3-dp-next-year" aria-label="Año siguiente">
              <span class="material-symbols-outlined">chevron_right</span>
            </button>
          </div>
        </div>
        <div class="m3-dp-body" id="m3-dp-content"></div>
        <div class="m3-dp-actions">
          <button type="button" class="m3-dp-btn m3-dp-btn-cancel" id="m3-dp-cancel">Cancelar</button>
          <button type="button" class="m3-dp-btn m3-dp-btn-ok" id="m3-dp-ok">OK</button>
        </div>
      `;

      document.body.appendChild(overlay);
      document.body.appendChild(dialog);

      // En PC: anclar como popover debajo de Fecha; en móvil: Bottom Sheet
      if (!isMobileDp) {
        const anchor = inputDisplay?.closest(".fin-fecha-wrapper") || inputDisplay;
        if (anchor) {
          const rect = anchor.getBoundingClientRect();
          const dlgW = Math.min(344, window.innerWidth - 24);
          const dlgH = dialog.offsetHeight || 360;
          let left = rect.right - dlgW;
          if (left < 12) left = 12;
          if (left + dlgW > window.innerWidth - 12) left = window.innerWidth - dlgW - 12;
          let top = rect.bottom + 8;
          if (top + dlgH > window.innerHeight - 12 && rect.top - dlgH - 8 > 12) {
            top = rect.top - dlgH - 8;
          }
          dialog.style.left = `${Math.round(left)}px`;
          dialog.style.top = `${Math.round(Math.max(12, top))}px`;
          dialog.style.width = `${dlgW}px`;
        }
      }

      requestAnimationFrame(() => {
        overlay.classList.add("open");
        dialog.classList.add("open");
      });

      renderView();

      dialog.querySelector("#m3-dp-prev-month")?.addEventListener("click", () => {
        viewMode = "days";
        viewMonth--;
        if (viewMonth < 0) {
          viewMonth = 11;
          viewYear--;
        }
        renderView();
      });

      dialog.querySelector("#m3-dp-next-month")?.addEventListener("click", () => {
        viewMode = "days";
        viewMonth++;
        if (viewMonth > 11) {
          viewMonth = 0;
          viewYear++;
        }
        renderView();
      });

      dialog.querySelector("#m3-dp-prev-year")?.addEventListener("click", () => {
        if (viewMode === "years") {
          yearPageStart -= 12;
        } else {
          viewYear--;
        }
        renderView();
      });

      dialog.querySelector("#m3-dp-next-year")?.addEventListener("click", () => {
        if (viewMode === "years") {
          yearPageStart += 12;
        } else {
          viewYear++;
        }
        renderView();
      });

      dialog.querySelector("#m3-dp-month-trigger")?.addEventListener("click", () => {
        viewMode = viewMode === "months" ? "days" : "months";
        renderView();
      });

      dialog.querySelector("#m3-dp-year-trigger")?.addEventListener("click", () => {
        if (viewMode === "years") {
          viewMode = "days";
        } else {
          yearPageStart = viewYear - (viewYear % 12);
          viewMode = "years";
        }
        renderView();
      });

      dialog.querySelector("#m3-dp-ok")?.addEventListener("click", () => {
        commitDate(selectedDate);
        close();
      });

      dialog.querySelector("#m3-dp-cancel")?.addEventListener("click", close);
      overlay.addEventListener("click", close);
      document.addEventListener("keydown", onKeyDown);
    }

    build();
  };
})();
