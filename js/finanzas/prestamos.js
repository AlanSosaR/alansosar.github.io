/* ============================================================
   FINANZAS — PRÉSTAMOS (Estado de cuenta) | CAFÉ CORTERO
   ============================================================ */

(() => {
  const getSb = () => window.supabaseClient || window.supabase || null;
  const listEl = document.getElementById("loan-list");
  const alertEl = document.getElementById("loan-alert");
  const pendienteEl = document.getElementById("loan-pendiente");
  const prestadoEl = document.getElementById("loan-total-prestado");
  const devueltoEl = document.getElementById("loan-total-devuelto");
  const latasEl = document.getElementById("loan-total-latas");
  const pctLabelEl = document.getElementById("loan-pct-label");
  const progressFillEl = document.getElementById("loan-progress-fill");

  const CAT_ABONO = "Abono / Devolución de finca";
  const CAT_CORTA = "Préstamo a finca · Corta de café";

  let movimientos = [];
  let filtro = "todos";

  function fmtNum(n) {
    const num = Number(n) || 0;
    const parts = num.toFixed(2).split(".");
    parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ",");
    return parts.join(".");
  }

  function fmtFecha(fecha) {
    if (!fecha) return "";
    const [y, m, d] = String(fecha).split("-");
    if (!y || !m || !d) return fecha;
    return `${d}/${m}/${y}`;
  }

  function extractLatas(concepto) {
    const m = String(concepto || "").match(/(\d+(?:\.\d+)?)\s*latas?/i);
    return m ? parseFloat(m[1]) || 0 : 0;
  }

  function isAbono(item) {
    return item?.categoria === CAT_ABONO || /abono|devoluci/i.test(item?.categoria || "");
  }

  function showAlert(msg) {
    if (!alertEl) return;
    alertEl.textContent = msg;
    alertEl.style.display = "block";
  }

  function hideAlert() {
    if (!alertEl) return;
    alertEl.style.display = "none";
  }

  function renderIcon(item) {
    if (item.categoria === CAT_CORTA) {
      return `<span aria-hidden="true" style="display:inline-block;width:20px;height:20px;background-color:currentColor;-webkit-mask:url('/imagenes/corta-cafe.png') center/contain no-repeat;mask:url('/imagenes/corta-cafe.png') center/contain no-repeat;"></span>`;
    }
    if (isAbono(item)) {
      return `<span class="material-symbols-outlined">payments</span>`;
    }
    if (/pago por caf/i.test(item.categoria || "")) {
      return `<span class="material-symbols-outlined">local_cafe</span>`;
    }
    if (/mano de obra/i.test(item.categoria || "")) {
      return `<span class="material-symbols-outlined">groups</span>`;
    }
    if (/insumo/i.test(item.categoria || "")) {
      return `<span class="material-symbols-outlined">eco</span>`;
    }
    return `<span class="material-symbols-outlined">account_balance</span>`;
  }

  function renderResumen() {
    let totalPrestado = 0;
    let totalDevuelto = 0;
    let totalLatas = 0;

    movimientos.forEach((m) => {
      const monto = Number(m.monto) || 0;
      if (isAbono(m)) {
        totalDevuelto += monto;
      } else {
        totalPrestado += monto;
      }
      if (m.categoria === CAT_CORTA) {
        totalLatas += extractLatas(m.concepto);
      }
    });

    const pendiente = Math.max(0, totalPrestado - totalDevuelto);
    const pct = totalPrestado > 0 ? Math.min(100, Math.round((totalDevuelto / totalPrestado) * 100)) : 0;

    if (pendienteEl) pendienteEl.innerHTML = `<span class="curr">L</span>${fmtNum(pendiente)}`;
    if (prestadoEl) prestadoEl.textContent = `L ${fmtNum(totalPrestado)}`;
    if (devueltoEl) devueltoEl.textContent = `L ${fmtNum(totalDevuelto)}`;
    if (latasEl) latasEl.textContent = Number.isInteger(totalLatas) ? String(totalLatas) : totalLatas.toFixed(1);
    if (pctLabelEl) pctLabelEl.textContent = `${pct}% recuperado`;
    if (progressFillEl) progressFillEl.style.width = `${pct}%`;
  }

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function renderLista() {
    if (!listEl) return;

    const filtrados = movimientos.filter((m) => {
      if (filtro === "prestamos") return !isAbono(m);
      if (filtro === "abonos") return isAbono(m);
      if (filtro === "corta") return m.categoria === CAT_CORTA;
      return true;
    });

    if (!filtrados.length) {
      const emptyMsgs = {
        abonos: { icon: "payments", title: "Aún no hay abonos registrados", desc: "Cuando la finca devuelva dinero aparecerá aquí." },
        corta: { icon: "local_cafe", title: "Sin registros de corta de café", desc: "Agrega un préstamo en Corta de café para verlo aquí." },
        prestamos: { icon: "account_balance", title: "Aún no hay préstamos registrados", desc: "Registra un préstamo desde el botón Nuevo." },
        todos: { icon: "account_balance", title: "Aún no hay movimientos", desc: "Registra un préstamo o abono desde el botón Nuevo." },
      };
      const em = emptyMsgs[filtro] || emptyMsgs.todos;
      listEl.innerHTML = `
        <div class="loan-empty">
          <span class="material-symbols-outlined">${em.icon}</span>
          <h3>${em.title}</h3>
          <p style="margin-bottom:0;">${em.desc}</p>
        </div>`;
      return;
    }

    const grupos = {};
    filtrados.forEach((item) => {
      const k = item.fecha || "";
      if (!grupos[k]) grupos[k] = [];
      grupos[k].push(item);
    });

    function fmtGrupoFecha(fechaStr) {
      if (!fechaStr) return "Sin fecha";
      const d = new Date(`${fechaStr}T12:00:00`);
      if (Number.isNaN(d.getTime())) return fmtFecha(fechaStr);
      return d.toLocaleDateString("es-HN", { weekday: "long", day: "numeric", month: "long" });
    }

    listEl.innerHTML = Object.keys(grupos)
      .map((fechaKey) => {
        const rows = grupos[fechaKey]
          .map((item) => {
            const abono = isAbono(item);
            const cls = abono ? "is-abono" : "is-loan";
            const signo = abono ? "+ L " : "− L ";
            return `
              <article class="loan-item" data-open-id="${escapeHtml(item.id)}">
                <div class="loan-item-icon ${cls}">${renderIcon(item)}</div>
                <div class="loan-item-body">
                  <div class="loan-item-top">
                    <div class="loan-item-cat">${escapeHtml(item.categoria || "Préstamo")}</div>
                    <div class="loan-item-monto ${cls}">${signo}${fmtNum(item.monto)}</div>
                  </div>
                  <div class="loan-item-desc">${escapeHtml(item.concepto || "")}</div>
                </div>
                <button type="button" class="loan-more-btn" data-open-id="${escapeHtml(item.id)}" aria-label="Opciones">
                  <span class="material-symbols-outlined">more_vert</span>
                </button>
              </article>`;
          })
          .join("");
        return `<div class="loan-date-header">${escapeHtml(fmtGrupoFecha(fechaKey))}</div>${rows}`;
      })
      .join("");

    listEl.querySelectorAll("[data-open-id]").forEach((el) => {
      el.addEventListener("click", (e) => {
        e.stopPropagation();
        const id = el.dataset.openId;
        const item = movimientos.find((m) => String(m.id) === String(id));
        if (item) openLoanSheet(item);
      });
    });
  }

  const sheetEl = document.getElementById("loan-sheet");
  const sheetBackdrop = document.getElementById("loan-sheet-backdrop");
  let activeLoanItem = null;

  function closeLoanSheet() {
    sheetEl?.classList.remove("active");
    sheetBackdrop?.classList.remove("active");
    sheetEl?.setAttribute("aria-hidden", "true");
    document.body.style.overflow = "";
    activeLoanItem = null;
  }

  function openLoanSheet(item) {
    activeLoanItem = item;
    const abono = isAbono(item);
    const cls = abono ? "is-abono" : "is-loan";
    const signo = abono ? "+ L " : "− L ";

    const iconBox = document.getElementById("ls-icon");
    const badgeEl = document.getElementById("ls-badge");
    const titleEl = document.getElementById("ls-title");
    const amountEl = document.getElementById("ls-amount");
    const descEl = document.getElementById("ls-desc");
    const fechaEl = document.getElementById("ls-fecha");
    const metodoEl = document.getElementById("ls-metodo");
    const editEl = document.getElementById("ls-edit");

    if (iconBox) {
      iconBox.className = `loan-sheet-icon ${cls}`;
      iconBox.innerHTML = renderIcon(item);
    }
    if (badgeEl) {
      badgeEl.className = `loan-sheet-badge ${abono ? "is-abono" : ""}`;
      badgeEl.textContent = abono ? "ABONO" : "PRÉSTAMO";
    }
    if (titleEl) titleEl.textContent = item.categoria || "Préstamo";
    if (amountEl) {
      amountEl.className = `loan-sheet-amount ${abono ? "is-abono" : ""}`;
      amountEl.textContent = `${signo}${fmtNum(item.monto)}`;
    }
    if (descEl) {
      descEl.textContent = item.concepto || "—";
      descEl.style.display = item.concepto ? "inline-block" : "none";
    }
    if (fechaEl) {
      const d = new Date(`${item.fecha}T${item.hora || "00:00:00"}`);
      const fechaLong = Number.isNaN(d.getTime())
        ? fmtFecha(item.fecha)
        : d.toLocaleDateString("es-HN", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
      const hora = item.hora ? ` · ${item.hora.slice(0, 5)}` : "";
      fechaEl.textContent = `${fechaLong}${hora}`;
    }
    if (metodoEl) metodoEl.textContent = item.metodo_pago || "Efectivo";
    if (editEl) editEl.href = `/pages/admin/finanzas/registrar.html?id=${encodeURIComponent(item.id)}`;

    sheetBackdrop?.classList.add("active");
    sheetEl?.classList.add("active");
    sheetEl?.setAttribute("aria-hidden", "false");
    document.body.style.overflow = "hidden";
  }

  document.getElementById("ls-close")?.addEventListener("click", closeLoanSheet);
  sheetBackdrop?.addEventListener("click", closeLoanSheet);
  document.getElementById("ls-delete")?.addEventListener("click", async () => {
    const sb = getSb();
    if (!sb || !activeLoanItem) return;
    if (!confirm("¿Eliminar este registro de préstamo?")) return;
    const { error } = await sb.from("finanzas_movimientos").delete().eq("id", activeLoanItem.id);
    if (error) {
      showAlert(`No se pudo eliminar: ${error.message}`);
      closeLoanSheet();
      return;
    }
    const delId = String(activeLoanItem.id);
    movimientos = movimientos.filter((m) => String(m.id) !== delId);
    closeLoanSheet();
    renderResumen();
    renderLista();
  });

  async function cargarPrestamos(reintentos = 6) {
    const sb = getSb();
    if (!sb) {
      if (reintentos > 0) {
        setTimeout(() => cargarPrestamos(reintentos - 1), 250);
        return;
      }
      showAlert("No se pudo conectar con Supabase. Revisa tu conexión y recarga.");
      if (listEl) {
        listEl.innerHTML = `<div class="loan-empty"><span class="material-symbols-outlined">wifi_off</span><h3>Sin conexión</h3><p>No se pudo cargar Supabase. Pulsa recargar e intenta de nuevo.</p></div>`;
      }
      return;
    }
    hideAlert();
    const { data, error } = await sb
      .from("finanzas_movimientos")
      .select("id, tipo, categoria, concepto, monto, fecha, hora, metodo_pago")
      .eq("tipo", "prestamo")
      .order("fecha", { ascending: false })
      .order("hora", { ascending: false });

    if (error) {
      showAlert(`Error al cargar préstamos: ${error.message}`);
      movimientos = [];
    } else {
      movimientos = Array.isArray(data) ? data : [];
    }
    renderResumen();
    renderLista();
  }

  document.getElementById("loan-filters")?.addEventListener("click", (e) => {
    const chip = e.target.closest(".loan-chip");
    if (!chip) return;
    filtro = chip.dataset.filter || "todos";
    document.querySelectorAll(".loan-chip").forEach((c) => c.classList.toggle("active", c === chip));
    renderLista();
  });

  document.addEventListener("DOMContentLoaded", cargarPrestamos);
})();
