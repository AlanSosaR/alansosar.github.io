/* ============================================================
   FINANZAS — PRÉSTAMOS (Estado de cuenta) | CAFÉ CORTERO
   ============================================================ */

(() => {
  const sb = window.supabaseClient;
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
      listEl.innerHTML = `
        <div class="loan-empty">
          <span class="material-symbols-outlined">account_balance</span>
          <h3>Aún no hay préstamos registrados</h3>
          <p>Registra cada préstamo a la finca o abono para llevar tu estado de cuenta.</p>
          <a href="/pages/admin/finanzas/registrar.html?tipo=prestamo" class="loan-cta-btn">
            <span class="material-symbols-outlined" style="font-size:18px;">add</span>
            Registrar préstamo
          </a>
        </div>`;
      return;
    }

    listEl.innerHTML = filtrados
      .map((item) => {
        const abono = isAbono(item);
        const cls = abono ? "is-abono" : "is-loan";
        const signo = abono ? "− L " : "+ L ";
        return `
          <article class="loan-item" data-id="${escapeHtml(item.id)}">
            <div class="loan-item-icon ${cls}">${renderIcon(item)}</div>
            <div class="loan-item-body">
              <div class="loan-item-top">
                <div class="loan-item-cat">${escapeHtml(item.categoria || "Préstamo")}</div>
                <div class="loan-item-monto ${cls}">${signo}${fmtNum(item.monto)}</div>
              </div>
              <div class="loan-item-desc">${escapeHtml(item.concepto || "")}</div>
              <div class="loan-item-meta">
                <span>${fmtFecha(item.fecha)} · ${escapeHtml(item.metodo_pago || "Efectivo")}</span>
                <span class="loan-item-actions">
                  <a href="/pages/admin/finanzas/registrar.html?id=${encodeURIComponent(item.id)}" class="loan-icon-btn" aria-label="Editar">
                    <span class="material-symbols-outlined" style="font-size:16px;">edit</span>
                  </a>
                  <button type="button" class="loan-icon-btn danger" data-delete-id="${escapeHtml(item.id)}" aria-label="Eliminar">
                    <span class="material-symbols-outlined" style="font-size:16px;">delete</span>
                  </button>
                </span>
              </div>
            </div>
          </article>`;
      })
      .join("");

    listEl.querySelectorAll("[data-delete-id]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const id = btn.dataset.deleteId;
        if (!id || !confirm("¿Eliminar este registro de préstamo?")) return;
        const { error } = await sb.from("finanzas_movimientos").delete().eq("id", id);
        if (error) {
          showAlert(`No se pudo eliminar: ${error.message}`);
          return;
        }
        movimientos = movimientos.filter((m) => String(m.id) !== String(id));
        renderResumen();
        renderLista();
      });
    });
  }

  async function cargarPrestamos() {
    if (!sb) {
      showAlert("Supabase no está inicializado.");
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
