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

  function formatLatasFraccion(val) {
    const n = Number(val) || 0;
    const neg = n < 0 ? "-" : "";
    const abs = Math.abs(n);
    const whole = Math.floor(abs + 1e-6);
    const frac = abs - whole;
    if (frac < 1e-4) return `${neg}${whole}`;
    const fracs = [
      [0.25, "¼"],
      [0.5, "½"],
      [0.75, "¾"],
      [0.125, "⅛"],
      [0.375, "⅜"],
      [0.625, "⅝"],
      [0.875, "⅞"],
    ];
    for (const [dec, txt] of fracs) {
      if (Math.abs(frac - dec) < 0.01) {
        return whole > 0 ? `${neg}${whole} ${txt}` : `${neg}${txt}`;
      }
    }
    return `${neg}${Number(abs.toFixed(2))}`;
  }

  function normalizeUnicodeFracs(str) {
    return String(str || "")
      .replace(/¼/g, " 1/4")
      .replace(/½/g, " 1/2")
      .replace(/¾/g, " 3/4")
      .replace(/⅛/g, " 1/8")
      .replace(/⅜/g, " 3/8")
      .replace(/⅝/g, " 5/8")
      .replace(/⅞/g, " 7/8");
  }

  function parseFincaManagerMeta(notas) {
    const raw = String(notas || "");
    let meta = null;
    let cleanNotas = raw;
    const marker = "[fm_json:";
    const startIdx = raw.indexOf(marker);
    if (startIdx !== -1) {
      const jsonStart = startIdx + marker.length;
      let depth = 0, inStr = false, esc = false, endIdx = -1;
      for (let i = jsonStart; i < raw.length; i++) {
        const ch = raw[i];
        if (inStr) {
          if (esc) esc = false;
          else if (ch === "\\") esc = true;
          else if (ch === '"') inStr = false;
        } else {
          if (ch === '"') inStr = true;
          else if (ch === "{") depth++;
          else if (ch === "}") {
            depth--;
            if (depth === 0) { endIdx = i; break; }
          }
        }
      }
      if (endIdx !== -1) {
        try { meta = JSON.parse(raw.slice(jsonStart, endIdx + 1)); } catch (_) {}
        const closeBracket = raw[endIdx + 1] === "]" ? endIdx + 2 : endIdx + 1;
        cleanNotas = raw.slice(0, startIdx) + raw.slice(closeBracket);
      }
    }
    cleanNotas = cleanNotas.replace(/\[fm_ref:[^\]]+\]/g, "").trim();
    return { meta, cleanNotas };
  }

  function fmtMontoCorto(n) {
    const num = Number(n) || 0;
    const isInt = Math.abs(num - Math.round(num)) < 0.005;
    return isInt
      ? Math.round(num).toLocaleString("en-US")
      : num.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  function fmtFechaCorta(fechaStr) {
    if (!fechaStr) return "";
    const d = new Date(`${fechaStr}T12:00:00`);
    if (Number.isNaN(d.getTime())) return fmtFecha(fechaStr);
    return d.toLocaleDateString("es-HN", { day: "numeric", month: "short" }).replace(".", "");
  }

  function formatLatasEnTexto(text) {
    return String(text || "").replace(/(\d+(?:[.,]\d+)?)(\s*latas?)/gi, (_, numStr, unit) => {
      const n = parseFloat(numStr.replace(",", "."));
      if (!Number.isFinite(n)) return `${numStr}${unit}`;
      return `${formatLatasFraccion(n)}${unit}`;
    });
  }

  function extractLatas(concepto) {
    const s = normalizeUnicodeFracs(concepto).replace(/,/g, ".");
    // Mixto: "29 latas y 1/2", "29 y 1/2 latas"
    let m = s.match(/(\d+(?:\.\d+)?)\s*(?:latas?\s*)?(?:y|\+)\s*(\d+)\s*\/\s*(\d+)/i);
    if (m) {
      const den = parseFloat(m[3]);
      if (den > 0) return (parseFloat(m[1]) || 0) + (parseFloat(m[2]) || 0) / den;
    }
    // Mixto con espacio: "29 1/2 latas"
    m = s.match(/(\d+(?:\.\d+)?)\s+(\d+)\s*\/\s*(\d+)\s*latas?/i);
    if (m) {
      const den = parseFloat(m[3]);
      if (den > 0) return (parseFloat(m[1]) || 0) + (parseFloat(m[2]) || 0) / den;
    }
    // Fracción simple: "1/2 lata"
    m = s.match(/(\d+)\s*\/\s*(\d+)\s*latas?/i);
    if (m) {
      const den = parseFloat(m[2]);
      if (den > 0) return (parseFloat(m[1]) || 0) / den;
    }
    // Decimal o entero: "28.25 latas", "4 latas"
    m = s.match(/(\d+(?:\.\d+)?)\s*latas?/i);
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
    if (latasEl) latasEl.textContent = formatLatasFraccion(totalLatas);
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
            const { meta } = parseFincaManagerMeta(item.notas);
            if (meta && Array.isArray(meta.items) && meta.items.length > 0) {
              const semanaTxt = String(meta.semana || "Cosecha")
                .replace(/^Sem\.\s*/i, "Semana ")
                .replace(/–/g, " – ");
              const totalLatasNum = meta.total_latas != null ? meta.total_latas : extractLatas(item.concepto);
              const totalMonto = meta.total_monto != null ? meta.total_monto : item.monto;
              const loteTxt = meta.lote ? ` · Lote ${meta.lote}` : "";
              const subItemsHtml = meta.items
                .map((it) => {
                  const lNum = Number(it.latas) || 0;
                  const unit = Math.abs(lNum - 1) < 1e-4 ? "lata" : "latas";
                  return `
                    <div class="fm-sub-item">
                      <div class="fm-sub-left">
                        <div class="fm-sub-name">${escapeHtml(it.nombre || "Colaborador")}</div>
                        <div class="fm-sub-desc" style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                          <span style="display:inline-flex;align-items:center;background:#E8F3EB;color:#2E7D32;font-weight:700;font-size:11.5px;padding:1px 8px;border-radius:999px;white-space:nowrap;">${escapeHtml(formatLatasFraccion(lNum))} ${unit}</span>
                          <span>de café${escapeHtml(loteTxt)}</span>
                        </div>
                      </div>
                      <div class="fm-sub-amount">– L ${fmtMontoCorto(it.monto)}</div>
                    </div>`;
                })
                .join("");

              return `
                <article class="fm-card" data-fm-id="${escapeHtml(item.id)}">
                  <div class="fm-card-header" data-fm-toggle>
                    <div class="loan-item-icon is-loan" style="width:40px;height:40px;">${renderIcon(item)}</div>
                    <div class="fm-card-left">
                      <div class="fm-card-title-row">
                        <span class="fm-card-title">${escapeHtml(semanaTxt)}</span>
                        <span class="fm-pill-cosecha">Cosecha</span>
                      </div>
                      <div class="fm-card-sub">${meta.items.length} movimientos · ${escapeHtml(formatLatasFraccion(totalLatasNum))} latas · Registrado ${escapeHtml(fmtFechaCorta(item.fecha))}</div>
                    </div>
                    <div class="fm-card-right">
                      <span class="fm-card-total">– L ${fmtMontoCorto(totalMonto)}</span>
                      <span class="material-symbols-outlined fm-chevron">expand_more</span>
                      <button type="button" class="loan-more-btn" data-open-id="${escapeHtml(item.id)}" aria-label="Opciones" style="width:28px;height:28px;">
                        <span class="material-symbols-outlined" style="font-size:18px;">more_vert</span>
                      </button>
                    </div>
                  </div>
                  <div class="fm-card-body">${subItemsHtml}</div>
                </article>`;
            }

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
                  <div class="loan-item-desc">${escapeHtml(formatLatasEnTexto(item.concepto || ""))}</div>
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

    listEl.querySelectorAll("[data-fm-toggle]").forEach((hdr) => {
      hdr.addEventListener("click", (e) => {
        if (e.target.closest("[data-open-id]")) return;
        hdr.closest(".fm-card")?.classList.toggle("open");
      });
    });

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
      descEl.textContent = formatLatasEnTexto(item.concepto || "—");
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

  function showToast(msg, type = "success") {
    let el = document.getElementById("loan-snackbar");
    if (!el) {
      el = document.createElement("div");
      el.id = "loan-snackbar";
      el.style.cssText =
        "position:fixed;left:50%;bottom:88px;transform:translateX(-50%);z-index:9999;max-width:calc(100vw - 32px);padding:12px 18px;border-radius:14px;font-family:'Poppins',sans-serif;font-size:13px;font-weight:600;color:#FFFFFF;box-shadow:0 8px 24px rgba(0,0,0,0.22);display:flex;align-items:center;gap:12px;transition:opacity 0.2s ease;";
      document.body.appendChild(el);
    }
    el.innerHTML = "";
    el.textContent = msg;
    el.style.background = type === "error" ? "#C62828" : "#377b4c";
    el.style.opacity = "1";
    el.style.display = "flex";
    clearTimeout(el._timer);
    el._timer = setTimeout(() => {
      el.style.opacity = "0";
      setTimeout(() => { el.style.display = "none"; }, 220);
    }, 3200);
  }

  function showConfirmSnackbar(message, onConfirm) {
    document.getElementById("loan-confirm-snackbar")?.remove();
    const bar = document.createElement("div");
    bar.id = "loan-confirm-snackbar";
    bar.style.cssText =
      "position:fixed;left:50%;bottom:20px;transform:translateX(-50%);z-index:9999;width:min(calc(100vw - 24px),440px);background:#FFFFFF;border:1px solid #E5ECE7;border-radius:18px;padding:12px 14px;box-shadow:0 12px 32px rgba(0,0,0,0.22);display:flex;align-items:center;justify-content:space-between;gap:10px;font-family:'Poppins',sans-serif;";
    bar.innerHTML = `
      <span style="font-size:13px;font-weight:600;color:#512615;line-height:1.3;">${escapeHtml(message)}</span>
      <div style="display:flex;align-items:center;gap:6px;flex-shrink:0;">
        <button type="button" data-action="cancel" style="height:36px;padding:0 12px;border-radius:999px;border:1px solid #E5ECE7;background:#F5F7F6;color:#2B2B2B;font-family:'Poppins',sans-serif;font-size:12.5px;font-weight:600;cursor:pointer;">Cancelar</button>
        <button type="button" data-action="ok" style="height:36px;padding:0 14px;border-radius:999px;border:none;background:#C62828;color:#FFFFFF;font-family:'Poppins',sans-serif;font-size:12.5px;font-weight:600;cursor:pointer;">Eliminar</button>
      </div>`;
    document.body.appendChild(bar);
    bar.querySelector('[data-action="cancel"]')?.addEventListener("click", () => bar.remove());
    bar.querySelector('[data-action="ok"]')?.addEventListener("click", async () => {
      const okBtn = bar.querySelector('[data-action="ok"]');
      if (okBtn) okBtn.disabled = true;
      await onConfirm();
      bar.remove();
    });
  }

  document.getElementById("ls-close")?.addEventListener("click", () => {
    document.getElementById("loan-confirm-snackbar")?.remove();
    closeLoanSheet();
  });
  sheetBackdrop?.addEventListener("click", () => {
    document.getElementById("loan-confirm-snackbar")?.remove();
    closeLoanSheet();
  });
  document.getElementById("ls-delete")?.addEventListener("click", () => {
    const sb = getSb();
    if (!sb || !activeLoanItem) return;
    const itemToDelete = activeLoanItem;
    showConfirmSnackbar("¿Eliminar este registro?", async () => {
      const { error } = await sb.from("finanzas_movimientos").delete().eq("id", itemToDelete.id);
      if (error) {
        showToast(`No se pudo eliminar: ${error.message}`, "error");
        return;
      }
      const delId = String(itemToDelete.id);
      movimientos = movimientos.filter((m) => String(m.id) !== delId);
      closeLoanSheet();
      renderResumen();
      renderLista();
      showToast("✓ Registro eliminado");
    });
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
      .select("id, tipo, categoria, concepto, notas, monto, fecha, hora, metodo_pago")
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
