/* ============================================================
   FINANZAS — DASHBOARD | CAFÉ CORTERO
   MATERIAL 3 EXPRESSIVE & DONA 360 (HERO ANALYTICS)
   ============================================================ */

console.log("📊 finanzas/dashboard.js — INIT (Material 3 Expressive & Dona 360)");

(() => {
  const sb = window.supabaseClient;
  if (!sb) throw new Error("❌ Supabase no inicializado");

  /* --- STATE --- */
  let periodo = localStorage.getItem("fin_periodo") || "semana";
  let periodoOffset = 0;
  let filtro = "ambos";
  let activeRubro = "all";
  let movimientos = [];
  let allMovimientos = [];
  let inversionProyecto = 0;
  let inversionDetalle = [];
  let porCobrarItems = [];
  let busqueda = "";
  let pagina = 1;
  let verTodoMovs = false;
  const REGS_POR_PAGINA = 5;

  // Cached calculated totals for synchronization
  let currentTotals = {
    saldoActual: 0,
    ingTotal: 0,
    egrTotal: 0,
    ahrTotal: 0,
    saldoInicial: 0,
    porCobrarTotal: 0,
    porCobrarCount: 0,
  };
  let activityByDate = new Map();

  /* --- DOM REFS --- */
  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => document.querySelectorAll(sel);

  const els = {
    segBtns: () => $$(".hero-segmented .fin-seg-btn, .fin-segmented .fin-seg-btn, #mobile-periodo-segmented .fin-seg-btn, #rep-periodo-segmented .fin-seg-btn"),
    periodoLabel: () => $(".fin-periodo-label"),
    periodoLabels: () => $$(".fin-periodo-label"),
    saldoMonto: () => $(".fin-saldo-monto"),
    saldoCompare: () => $(".fin-saldo-compare"),
    ingresosMonto: () => $("#ingresos-monto"),
    ingresosCompare: () => $("#ingresos-compare"),
    egresosMonto: () => $("#egresos-monto"),
    egresosCompare: () => $("#egresos-compare"),
    ahorroMonto: () => $("#ahorro-monto"),
    ahorroCompare: () => $("#ahorro-compare"),
    historial: () => $("#fin-historial-list"),
    filterChips: () => $$(".fin-filter-chips .fin-chip"),
    fab: () => $(".fin-fab"),
    chartCanvas: () => $("#fin-chart"),
    activePill: () => $("#fin-active-pill"),
  };

  /* --- UTILS --- */
  function fmtDate(d) {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  }

  function formatMovimientoTitulo(categoria) {
    if (!categoria) return "Movimiento";
    return String(categoria || "").replace(/Pedido POS/g, "Venta en local");
  }

  function fmtSoloNum(n) {
    const num = Number(n) || 0;
    const fixed = num.toFixed(2);
    const parts = fixed.split(".");
    parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ",");
    return parts.join(".");
  }

  function fmtMonto(n) {
    return `L ${fmtSoloNum(n)}`;
  }

  function fmtMontoHTML(n, signo, color) {
    const s = signo ? `${signo} ` : "";
    const hasHexColor = typeof color === "string" && color.startsWith("#");
    const colorStyle = hasHexColor ? `color:${color};` : "";
    return `${s ? `<span style="margin-right:2px;${colorStyle}">${s}</span>` : ""}<span style="${colorStyle}font-weight:700;" class="font-mono">L ${fmtSoloNum(n)}</span>`;
  }

  function obtenerNombreUsuario() {
    try {
      const user = JSON.parse(localStorage.getItem("cortero_user") || "null");
      return user?.name || user?.email || "Alan Sosa (Admin)";
    } catch { return "Alan Sosa (Admin)"; }
  }

  function showSnackbar(msg, type = "success") {
    let el = document.getElementById("snackbar");
    if (!el) {
      el = document.createElement("div");
      el.id = "snackbar";
      el.className = "snackbar";
      document.body.appendChild(el);
    }
    el.textContent = msg;
    el.className = "snackbar show";
    if (type) el.classList.add(type);
    setTimeout(() => el.classList.remove("show", "success", "error", "warn"), 3500);
  }

  function showConfirmSnackbar(msg) {
    return new Promise((resolve) => {
      let sb = document.querySelector(".fin-snackbar-confirm");
      if (!sb) {
        sb = document.createElement("div");
        sb.className = "fin-snackbar-confirm";
        sb.innerHTML = `
          <span class="fin-snackbar-confirm-msg"></span>
          <div class="fin-snackbar-confirm-actions">
            <button class="fin-snackbar-btn-cancel">Cancelar</button>
            <button class="fin-snackbar-btn-confirm">Eliminar</button>
          </div>`;
        document.body.appendChild(sb);
      }
      sb.querySelector(".fin-snackbar-confirm-msg").textContent = msg;
      sb.classList.add("open");

      const cleanup = () => {
        sb.classList.remove("open");
        sb.querySelector(".fin-snackbar-btn-cancel").removeEventListener("click", onCancel);
        sb.querySelector(".fin-snackbar-btn-confirm").removeEventListener("click", onConfirm);
      };

      const onCancel = () => { cleanup(); resolve(false); };
      const onConfirm = () => { cleanup(); resolve(true); };

      sb.querySelector(".fin-snackbar-btn-cancel").addEventListener("click", onCancel);
      sb.querySelector(".fin-snackbar-btn-confirm").addEventListener("click", onConfirm);
    });
  }

  function getRangoFechas(per, offset) {
    offset = offset || 0;
    const now = new Date();
    let base = new Date(now);
    if (per === "semana") base.setDate(base.getDate() + offset * 7);
    else if (per === "dia") base.setDate(base.getDate() + offset);
    else if (per === "mes") base.setMonth(base.getMonth() + offset);

    const y = base.getFullYear();
    const m = base.getMonth();
    const d = base.getDate();
    let desde, hasta, label;

    switch (per) {
      case "dia": {
        desde = new Date(y, m, d);
        hasta = new Date(y, m, d + 1);
        label = desde.toLocaleDateString("es-HN", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
        break;
      }
      case "semana": {
        const day = base.getDay();
        const diff = day === 0 ? 6 : day - 1;
        desde = new Date(y, m, d - diff);
        hasta = new Date(y, m, d - diff + 7);
        label = `${desde.toLocaleDateString("es-HN", { day: "numeric", month: "short" })} – ${new Date(hasta.getTime() - 86400000).toLocaleDateString("es-HN", { day: "numeric", month: "short", year: "numeric" })}`;
        break;
      }
      case "mes": {
        desde = new Date(y, m, 1);
        hasta = new Date(y, m + 1, 1);
        label = desde.toLocaleDateString("es-HN", { month: "long", year: "numeric" });
        break;
      }
    }

    return {
      desde: fmtDate(desde),
      hasta: fmtDate(hasta),
      label,
    };
  }

  const DIAS_CORTOS = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];
  const MESES_CORTOS = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];
  const MESES_LARGOS = [
    "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
    "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"
  ];

  function diffDaysLocal(a, b) {
    const utcA = Date.UTC(a.getFullYear(), a.getMonth(), a.getDate());
    const utcB = Date.UTC(b.getFullYear(), b.getMonth(), b.getDate());
    return Math.round((utcA - utcB) / 86400000);
  }

  function buildActivityMap(allData, porCobrarList) {
    const map = new Map();
    const addType = (dateKey, tipo) => {
      if (!dateKey || !tipo) return;
      if (!map.has(dateKey)) map.set(dateKey, new Set());
      map.get(dateKey).add(tipo);
    };
    (allData || []).forEach((r) => {
      const key = r?.fecha ? String(r.fecha).slice(0, 10) : "";
      if (key && ["ingreso", "egreso", "ahorro"].includes(r.tipo)) {
        addType(key, r.tipo);
      }
    });
    (porCobrarList || []).forEach((o) => {
      if (!o?.created_at) return;
      const d = new Date(o.created_at);
      if (!Number.isNaN(d.getTime())) addType(fmtDate(d), "por_cobrar");
    });
    activityByDate = map;
  }

  function getCardActivityTypes(startDate, endDate) {
    if (!activityByDate.size) return [];
    const found = new Set();
    const cur = new Date(startDate.getFullYear(), startDate.getMonth(), startDate.getDate());
    const end = new Date(endDate.getFullYear(), endDate.getMonth(), endDate.getDate());
    while (cur <= end) {
      const types = activityByDate.get(fmtDate(cur));
      if (types) types.forEach((t) => found.add(t));
      cur.setDate(cur.getDate() + 1);
    }
    return ["ingreso", "egreso", "ahorro", "por_cobrar"].filter((t) => found.has(t));
  }

  function renderMobileDateStrip() {
    const strips = [
      { strip: document.getElementById("fin-date-strip"), labelEl: document.getElementById("mobile-date-context-label") },
      { strip: document.getElementById("rep-date-strip"), labelEl: document.getElementById("rep-date-context-label") },
    ].filter((x) => x.strip && x.labelEl);
    if (!strips.length) return;
    const labelEl = strips[0].labelEl;

    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const cards = [];

    if (periodo === "dia") {
      const sel = new Date(today.getFullYear(), today.getMonth(), today.getDate() + periodoOffset);
      const refYear = sel.getFullYear();
      const refMonth = sel.getMonth();
      const daysInMonth = new Date(refYear, refMonth + 1, 0).getDate();
      labelEl.textContent = `${MESES_LARGOS[refMonth]} ${refYear}`;

      for (let dayNum = 1; dayNum <= daysInMonth; dayNum++) {
        const d = new Date(refYear, refMonth, dayNum);
        cards.push({
          offset: diffDaysLocal(d, today),
          top: DIAS_CORTOS[d.getDay()],
          val: String(dayNum),
          extraClass: "",
          types: getCardActivityTypes(d, d),
        });
      }
    } else if (periodo === "semana") {
      const todayDay = today.getDay();
      const todayDiff = todayDay === 0 ? 6 : todayDay - 1;
      const todayMon = new Date(today.getFullYear(), today.getMonth(), today.getDate() - todayDiff);
      const selMon = new Date(todayMon.getFullYear(), todayMon.getMonth(), todayMon.getDate() + periodoOffset * 7);
      const selThu = new Date(selMon.getFullYear(), selMon.getMonth(), selMon.getDate() + 3);
      const refYear = selThu.getFullYear();
      const refMonth = selThu.getMonth();
      labelEl.textContent = `${MESES_LARGOS[refMonth]} ${refYear}`;

      const firstOfMonth = new Date(refYear, refMonth, 1);
      const lastOfMonth = new Date(refYear, refMonth + 1, 0);
      const firstDay = firstOfMonth.getDay();
      const firstDiff = firstDay === 0 ? 6 : firstDay - 1;
      let cursorMon = new Date(refYear, refMonth, 1 - firstDiff);

      while (cursorMon <= lastOfMonth) {
        const mon = new Date(cursorMon);
        const sun = new Date(mon.getFullYear(), mon.getMonth(), mon.getDate() + 6);
        const top = mon.getMonth() === sun.getMonth()
          ? MESES_CORTOS[mon.getMonth()]
          : `${MESES_CORTOS[mon.getMonth()]}/${MESES_CORTOS[sun.getMonth()]}`;
        cards.push({
          offset: Math.round(diffDaysLocal(mon, todayMon) / 7),
          top,
          val: `${mon.getDate()}–${sun.getDate()}`,
          extraClass: "is-week",
          types: getCardActivityTypes(mon, sun),
        });
        cursorMon = new Date(mon.getFullYear(), mon.getMonth(), mon.getDate() + 7);
      }
    } else {
      const selMonth = new Date(today.getFullYear(), today.getMonth() + periodoOffset, 1);
      const refYear = selMonth.getFullYear();
      labelEl.textContent = String(refYear);

      for (let m = 0; m < 12; m++) {
        const offset = (refYear - today.getFullYear()) * 12 + (m - today.getMonth());
        cards.push({
          offset,
          top: String(refYear),
          val: MESES_CORTOS[m],
          extraClass: "is-month",
          types: getCardActivityTypes(new Date(refYear, m, 1), new Date(refYear, m + 1, 0)),
        });
      }
    }

    const cardsHtml = cards.map((card) => {
      const isActive = card.offset === periodoOffset;
      const types = card.types || [];
      const hasActivity = types.length > 0;
      const dotsHtml = hasActivity
        ? `<span class="fin-date-dots">${types.map((t) => `<span class="fin-date-dot is-${t}"></span>`).join("")}</span>`
        : "";
      return `
        <button type="button"
                class="fin-date-card ${card.extraClass} ${hasActivity ? "has-activity" : ""} ${isActive ? "active" : ""}"
                data-offset="${card.offset}"
                role="option"
                aria-selected="${isActive ? "true" : "false"}">
          <span class="fin-date-card-top">${card.top}</span>
          <span class="fin-date-card-val">${card.val}</span>
          ${dotsHtml}
        </button>`;
    }).join("");

    const ctxText = labelEl.textContent;
    strips.forEach(({ strip, labelEl: lbl }) => {
      lbl.textContent = ctxText;
      strip.innerHTML = cardsHtml;
      strip.querySelectorAll(".fin-date-card").forEach((btn) => {
        btn.addEventListener("click", async () => {
          const nextOffset = Number(btn.dataset.offset);
          if (!Number.isNaN(nextOffset) && nextOffset !== periodoOffset) {
            periodoOffset = nextOffset;
            await cargarDashboard();
          }
        });
      });
      requestAnimationFrame(() => {
        const activeCard = strip.querySelector(".fin-date-card.active");
        if (activeCard && strip.clientWidth > 0) {
          const targetScroll = activeCard.offsetLeft - (strip.clientWidth - activeCard.offsetWidth) / 2;
          strip.scrollLeft = Math.max(0, targetScroll);
        }
      });
    });
  }

  async function shiftMobileDateBlock(dir) {
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());

    if (periodo === "dia") {
      const sel = new Date(today.getFullYear(), today.getMonth(), today.getDate() + periodoOffset);
      const targetFirst = new Date(sel.getFullYear(), sel.getMonth() + dir, 1);
      const lastDayTarget = new Date(targetFirst.getFullYear(), targetFirst.getMonth() + 1, 0).getDate();
      const targetDate = new Date(targetFirst.getFullYear(), targetFirst.getMonth(), Math.min(sel.getDate(), lastDayTarget));
      periodoOffset = diffDaysLocal(targetDate, today);
    } else if (periodo === "semana") {
      const todayDay = today.getDay();
      const todayDiff = todayDay === 0 ? 6 : todayDay - 1;
      const todayMon = new Date(today.getFullYear(), today.getMonth(), today.getDate() - todayDiff);
      const selMon = new Date(todayMon.getFullYear(), todayMon.getMonth(), todayMon.getDate() + periodoOffset * 7);
      const selThu = new Date(selMon.getFullYear(), selMon.getMonth(), selMon.getDate() + 3);
      const targetFirst = new Date(selThu.getFullYear(), selThu.getMonth() + dir, 1);
      const targetYear = targetFirst.getFullYear();
      const targetMonth = targetFirst.getMonth();
      const firstDay = targetFirst.getDay();
      const firstDiff = firstDay === 0 ? 6 : firstDay - 1;
      let targetMon = new Date(targetYear, targetMonth, 1 - firstDiff);
      let targetThu = new Date(targetMon.getFullYear(), targetMon.getMonth(), targetMon.getDate() + 3);
      if (targetThu.getMonth() !== targetMonth || targetThu.getFullYear() !== targetYear) {
        targetMon = new Date(targetMon.getFullYear(), targetMon.getMonth(), targetMon.getDate() + 7);
      }
      periodoOffset = Math.round(diffDaysLocal(targetMon, todayMon) / 7);
    } else {
      periodoOffset += dir * 12;
    }

    await cargarDashboard();
  }

  function agruparPorPeriodo(items, per) {
    const grupos = {};
    items.forEach((item) => {
      const f = new Date(item.fecha + "T" + (item.hora || "00:00:00"));
      let key;
      switch (per) {
        case "dia": {
          const hh = f.getHours();
          const ampm = hh >= 12 ? "PM" : "AM";
          const h12 = hh % 12 || 12;
          key = `HOY ${h12}:00 ${ampm}`;
          break;
        }
        case "semana": {
          key = f.toLocaleDateString("es-HN", { weekday: "long", day: "numeric", month: "long" }).toUpperCase();
          break;
        }
        case "mes": {
          const semana = Math.ceil(f.getDate() / 7);
          key = `SEMANA ${semana}`;
          break;
        }
      }
      if (!grupos[key]) grupos[key] = [];
      grupos[key].push(item);
    });
    return grupos;
  }

  function setEmptyText(id, total, refEl) {
    const el = document.getElementById(id);
    if (total > 0) { if (el) el.remove(); return; }
    const msgs = { dia: "hoy", semana: "esta semana", mes: "este mes" };
    if (el) { el.textContent = `Sin registros ${msgs[periodo] || ""}`; return; }
    if (!refEl) return;
    const d = document.createElement("div");
    d.id = id; d.className = "fin-stat-empty";
    d.style.cssText = "font-size:10.5px;color:#7E9684;margin-top:2px;";
    d.textContent = `Sin registros ${msgs[periodo] || ""}`;
    refEl.after(d);
  }

  /* --- BADGE Y TEXTO COMPARATIVO --- */
  function actualizarBadge(saldoActual, ingTotal, egrTotal, ahorroTotal) {
    const el = document.getElementById("saldo-compare");
    const iconEl = document.getElementById("saldo-compare-icon");
    const badgeEl = document.getElementById("saldo-compare-badge");
    const textEl = document.getElementById("saldo-compare-text");

    const saldoInicial = saldoActual - ingTotal + egrTotal + ahorroTotal;
    const diferencia = saldoActual - saldoInicial;
    const pre = { dia: "el día", semana: "la semana", mes: "el mes" }[periodo] || "el día";

    let estado = "neutral", icono = "schedule", texto = "", badgeText = "+0.00";

    if (diferencia > 0) {
      estado = "positive";
      icono = "trending_up";
      badgeText = `+${fmtSoloNum(diferencia)}`;
      texto = `Iniciaste ${pre} con ${fmtMonto(saldoInicial)} y subiste +${fmtMonto(diferencia)}.`;
    } else if (diferencia < 0) {
      estado = "negative";
      icono = "trending_down";
      badgeText = `-${fmtSoloNum(Math.abs(diferencia))}`;
      texto = `Iniciaste ${pre} con ${fmtMonto(saldoInicial)} y bajaste -${fmtMonto(Math.abs(diferencia))}.`;
    } else {
      estado = "neutral";
      icono = "remove";
      badgeText = "0.00";
      texto = `Iniciaste ${pre} con ${fmtMonto(saldoInicial)} y el saldo se mantiene estable.`;
    }

    if (el) el.className = `fin-saldo-compare ${estado}`;
    if (iconEl) iconEl.textContent = icono;
    if (badgeEl) badgeEl.textContent = badgeText;
    if (textEl) textEl.textContent = texto;

    return { estado, icono, texto, diferencia, saldoInicial };
  }

  /* --- DATA QUERY --- */
  async function awaitQuery(desde, hasta) {
    const { data, error } = await sb
      .from("finanzas_movimientos")
      .select("*")
      .gte("fecha", desde)
      .lt("fecha", hasta)
      .order("fecha", { ascending: false })
      .order("hora", { ascending: false });

    if (error) {
      console.error("❌ Error query finanzas_movimientos:", error);
      return { data: [] };
    }
    return { data: data || [] };
  }

  /* --- CARGA PRINCIPAL DEL DASHBOARD --- */
  async function cargarDashboard() {
    try {
      busqueda = ""; pagina = 1;
      document.getElementById("fin-search-row")?.classList.remove("open");
      const inp = document.getElementById("fin-search-input");
      if (inp) inp.value = "";
      const rango = getRangoFechas(periodo, periodoOffset);
      els.periodoLabels().forEach((el) => { el.textContent = rango.label; });
      renderMobileDateStrip();

      // Consultas paralelas
      const [periodResult, allResult, settingsResult] = await Promise.all([
        awaitQuery(rango.desde, rango.hasta),
        sb.from("finanzas_movimientos").select("*"),
        sb.from("site_settings").select("inversion_proyecto, inversion_detalle").eq("id", 1).maybeSingle(),
      ]);

      inversionProyecto = Number(settingsResult?.data?.inversion_proyecto) || 0;
      inversionDetalle = Array.isArray(settingsResult?.data?.inversion_detalle) ? settingsResult.data.inversion_detalle : [];

      const { data } = periodResult;
      const allData = allResult?.data || [];
      movimientos = data;
      allMovimientos = allData;

      // Saldo Actual general
      const allIng = allData.filter((r) => r.tipo === "ingreso").reduce((s, r) => s + Number(r.monto), 0);
      const allEgr = allData.filter((r) => r.tipo === "egreso").reduce((s, r) => s + Number(r.monto), 0);
      const allAhr = allData.filter((r) => r.tipo === "ahorro").reduce((s, r) => s + Number(r.monto), 0);
      const saldoActual = allIng - allEgr - allAhr;

      // Totales del período
      const ingresos = data.filter((r) => r.tipo === "ingreso");
      const egresos = data.filter((r) => r.tipo === "egreso");
      const ahorros = data.filter((r) => r.tipo === "ahorro");
      const ingTotal = ingresos.reduce((s, i) => s + Number(i.monto), 0);
      const egrTotal = egresos.reduce((s, i) => s + Number(i.monto), 0);
      const ahrTotal = ahorros.reduce((s, i) => s + Number(i.monto), 0);
      const saldoInicialAuto = saldoActual - ingTotal + egrTotal + ahrTotal;
      const saldoInicial = inversionProyecto > 0 ? inversionProyecto : saldoInicialAuto;

      // Actualizar saldo actual principal y centro de la dona
      const heroSaldoEl = document.getElementById("fin-saldo-monto-hero");
      const donutSaldoEl = document.getElementById("fin-donut-saldo-monto");
      if (heroSaldoEl) {
        heroSaldoEl.textContent = fmtSoloNum(saldoActual);
      } else if (els.saldoMonto()) {
        els.saldoMonto().textContent = fmtSoloNum(saldoActual);
      }
      if (donutSaldoEl) {
        donutSaldoEl.textContent = fmtSoloNum(saldoActual);
      }

      // Actualizar tarjetas de KPIs (Dashboard)
      if (els.ingresosMonto()) els.ingresosMonto().innerHTML = fmtMontoHTML(ingTotal, "", "#2E7D32");
      if (els.egresosMonto()) els.egresosMonto().innerHTML = fmtMontoHTML(egrTotal, "", "#C62828");
      if (els.ahorroMonto()) els.ahorroMonto().innerHTML = fmtMontoHTML(ahrTotal, "", "#512615");

      // Actualizar resumen en Reportes (Base inicial / Entró / Salió / Ahorrado / Por cobrar / Neto)
      const repBaseEl = document.getElementById("rep-base-monto");
      const repIngEl = document.getElementById("rep-ingresos-monto");
      const repEgrEl = document.getElementById("rep-egresos-monto");
      const repAhrEl = document.getElementById("rep-ahorro-monto");
      const repNetoEl = document.getElementById("rep-neto-monto");
      const netoTotal = ingTotal - egrTotal;
      if (repBaseEl) repBaseEl.innerHTML = fmtMontoHTML(saldoInicial, "", "#8D6E63");
      if (repIngEl) repIngEl.innerHTML = fmtMontoHTML(ingTotal, "", "#2E7D32");
      if (repEgrEl) repEgrEl.innerHTML = fmtMontoHTML(egrTotal, "", "#C62828");
      if (repAhrEl) repAhrEl.innerHTML = fmtMontoHTML(ahrTotal, "", "#512615");
      if (repNetoEl) {
        repNetoEl.innerHTML = netoTotal < 0
          ? fmtMontoHTML(Math.abs(netoTotal), "-", "#C62828")
          : fmtMontoHTML(netoTotal, "", "#2B2B2B");
      }

      const badgeInfo = actualizarBadge(saldoActual, ingTotal, egrTotal, ahrTotal);

      // Cargar Por Cobrar
      const porCobrarData = await cargarPorCobrar();
      buildActivityMap(allData, porCobrarItems);
      renderMobileDateStrip();

      // Actualizar tarjeta Por cobrar del carrusel según el período seleccionado
      const repPorCobrarEl = document.getElementById("rep-porcobrar-monto");
      if (repPorCobrarEl) {
        const startKey = rango.desde;
        const endKeyExcl = rango.hasta;
        const pcPeriodo = (porCobrarItems || [])
          .filter((o) => {
            if (!o?.created_at) return false;
            const k = fmtDate(new Date(o.created_at));
            return k >= startKey && k < endKeyExcl;
          })
          .reduce((s, o) => s + Number(o.total || 0), 0);
        repPorCobrarEl.innerHTML = fmtMontoHTML(pcPeriodo, "", "#B26A00");
      }

      // Guardar totales cacheados
      currentTotals = {
        saldoActual,
        ingTotal,
        egrTotal,
        ahrTotal,
        saldoInicial,
        porCobrarTotal: porCobrarData.total,
        porCobrarCount: porCobrarData.count,
        badgeText: badgeInfo.texto,
      };

      // 1. Renderizar Dona 360 SVG y Desglose Gastos
      renderDonut360();
      renderGastosBreakdown();

      // 2. Sincronizar Banner Superior de Categoría Activa
      actualizarActivePill();

      // 3. Renderizar Gráfica de Barras Lun-Dom
      renderChart(data);

      // 4. Renderizar Lista de Historial y actualizar subtítulo de Movimientos
      renderHistorial(data);
      setTimeout(syncDesktopLayoutState, 40);
      const movSubEl = document.getElementById("movimientos-trigger-sub");
      if (movSubEl) {
        const count = data.length;
        movSubEl.textContent = `${count} ${count === 1 ? "movimiento" : "movimientos"} en este período · Historial y filtros`;
      }

    } catch (err) {
      console.error("📊 Error en cargarDashboard:", err);
      showSnackbar("Error al cargar datos");
    }
  }

  /* --- CARGAR PEDIDOS POR COBRAR --- */
  async function cargarPorCobrar() {
    try {
      const { data: orders, error } = await sb
        .from("orders")
        .select("id, total, payment_method, status, order_number, order_notes, created_at")
        .neq("status", "cancelled");

      if (error) throw error;

      const porCobrar = (orders || []).filter(o =>
        (o.payment_method === "cash_on_delivery" && ["pending", "preparing", "shipped"].includes(o.status))
        || (o.payment_method === "bank_transfer" && o.status === "pending")
      );
      porCobrarItems = porCobrar;

      const total = porCobrar.reduce((s, o) => s + Number(o.total), 0);
      const count = porCobrar.length;

      const montoEl = document.getElementById("porcobrar-monto");
      const countEl = document.getElementById("porcobrar-count");
      const detalleEl = document.getElementById("porcobrar-detalle");

      if (montoEl) montoEl.innerHTML = fmtMontoHTML(total, "", "#B26A00");
      if (countEl) countEl.textContent = count;

      if (detalleEl) {
        if (count === 0) {
          detalleEl.textContent = "Sin pendientes";
        } else {
          const cashCount = porCobrar.filter(o => o.payment_method === "cash_on_delivery").length;
          const transCount = porCobrar.filter(o => o.payment_method === "bank_transfer").length;
          const parts = [];
          if (cashCount > 0) parts.push(`Contra entrega: ${cashCount}`);
          if (transCount > 0) parts.push(`Transfer: ${transCount}`);
          detalleEl.textContent = parts.join(" · ");
        }
      }

      return { total, count };
    } catch (err) {
      console.error("❌ Error al cargar por cobrar:", err);
      return { total: 0, count: 0 };
    }
  }

  /* ============================================================
     1.C SELECTOR CURVO DE RUBROS (ARC INSIGHTS — ESTILO M3)
     ============================================================ */
  function renderDonut360() {
    const svg = document.getElementById("fin-donut-svg");
    const nodesEl = document.getElementById("fin-arc-nodes");
    if (!svg || !nodesEl) return;

    const { saldoActual, ingTotal, egrTotal, ahrTotal, saldoInicial, porCobrarTotal, porCobrarCount } = currentTotals;
    const baseMonto = Math.max(0, saldoInicial);

    const categories = [
      { id: "base", label: "Base inicial", icon: "account_balance_wallet", monto: baseMonto, color: "#8D6E63" },
      { id: "ingreso", label: "Entró", icon: "trending_up", monto: Math.max(0, ingTotal), color: "#377b4c" },
      { id: "egreso", label: "Salió", icon: "trending_down", monto: Math.max(0, egrTotal), color: "#C62828" },
      { id: "ahorro", label: "Ahorrado", icon: "savings", monto: Math.max(0, ahrTotal), color: "#512615" },
      { id: "porcobrar", label: "Por cobrar", icon: "schedule", monto: Math.max(0, porCobrarTotal), color: "#F9A825" },
    ];

    const totalSum = categories.reduce((s, c) => s + c.monto, 0);
    const isFiltered = activeRubro !== "all" && categories.some((c) => c.id === activeRubro);
    const activeCat = isFiltered
      ? categories.find((c) => c.id === activeRubro)
      : (categories.find((c) => c.monto > 0) || categories[0]);

    // Actualizar panel izquierdo (monto grande + etiqueta + badge)
    const subEl = document.getElementById("fin-arc-sub");
    const amtEl = document.getElementById("fin-arc-amount");
    const pillEl = document.getElementById("fin-arc-pill");
    const resetEl = document.getElementById("fin-arc-reset");
    const progWrapEl = document.getElementById("fin-arc-progress-wrap");
    const progFillEl = document.getElementById("fin-arc-progress-fill");
    const progMetaEl = document.getElementById("fin-arc-progress-meta");

    const pctOf = (m) => (totalSum > 0 ? Math.round((m / totalSum) * 100) : 0);

    // Recuperación de Base inicial: cada ingreso registrado va completando la inversión
    const totalIngresosHist = Array.isArray(allMovimientos) && allMovimientos.length
      ? allMovimientos.filter((m) => m.tipo === "ingreso").reduce((s, m) => s + Number(m.monto || 0), 0)
      : Math.max(0, saldoActual);
    const recuperado = Math.max(0, totalIngresosHist);
    const pctRecRaw = baseMonto > 0 ? (recuperado / baseMonto) * 100 : 0;
    const pctRecClamped = Math.min(100, pctRecRaw);
    const pctRecLabel = pctRecClamped > 0 && pctRecClamped < 10
      ? pctRecClamped.toFixed(1)
      : String(Math.round(pctRecClamped));
    const faltanteBase = Math.max(0, baseMonto - recuperado);

    if (subEl && amtEl && pillEl) {
      if (isFiltered && activeCat) {
        subEl.textContent = activeCat.label;
        amtEl.textContent = `L ${fmtSoloNum(activeCat.monto)}`;
        amtEl.style.color = activeCat.id === "porcobrar" ? "#B26A00" : activeCat.color;

        if (activeCat.id === "base") {
          const done = baseMonto > 0 && recuperado >= baseMonto;
          pillEl.textContent = done ? "100% recuperado" : `${pctRecLabel}% recuperado`;
          pillEl.style.color = done || recuperado > 0 ? "#2E7D32" : "#8D6E63";
          pillEl.style.borderColor = done || recuperado > 0 ? "#377b4c" : "#8D6E63";
          if (progWrapEl && progFillEl && progMetaEl) {
            progWrapEl.style.display = "flex";
            progFillEl.style.width = `${pctRecClamped > 0 ? Math.max(3, pctRecClamped).toFixed(1) : 0}%`;
            progMetaEl.innerHTML = done
              ? `<span style="color:#2E7D32;font-weight:600;">Inversión cubierta · L ${fmtSoloNum(recuperado)}</span>`
              : `<span style="color:#2E7D32;font-weight:600;">L ${fmtSoloNum(recuperado)}</span> · <span style="color:#C62828;font-weight:600;">Faltan L ${fmtSoloNum(faltanteBase)}</span>`;
          }
        } else {
          if (progWrapEl) progWrapEl.style.display = "none";
          if (activeCat.id === "porcobrar" && porCobrarCount > 0) {
            pillEl.textContent = `${pctOf(activeCat.monto)}% · ${porCobrarCount} ${porCobrarCount === 1 ? "pedido" : "pedidos"}`;
          } else {
            pillEl.textContent = `${pctOf(activeCat.monto)}% del total`;
          }
          pillEl.style.color = activeCat.id === "porcobrar" ? "#B26A00" : activeCat.color;
          pillEl.style.borderColor = activeCat.color;
        }
      } else {
        const neto = ingTotal - egrTotal;
        if (progWrapEl) progWrapEl.style.display = "none";
        subEl.textContent = "Saldo actual";
        amtEl.textContent = `L ${fmtSoloNum(saldoActual)}`;
        amtEl.style.color = "#2B2B2B";
        pillEl.textContent = `${neto >= 0 ? "+" : "-"} L ${fmtSoloNum(Math.abs(neto))}`;
        pillEl.style.color = neto >= 0 ? "#2E7D32" : "#C62828";
        pillEl.style.borderColor = "#D5DFD8";
      }
    }

    if (resetEl) {
      resetEl.style.display = isFiltered ? "inline-flex" : "none";
      if (!resetEl.dataset.bound) {
        resetEl.dataset.bound = "1";
        resetEl.addEventListener("click", () => seleccionarRubro("all"));
      }
    }

    // Geometría del arco curvo: cada rubro mantiene su orden fijo y se expande en su lugar sin tocar a los vecinos
    const cx = 18;
    const cy = 148;
    const R = 128;
    const STROKE_W = 42;
    const CAP_DEG = ((STROKE_W / 2) / R) * (180 / Math.PI); // ~9.4° (mitad del stroke-linecap round)
    const PILL_OUTER_DEG = 40;
    const INACTIVE_OUTER_DEG = CAP_DEG * 2; // diámetro visual = 42px
    const GAP_DEG = 3.5;

    const pt = (deg) => {
      const rad = (deg * Math.PI) / 180;
      return { x: cx + R * Math.cos(rad), y: cy + R * Math.sin(rad) };
    };

    const arcPath = (a0, a1) => {
      const s = pt(a0);
      const e = pt(a1);
      const large = Math.abs(a1 - a0) > 180 ? 1 : 0;
      return `M ${s.x.toFixed(2)} ${s.y.toFixed(2)} A ${R} ${R} 0 ${large} 1 ${e.x.toFixed(2)} ${e.y.toFixed(2)}`;
    };

    let cursor = -84;
    let svgInner = "";
    let nodesHtml = "";

    categories.forEach((cat) => {
      const isActive = cat.id === activeCat.id;
      const p = cat.id === "base" ? pctRecLabel : String(pctOf(cat.monto));

      if (isActive) {
        const outerStart = cursor;
        const outerEnd = cursor + PILL_OUTER_DEG;
        cursor = outerEnd + GAP_DEG;

        // El path interior se recorta CAP_DEG por cada lado para que la cápsula redondeada no invada a los vecinos
        const innerStart = outerStart + CAP_DEG;
        const innerEnd = outerEnd - CAP_DEG;
        const pillPath = arcPath(innerStart, innerEnd);
        const pIcon = pt(innerStart - 0.5);
        const pPct = pt(innerEnd + 0.5);
        const midAngle = (innerStart + innerEnd) / 2;
        const rawRot = midAngle + 90;
        const rot = rawRot > 90 ? rawRot - 180 : (rawRot < -90 ? rawRot + 180 : rawRot);

        svgInner += `
          <path class="fin-arc-active-path" d="${pillPath}" fill="none" stroke="${cat.color}" stroke-width="${STROKE_W}" stroke-linecap="round" data-rubro="${cat.id}" style="cursor:pointer;" />
          <text x="${pPct.x.toFixed(1)}" y="${(pPct.y + 4).toFixed(1)}" transform="rotate(${Math.max(-42, Math.min(42, rot)).toFixed(1)} ${pPct.x.toFixed(1)} ${pPct.y.toFixed(1)})" fill="#FFFFFF" font-family="Poppins, sans-serif" font-size="11.5" font-weight="600" text-anchor="middle" style="pointer-events:none;">${p}%</text>
        `;

        nodesHtml += `
          <button type="button"
            class="fin-arc-node is-active"
            data-rubro="${cat.id}"
            title="${cat.label} (${p}%)"
            aria-label="${cat.label}: ${p}%"
            style="left:${(pIcon.x / 190 * 100).toFixed(2)}%; top:${(pIcon.y / 256 * 100).toFixed(2)}%;">
            <span class="material-symbols-outlined">${cat.icon}</span>
          </button>
        `;
      } else {
        const mid = cursor + INACTIVE_OUTER_DEG / 2;
        cursor += INACTIVE_OUTER_DEG + GAP_DEG;

        const pos = pt(mid);
        nodesHtml += `
          <button type="button"
            class="fin-arc-node"
            data-rubro="${cat.id}"
            title="${cat.label} (${p}%)"
            aria-label="${cat.label}: ${p}%"
            style="left:${(pos.x / 190 * 100).toFixed(2)}%; top:${(pos.y / 256 * 100).toFixed(2)}%;">
            <span class="material-symbols-outlined" style="color:${cat.monto > 0 ? cat.color : "#6B6B6B"};">${cat.icon}</span>
          </button>
        `;
      }
    });

    svg.innerHTML = svgInner;
    svg.querySelector(".fin-arc-active-path")?.addEventListener("click", () => {
      seleccionarRubro(isFiltered ? "all" : activeCat.id);
    });

    nodesEl.innerHTML = nodesHtml;
    nodesEl.querySelectorAll(".fin-arc-node[data-rubro]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const rubro = btn.dataset.rubro;
        seleccionarRubro(activeRubro === rubro ? "all" : rubro);
      });
    });
  }

  /* ============================================================
     1.A BANNER SUPERIOR DE CATEGORÍA ACTIVA & SINCRONIZACIÓN
     ============================================================ */
  function actualizarActivePill() {
    const pill = els.activePill();
    const { saldoActual, ingTotal, egrTotal, ahrTotal, saldoInicial, porCobrarTotal, porCobrarCount, badgeText } = currentTotals;

    if (pill) {
      const iconSym = document.getElementById("active-pill-icon-sym");
      const titleEl = document.getElementById("active-pill-title");
      const subEl = document.getElementById("active-pill-sub");
      const montoEl = document.getElementById("active-pill-monto");
      const clearBtn = document.getElementById("active-pill-clear");

      // Limpiar clases de highlight
      pill.classList.remove("highlight-ingreso", "highlight-egreso", "highlight-ahorro", "highlight-porcobrar");

      if (activeRubro === "ingreso") {
        pill.classList.add("highlight-ingreso");
        if (iconSym) iconSym.textContent = "trending_up";
        if (titleEl) titleEl.textContent = "Ingresos · Ventas POS";
        if (subEl) subEl.textContent = `Registrados ${movimientos.filter(r => r.tipo === "ingreso").length} movimientos de ingreso`;
        if (montoEl) montoEl.innerHTML = `<span style="color:#377b4c;">+${fmtMonto(ingTotal)}</span>`;
        if (clearBtn) clearBtn.classList.add("visible");
      } else if (activeRubro === "egreso") {
        pill.classList.add("highlight-egreso");
        if (iconSym) iconSym.textContent = "trending_down";
        if (titleEl) titleEl.textContent = "Egresos · Gastos Operativos";
        if (subEl) subEl.textContent = `Registrados ${movimientos.filter(r => r.tipo === "egreso").length} egresos en el período`;
        if (montoEl) montoEl.innerHTML = `<span style="color:#C62828;">-${fmtMonto(egrTotal)}</span>`;
        if (clearBtn) clearBtn.classList.add("visible");
      } else if (activeRubro === "ahorro") {
        pill.classList.add("highlight-ahorro");
        if (iconSym) iconSym.textContent = "savings";
        if (titleEl) titleEl.textContent = "Ahorro · Reservas";
        if (subEl) subEl.textContent = `Registrados ${movimientos.filter(r => r.tipo === "ahorro").length} apartados en el período`;
        if (montoEl) montoEl.innerHTML = `<span style="color:#512615;">+${fmtMonto(ahrTotal)}</span>`;
        if (clearBtn) clearBtn.classList.add("visible");
      } else if (activeRubro === "porcobrar") {
        pill.classList.add("highlight-porcobrar");
        if (iconSym) iconSym.textContent = "receipt_long";
        if (titleEl) titleEl.textContent = "Por Cobrar · Pedidos Pendientes";
        if (subEl) subEl.textContent = `${porCobrarCount} pedidos pendientes de entrega o cobro`;
        if (montoEl) montoEl.innerHTML = `<span style="color:#F9A825;">${fmtMonto(porCobrarTotal)}</span>`;
        if (clearBtn) clearBtn.classList.add("visible");
      } else if (activeRubro === "base") {
        if (iconSym) iconSym.textContent = "account_balance";
        if (titleEl) titleEl.textContent = inversionProyecto > 0 ? "Base Inicial · Inversión del Proyecto" : "Base Inicial · Saldo Apertura";
        if (subEl) subEl.textContent = inversionDetalle.length > 0 ? "Desglose de maquinaria, materiales e insumos" : "Monto de apertura al comenzar el período seleccionado";
        if (montoEl) montoEl.innerHTML = `<span style="color:#8D6E63;">${fmtMonto(saldoInicial)}</span>`;
        if (clearBtn) clearBtn.classList.add("visible");
      } else {
        // Estado inicial / Ambos / Balance General
        if (iconSym) iconSym.textContent = "account_balance_wallet";
        if (titleEl) titleEl.textContent = "Balance General";
        if (subEl) subEl.textContent = badgeText || "Iniciaste el período con control total.";
        if (montoEl) montoEl.innerHTML = `<span style="color:#377b4c;">${fmtMonto(saldoActual)}</span>`;
        if (clearBtn) clearBtn.classList.remove("visible");
      }
    }

    // Sincronizar clases activas en las tarjetas KPI
    const gridEl = document.querySelector(".fin-kpi-grid");
    if (gridEl) {
      gridEl.classList.toggle("has-active", activeRubro !== "all");
    }
    $$(".fin-kpi-card").forEach((c) => {
      c.classList.toggle("active-kpi", c.dataset.rubro === activeRubro);
    });

    // Sincronizar dinámicamente el centro de la Dona 360
    actualizarCentroDona();
  }

  /* --- ACTUALIZAR CENTRO DE LA DONA SEGÚN RUBRO SELECCIONADO --- */
  function actualizarCentroDona() {
    const labelEl = document.getElementById("fin-donut-center-label");
    const montoEl = document.getElementById("fin-donut-saldo-monto");
    const compareEl = document.getElementById("saldo-compare");
    const iconEl = document.getElementById("saldo-compare-icon");
    const badgeEl = document.getElementById("saldo-compare-badge");
    const resetHint = document.getElementById("fin-donut-reset-hint");

    if (resetHint) {
      resetHint.style.display = activeRubro !== "all" ? "block" : "none";
    }

    const { saldoActual, ingTotal, egrTotal, ahrTotal, saldoInicial, porCobrarTotal, porCobrarCount } = currentTotals;

    if (activeRubro === "ingreso") {
      if (labelEl) labelEl.textContent = "Entró";
      if (montoEl) {
        montoEl.textContent = fmtSoloNum(ingTotal);
        montoEl.style.setProperty("color", "#377b4c", "important");
      }
      if (compareEl) compareEl.className = "fin-saldo-compare positive";
      if (iconEl) iconEl.textContent = "trending_up";
      const count = movimientos.filter(r => r.tipo === "ingreso").length;
      if (badgeEl) badgeEl.textContent = `${count} ingreso${count !== 1 ? 's' : ''}`;
    } else if (activeRubro === "egreso") {
      if (labelEl) labelEl.textContent = "Salió";
      if (montoEl) {
        montoEl.textContent = fmtSoloNum(egrTotal);
        montoEl.style.setProperty("color", "#C62828", "important");
      }
      if (compareEl) compareEl.className = "fin-saldo-compare negative";
      if (iconEl) iconEl.textContent = "trending_down";
      const count = movimientos.filter(r => r.tipo === "egreso").length;
      if (badgeEl) badgeEl.textContent = `${count} gasto${count !== 1 ? 's' : ''}`;
    } else if (activeRubro === "ahorro") {
      if (labelEl) labelEl.textContent = "Ahorrado";
      if (montoEl) {
        montoEl.textContent = fmtSoloNum(ahrTotal);
        montoEl.style.setProperty("color", "#512615", "important");
      }
      if (compareEl) compareEl.className = "fin-saldo-compare neutral";
      if (iconEl) iconEl.textContent = "savings";
      const count = movimientos.filter(r => r.tipo === "ahorro").length;
      if (badgeEl) badgeEl.textContent = `${count} reserva${count !== 1 ? 's' : ''}`;
    } else if (activeRubro === "porcobrar") {
      if (labelEl) labelEl.textContent = "Por cobrar";
      if (montoEl) {
        montoEl.textContent = fmtSoloNum(porCobrarTotal);
        montoEl.style.setProperty("color", "#F9A825", "important");
      }
      if (compareEl) compareEl.className = "fin-saldo-compare neutral";
      if (iconEl) iconEl.textContent = "receipt_long";
      if (badgeEl) badgeEl.textContent = `${porCobrarCount} pedido${porCobrarCount !== 1 ? 's' : ''}`;
    } else if (activeRubro === "base") {
      if (labelEl) labelEl.textContent = "Base inicial";
      if (montoEl) {
        montoEl.textContent = fmtSoloNum(saldoInicial);
        montoEl.style.setProperty("color", "#8D6E63", "important");
      }
      if (compareEl) compareEl.className = "fin-saldo-compare neutral";
      if (iconEl) iconEl.textContent = "account_balance";
      if (badgeEl) badgeEl.textContent = "Apertura";
    } else {
      // Estado inicial / Ambos / Balance General
      if (labelEl) labelEl.textContent = "Saldo actual";
      if (montoEl) {
        montoEl.textContent = fmtSoloNum(saldoActual);
        montoEl.style.setProperty("color", "#377b4c", "important");
      }
      actualizarBadge(saldoActual, ingTotal, egrTotal, ahrTotal);
    }
  }

  /* --- DESGLOSE Y LEYENDA PORCENTUAL EN REPORTES --- */
  function renderGastosBreakdown() {
    const legendContainer = document.getElementById("rep-donut-legend");
    const breakdownContainer = document.getElementById("rep-gastos-breakdown");
    if (!breakdownContainer && !legendContainer) return;

    const { ingTotal, egrTotal, ahrTotal, saldoInicial, porCobrarTotal } = currentTotals;
    const baseMonto = Math.max(0, saldoInicial);

    const legendCats = [
      { id: "base", label: "Base inicial", monto: baseMonto, color: "#8D6E63" },
      { id: "ingreso", label: "Entró", monto: Math.max(0, ingTotal), color: "#377b4c" },
      { id: "egreso", label: "Salió", monto: Math.max(0, egrTotal), color: "#C62828" },
      { id: "ahorro", label: "Ahorrado", monto: Math.max(0, ahrTotal), color: "#512615" },
      { id: "porcobrar", label: "Por cobrar", monto: Math.max(0, porCobrarTotal), color: "#F9A825" },
    ];
    const totalSum = legendCats.reduce((s, c) => s + c.monto, 0);

    if (legendContainer) {
      legendContainer.innerHTML = legendCats.map((cat) => {
        const pct = totalSum > 0 ? Math.round((cat.monto / totalSum) * 100) : 0;
        const isActive = activeRubro === cat.id;
        return `
          <div class="fin-legend-row ${isActive ? 'active-legend' : ''}" data-rubro="${cat.id}">
            <span class="fin-legend-dot" style="background:${cat.color};"></span>
            <span class="fin-legend-name">${cat.label}</span>
            <span class="fin-legend-pct">${pct}%</span>
          </div>
        `;
      }).join("");

      legendContainer.querySelector(".fin-base-edit-btn")?.addEventListener("click", (e) => {
        e.stopPropagation();
        openInversionModal();
      });

      legendContainer.querySelectorAll(".fin-legend-row[data-rubro]").forEach((row) => {
        row.addEventListener("click", () => {
          const r = row.dataset.rubro;
          if (r) seleccionarRubro(activeRubro === r ? "all" : r);
        });
      });
    }

    function openInversionModal() {
      let backdrop = document.getElementById("fin-inversion-backdrop");
      if (!backdrop) {
        backdrop = document.createElement("div");
        backdrop.id = "fin-inversion-backdrop";
        backdrop.className = "fin-inv-backdrop";
        backdrop.innerHTML = `
          <div class="fin-inv-modal" role="dialog" aria-modal="true" aria-labelledby="fin-inv-title">
            <h3 id="fin-inv-title" class="fin-inv-title">Inversión del proyecto</h3>
            <p class="fin-inv-sub">Este valor se usa como <strong>Base inicial</strong> en Reportes. Déjalo en 0 para usar el cálculo automático.</p>
            <div class="fin-inv-field">
              <input type="number" step="0.01" min="0" id="fin-inv-input" placeholder=" " />
              <label for="fin-inv-input">Inversión inicial (L)</label>
            </div>
            <div class="fin-inv-actions">
              <button type="button" class="fin-inv-btn-cancel" id="fin-inv-cancel">Cancelar</button>
              <button type="button" class="fin-inv-btn-save" id="fin-inv-save">Guardar</button>
            </div>
          </div>
        `;
        document.body.appendChild(backdrop);

        backdrop.addEventListener("click", (e) => {
          if (e.target === backdrop) backdrop.classList.remove("open");
        });
        backdrop.querySelector("#fin-inv-cancel")?.addEventListener("click", () => {
          backdrop.classList.remove("open");
        });
        backdrop.querySelector("#fin-inv-save")?.addEventListener("click", async () => {
          const inp = backdrop.querySelector("#fin-inv-input");
          const btn = backdrop.querySelector("#fin-inv-save");
          const rawVal = parseFloat(inp?.value || "0");
          const val = Number.isFinite(rawVal) && rawVal >= 0 ? Number(rawVal.toFixed(2)) : 0;
          if (btn) { btn.disabled = true; btn.textContent = "Guardando..."; }
          try {
            const { error } = await sb
              .from("site_settings")
              .upsert({ id: 1, inversion_proyecto: val, updated_at: new Date().toISOString() }, { onConflict: "id" });
            if (error) throw error;
            inversionProyecto = val;
            backdrop.classList.remove("open");
            showSnackbar("✓ Inversión del proyecto actualizada");
            await cargarDashboard();
          } catch (err) {
            console.error("Error guardando inversión:", err);
            showSnackbar("No se pudo guardar la inversión");
          } finally {
            if (btn) { btn.disabled = false; btn.textContent = "Guardar"; }
          }
        });
      }
      const inp = backdrop.querySelector("#fin-inv-input");
      if (inp) inp.value = inversionProyecto > 0 ? String(inversionProyecto) : "";
      backdrop.classList.add("open");
      setTimeout(() => inp?.focus(), 60);
    }

    if (breakdownContainer) {
      if (activeRubro === "base" && inversionDetalle.length > 0) {
        const maqGrp = inversionDetalle.find((g) => /maquinaria/i.test(g.grupo || "")) || inversionDetalle[0];
        const matGrp = inversionDetalle.find((g) => /material/i.test(g.grupo || "")) || inversionDetalle[1];
        const maqItems = (maqGrp?.items || [])
          .filter((it) => typeof it.precio === "number" && Number.isFinite(it.precio))
          .sort((a, b) => b.precio - a.precio);
        const matItems = matGrp?.items || [];
        const matSubtotal = matItems.reduce((s, it) => s + (typeof it.precio === "number" ? it.precio : 0), 0);
        const grandTotal = maqItems.reduce((s, it) => s + it.precio, 0) + matSubtotal;

        const invHtml = `
          <div class="fin-inv-clean-list">
            ${maqItems.map((it) => `
              <div class="fin-rep-bk-row">
                <span class="fin-rep-bk-name">${it.descripcion}</span>
                <span class="fin-rep-bk-val font-mono" style="color:#8D6E63;">L ${fmtSoloNum(it.precio)}</span>
              </div>
            `).join("")}
            ${matItems.length > 0 ? `
              <details class="fin-inv-clean-details">
                <summary class="fin-rep-bk-row fin-inv-summary" style="cursor:pointer;">
                  <span class="fin-rep-bk-name" style="display:flex;align-items:center;gap:4px;">
                    Materiales, mano de obra e instalación
                    <span class="material-symbols-outlined fin-inv-chevron" style="font-size:16px;color:#8D6E63;">expand_more</span>
                  </span>
                  <span class="fin-rep-bk-val font-mono" style="color:#8D6E63;">L ${fmtSoloNum(matSubtotal)}</span>
                </summary>
                <div style="padding-left:14px;">
                  ${matItems.map((it) => {
                    const hasPrice = typeof it.precio === "number" && Number.isFinite(it.precio);
                    return `
                      <div class="fin-rep-bk-row">
                        <span class="fin-rep-bk-name" style="font-size:12px;color:#6B6B6B;">${it.descripcion}</span>
                        <span class="fin-rep-bk-val ${hasPrice ? "font-mono" : ""}" style="font-size:12px;color:#8D6E63;${hasPrice ? "" : "font-style:italic;"}">
                          ${hasPrice ? `L ${fmtSoloNum(it.precio)}` : "Por definir"}
                        </span>
                      </div>
                    `;
                  }).join("")}
                </div>
              </details>
            ` : ""}
            <div class="fin-rep-bk-row" style="border-bottom:none;padding-top:10px;">
              <span class="fin-rep-bk-name" style="font-weight:700;color:#512615;">Total de inversión (definido)</span>
              <span class="fin-rep-bk-val font-mono" style="font-weight:700;color:#2E7D32;">L ${fmtSoloNum(grandTotal)}</span>
            </div>
            <p style="margin:6px 0 0;font-size:11.5px;color:#6B6B6B;">Las bolsas de empacado y de tostado valen L 2.00 cada una.</p>
          </div>
        `;
        breakdownContainer.innerHTML = invHtml;
        return;
      }

      const egresosPorCat = {};
      movimientos
        .filter((r) => r.tipo === "egreso")
        .forEach((r) => {
          const cat = r.categoria || "Otros";
          egresosPorCat[cat] = (egresosPorCat[cat] || 0) + Number(r.monto);
        });
      const catEntries = Object.entries(egresosPorCat).sort((a, b) => b[1] - a[1]);

      const rows = [
        { id: "ingreso", label: "Entró (Ingresos)", monto: ingTotal, color: "#377b4c" },
        { id: "egreso", label: "Salió (Egresos)", monto: egrTotal, color: "#C62828" },
        { id: "ahorro", label: "Ahorrado", monto: ahrTotal, color: "#512615" },
        { id: "porcobrar", label: "Por cobrar", monto: porCobrarTotal, color: "#B26A00" },
      ];

      let html = rows.map((row) => `
        <div class="fin-rep-bk-row" data-rubro="${row.id}">
          <span class="fin-rep-bk-name">${row.label}</span>
          <span class="fin-rep-bk-val font-mono" style="color:${row.color};">L ${fmtSoloNum(row.monto)}</span>
        </div>
      `).join("");

      if (catEntries.length > 0) {
        html += `<div class="fin-grupo-header" style="margin-top:10px;">Gastos por categoría</div>`;
        html += catEntries.map(([cat, total]) => `
          <div class="fin-rep-bk-row" data-rubro="egreso">
            <span class="fin-rep-bk-name">${cat}</span>
            <span class="fin-rep-bk-val font-mono" style="color:#C62828;">L ${fmtSoloNum(total)}</span>
          </div>
        `).join("");
      }

      breakdownContainer.innerHTML = html;
      breakdownContainer.querySelectorAll(".fin-rep-bk-row[data-rubro]").forEach((row) => {
        row.addEventListener("click", () => {
          const r = row.dataset.rubro;
          if (r) seleccionarRubro(activeRubro === r ? "all" : r);
        });
      });
    }
  }

  function seleccionarRubro(rubro) {
    activeRubro = rubro;
    actualizarActivePill();
    actualizarCentroDona();
    renderDonut360();
    renderGastosBreakdown();

    // Sincronizar tarjetas del carrusel de Reportes
    document.querySelectorAll(".fin-rep-summary-card[data-rubro]").forEach((card) => {
      card.classList.toggle("is-active", card.dataset.rubro === rubro);
    });

    // Sincronizar con los chips de filtro del historial
    if (rubro === "ingreso" || rubro === "all_ingresos") filtro = "ingreso";
    else if (rubro === "egreso") filtro = "egreso";
    else if (rubro === "ahorro") filtro = "ahorro";
    else filtro = "ambos";

    els.filterChips().forEach((chip) => {
      chip.classList.toggle("active", chip.dataset.filter === filtro);
    });

    pagina = 1;
    const sourceList = rubro === "all_ingresos"
      ? allMovimientos.filter((r) => r.tipo === "ingreso")
      : movimientos;
    renderHistorial(sourceList);
  }

  /* ============================================================
     1.B CONMUTADOR DE VISTA Y BOTTOM SHEETS REPORTES / MOVIMIENTOS
     ============================================================ */
  function updateFinNavActive(activeId) {
    const navItems = document.querySelectorAll("#fin-bottom-nav .fin-nav-item");
    navItems.forEach(item => {
      if (item.id === activeId) {
        item.classList.add("active");
      } else {
        item.classList.remove("active");
      }
    });
  }

  function syncDesktopLayoutState() {
    const isDesktop = window.innerWidth >= 769;
    const repSheet = document.getElementById("fin-reportes-sheet");
    const movSheet = document.getElementById("fin-movimientos-sheet");

    if (isDesktop) {
      document.body.removeAttribute("data-desktop-view");
      repSheet?.setAttribute("aria-hidden", "false");
      movSheet?.setAttribute("aria-hidden", "false");
      if (chartInstance) {
        if (chartInstance.options?.plugins?.legend) {
          chartInstance.options.plugins.legend.display = false;
        }
        chartInstance.resize();
        chartInstance.update("none");
      }
    } else {
      if (repSheet) {
        repSheet.setAttribute("aria-hidden", repSheet.classList.contains("active") ? "false" : "true");
      }
      movSheet?.setAttribute("aria-hidden", "false");
      if (chartInstance && chartInstance.options?.plugins?.legend) {
        chartInstance.options.plugins.legend.display = true;
        chartInstance.update("none");
      }
    }
  }

  function setFinView(viewName) {
    if (window.innerWidth >= 769) {
      syncDesktopLayoutState();
      if (viewName === "nuevo") {
        openRegistrarSheet();
      }
      return;
    }

    if (viewName === "resumen") {
      closeReportesSheet(true);
      closeMovimientosSheet(true);
      closeRegistrarSheet();
      updateFinNavActive("fin-nav-resumen");
    } else if (viewName === "reportes") {
      openReportesSheet();
    } else if (viewName === "movimientos") {
      openMovimientosSheet();
    } else if (viewName === "nuevo") {
      window.location.href = "/pages/admin/finanzas/registrar.html";
    }
  }

  function openReportesSheet() {
    if (window.innerWidth >= 769) {
      syncDesktopLayoutState();
      return;
    }
    closeMovimientosSheet(true);
    const backdrop = document.getElementById("fin-reportes-backdrop");
    const sheet = document.getElementById("fin-reportes-sheet");
    if (!sheet) return;
    backdrop?.classList.add("active");
    sheet.classList.add("active");
    sheet.setAttribute("aria-hidden", "false");
    document.body.style.overflow = "hidden";
    updateFinNavActive("fin-nav-reportes");
    if (chartInstance) {
      setTimeout(() => chartInstance.resize(), 80);
    }
  }

  function closeReportesSheet(silentNav = false) {
    if (window.innerWidth >= 769) {
      if (!silentNav) setFinView("resumen");
      return;
    }
    const backdrop = document.getElementById("fin-reportes-backdrop");
    const sheet = document.getElementById("fin-reportes-sheet");
    if (!sheet) return;
    backdrop?.classList.remove("active");
    sheet.classList.remove("active");
    sheet.setAttribute("aria-hidden", "true");
    restoreBodyOverflowIfIdle();
    if (!silentNav) {
      const isMovOpen = document.getElementById("fin-movimientos-sheet")?.classList.contains("active");
      if (!isMovOpen) {
        updateFinNavActive("fin-nav-resumen");
      }
    }
  }

  function openMovimientosSheet() {
    if (window.innerWidth >= 769) {
      syncDesktopLayoutState();
      return;
    }
    closeReportesSheet(true);
    closeRegistrarSheet();
    document.getElementById("fin-movimientos-sheet")?.scrollIntoView({ behavior: "smooth", block: "start" });
    updateFinNavActive("fin-nav-resumen");
  }

  function closeMovimientosSheet(silentNav = false) {
    if (window.innerWidth >= 769) {
      if (!silentNav) setFinView("resumen");
      return;
    }
    const backdrop = document.getElementById("fin-movimientos-backdrop");
    const sheet = document.getElementById("fin-movimientos-sheet");
    backdrop?.classList.remove("active");
    sheet?.classList.remove("active");
    sheet?.setAttribute("aria-hidden", "false");
    restoreBodyOverflowIfIdle();
    if (!silentNav) {
      const isRepOpen = document.getElementById("fin-reportes-sheet")?.classList.contains("active");
      if (!isRepOpen) {
        updateFinNavActive("fin-nav-resumen");
      }
    }
  }

  function setupViewToggle() {
    const btnDonut = document.getElementById("view-btn-donut");
    const btnBar = document.getElementById("view-btn-bar");
    const viewDonut = document.getElementById("fin-donut-view");
    const viewBar = document.getElementById("fin-barchart-view");
    const hintEl = document.getElementById("rep-chart-hint");

    // Botones originales / Triggers
    document.getElementById("btn-open-reportes")?.addEventListener("click", openReportesSheet);
    document.getElementById("btn-close-reportes")?.addEventListener("click", () => closeReportesSheet(false));
    document.getElementById("fin-reportes-backdrop")?.addEventListener("click", () => closeReportesSheet(false));

    bindSheetDragToClose(
      document.getElementById("fin-reportes-sheet"),
      document.getElementById("reportes-sheet-drag-zone"),
      "#btn-close-reportes",
      () => closeReportesSheet(false)
    );

    document.getElementById("btn-open-movimientos")?.addEventListener("click", openMovimientosSheet);
    document.getElementById("btn-close-movimientos")?.addEventListener("click", () => closeMovimientosSheet(false));
    document.getElementById("fin-movimientos-backdrop")?.addEventListener("click", () => closeMovimientosSheet(false));

    // Barra de Navegación Material 3 (Resumen, Reportes, Movimientos, Nuevo)
    document.getElementById("fin-nav-resumen")?.addEventListener("click", () => {
      setFinView("resumen");
    });

    document.getElementById("fin-nav-reportes")?.addEventListener("click", () => {
      setFinView("reportes");
    });

    document.getElementById("fin-nav-movimientos")?.addEventListener("click", () => {
      setFinView("movimientos");
    });

    document.getElementById("fin-nav-nuevo")?.addEventListener("click", (e) => {
      if (window.innerWidth >= 769) {
        e.preventDefault();
        setFinView("nuevo");
      }
    });

    if (btnDonut && btnBar) {
      const repSummaryGrid = document.querySelector("#fin-reportes-sheet .fin-rep-summary-grid");
      const syncSummaryGridVisibility = () => {
        if (!repSummaryGrid) return;
        const isBarActive = btnBar.classList.contains("active");
        repSummaryGrid.style.display = isBarActive ? "none" : "flex";
      };
      syncSummaryGridVisibility();

      btnDonut.addEventListener("click", () => {
        btnDonut.classList.add("active");
        btnBar.classList.remove("active");
        if (viewDonut) viewDonut.style.display = "flex";
        if (viewBar) viewBar.style.display = "none";
        if (hintEl) hintEl.textContent = "Toca un rubro para filtrar";
        syncSummaryGridVisibility();
        renderDonut360();
        renderGastosBreakdown();
      });

      btnBar.addEventListener("click", () => {
        btnBar.classList.add("active");
        btnDonut.classList.remove("active");
        if (viewDonut) viewDonut.style.display = "none";
        if (viewBar) viewBar.style.display = "block";
        if (hintEl) hintEl.textContent = "Toca una barra para ver el detalle";
        syncSummaryGridVisibility();
        renderChart(movimientos);
        if (chartInstance) {
          setTimeout(() => chartInstance.resize(), 60);
        }
      });
    }

    // Botón limpiar de la píldora superior
    document.getElementById("active-pill-clear")?.addEventListener("click", () => {
      seleccionarRubro("all");
    });

    // Click en el centro de la Dona 360 para volver a "Ambos"
    document.getElementById("fin-donut-center")?.addEventListener("click", () => {
      seleccionarRubro("all");
    });

    // Clicks en las tarjetas KPI
    const heroTop = document.querySelector(".fin-balance-hero-top");
    if (heroTop) {
      heroTop.style.cursor = "pointer";
      heroTop.addEventListener("click", () => {
        seleccionarRubro(activeRubro === "all_ingresos" ? "all" : "all_ingresos");
      });
    }

    $$(".fin-kpi-card").forEach((card) => {
      card.addEventListener("click", () => {
        const r = card.dataset.rubro;
        seleccionarRubro(activeRubro === r ? "all" : r);
      });
    });

    $$(".fin-rep-summary-card[data-rubro]").forEach((card) => {
      card.addEventListener("click", () => {
        const r = card.dataset.rubro;
        if (!r) return;
        // Al tocar cualquier tarjeta del resumen, cambiar también a la vista de dona (Gastos)
        const btnDonut = document.getElementById("view-btn-donut");
        if (btnDonut && !btnDonut.classList.contains("active")) btnDonut.click();
        seleccionarRubro(r === "all" ? "all" : (activeRubro === r ? "all" : r));
      });
    });
  }

  /* --- GRÁFICA DE BARRAS (HTML/CSS PURO — ESTILO MODERNO REFERENCIA) --- */
  let chartInstance = null;

  function renderChart(data) {
    const canvas = els.chartCanvas();
    const chartWrap = canvas?.parentElement;
    if (!chartWrap) return;

    const hintEl = document.getElementById("rep-chart-hint");
    const btnBar = document.getElementById("view-btn-bar");
    if (chartInstance) {
      try { chartInstance.destroy(); } catch (_) {}
      chartInstance = null;
    }
    if (canvas) canvas.style.display = "none";

    let labels = [];
    let ingData = [];
    let egrData = [];
    let pcData = [];
    let bucketMovs = [];
    let bucketPCs = [];

    const barBreakdownEl = document.getElementById("rep-bar-breakdown");
    if (barBreakdownEl) barBreakdownEl.innerHTML = "";

    const rangoActual = getRangoFechas(periodo, periodoOffset);
    const startKeyPC = rangoActual.desde;
    const endKeyPCExcl = rangoActual.hasta;
    const pcPeriodoItems = (porCobrarItems || []).filter((o) => {
      if (!o?.created_at) return false;
      const k = fmtDate(new Date(o.created_at));
      return k >= startKeyPC && k < endKeyPCExcl;
    });

    const movList = Array.isArray(data) ? data : [];

    if (periodo === "dia") {
      // En Día mostrar únicamente las horas con movimiento o pedido (compacto y legible)
      const activeHours = new Set();
      movList.forEach((r) => activeHours.add(parseInt((r.hora || "00:00").split(":")[0], 10) || 0));
      pcPeriodoItems.forEach((o) => activeHours.add(new Date(o.created_at).getHours()));
      const sortedHours = Array.from(activeHours).sort((a, b) => a - b);
      sortedHours.forEach((hh) => {
        const ampm = hh >= 12 ? "PM" : "AM";
        const h12 = hh % 12 || 12;
        labels.push(`${h12} ${ampm}`);
        const items = movList.filter((r) => (parseInt((r.hora || "00:00").split(":")[0], 10) || 0) === hh);
        const pcs = pcPeriodoItems.filter((o) => new Date(o.created_at).getHours() === hh);
        bucketMovs.push(items);
        bucketPCs.push(pcs);
        ingData.push(items.filter((r) => r.tipo === "ingreso").reduce((s, r) => s + Number(r.monto || 0), 0));
        egrData.push(items.filter((r) => r.tipo === "egreso").reduce((s, r) => s + Number(r.monto || 0), 0));
        pcData.push(pcs.reduce((s, o) => s + Number(o.total || 0), 0));
      });
    } else if (periodo === "semana") {
      const diasSemana = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"];
      labels = diasSemana;
      diasSemana.forEach((_, i) => {
        const dayIdx = (i + 1) % 7;
        const items = movList.filter((r) => new Date(`${r.fecha}T12:00:00`).getDay() === dayIdx);
        const pcs = pcPeriodoItems.filter((o) => new Date(o.created_at).getDay() === dayIdx);
        bucketMovs.push(items);
        bucketPCs.push(pcs);
        ingData.push(items.filter((r) => r.tipo === "ingreso").reduce((s, r) => s + Number(r.monto || 0), 0));
        egrData.push(items.filter((r) => r.tipo === "egreso").reduce((s, r) => s + Number(r.monto || 0), 0));
        pcData.push(pcs.reduce((s, o) => s + Number(o.total || 0), 0));
      });
    } else {
      labels = ["Sem 1", "Sem 2", "Sem 3", "Sem 4"];
      labels.forEach((_, i) => {
        const weekStart = i * 7 + 1;
        const weekEnd = i === 3 ? 32 : weekStart + 7;
        const items = movList.filter((r) => {
          const d = new Date(`${r.fecha}T12:00:00`).getDate();
          return d >= weekStart && d < weekEnd;
        });
        const pcs = pcPeriodoItems.filter((o) => {
          const d = new Date(o.created_at).getDate();
          return d >= weekStart && d < weekEnd;
        });
        bucketMovs.push(items);
        bucketPCs.push(pcs);
        ingData.push(items.filter((r) => r.tipo === "ingreso").reduce((s, r) => s + Number(r.monto || 0), 0));
        egrData.push(items.filter((r) => r.tipo === "egreso").reduce((s, r) => s + Number(r.monto || 0), 0));
        pcData.push(pcs.reduce((s, o) => s + Number(o.total || 0), 0));
      });
    }

    const oldCustom = chartWrap.querySelector(".cortero-bars-root");
    if (oldCustom) oldCustom.remove();
    const oldEmpty = chartWrap.querySelector(".fin-chart-empty-msg");
    if (oldEmpty) oldEmpty.remove();

    const maxAll = Math.max(0, ...ingData, ...egrData, ...pcData);
    if (maxAll <= 0) {
      if (hintEl && (!btnBar || btnBar.classList.contains("active"))) {
        hintEl.textContent = "Sin movimientos en este período";
      }
      const emptyMsg = document.createElement("div");
      emptyMsg.className = "fin-chart-empty-msg";
      emptyMsg.style.cssText = "height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;color:#8D6E63;font-family:Poppins,sans-serif;font-size:13px;font-weight:500;";
      emptyMsg.innerHTML = `<span class="material-symbols-outlined" style="font-size:34px;opacity:0.45;">bar_chart</span><span>Sin movimientos para graficar</span>`;
      chartWrap.appendChild(emptyMsg);
      return;
    }

    if (hintEl && (!btnBar || btnBar.classList.contains("active"))) {
      hintEl.textContent = "Toca una barra para ver el detalle";
    }

    const hasAnyIng = ingData.some((v) => v > 0);
    const hasAnyEgr = egrData.some((v) => v > 0);
    const hasAnyPC = pcData.some((v) => v > 0);
    const fmtShort = (v) => `L ${v >= 1000 ? Math.round(v).toLocaleString("en-US") : v.toFixed(0)}`;

    const root = document.createElement("div");
    root.className = "cortero-bars-root";

    const groupsHtml = labels.map((lbl, idx) => {
      const ing = ingData[idx] || 0;
      const egr = egrData[idx] || 0;
      const pc = pcData[idx] || 0;
      const bars = [];
      if (ing > 0) bars.push({ type: "ing", val: ing, pct: Math.max(12, Math.round((ing / maxAll) * 100)) });
      if (egr > 0) bars.push({ type: "egr", val: egr, pct: Math.max(12, Math.round((egr / maxAll) * 100)) });
      if (pc > 0) bars.push({ type: "pc", val: pc, pct: Math.max(12, Math.round((pc / maxAll) * 100)) });
      const hasBar = bars.length > 0;

      const barsHtml = hasBar
        ? bars.map((b) => `
            <div class="cortero-bar-col is-${b.type}">
              <span class="cortero-bar-val">${fmtShort(b.val)}</span>
              <span class="cortero-bar-stem"></span>
              <div class="cortero-bar-body" style="height:${b.pct}%;">
                <span class="cortero-bar-cap"></span>
              </div>
            </div>
          `).join("")
        : `<div class="cortero-bar-col is-empty"><div class="cortero-bar-ghost"></div></div>`;

      return `
        <button type="button" class="cortero-bar-group ${hasBar ? "has-data" : ""}" data-idx="${idx}">
          <div class="cortero-bar-stage">${barsHtml}</div>
          <span class="cortero-bar-label ${hasBar ? "is-bold" : ""}">${lbl}</span>
        </button>
      `;
    }).join("");

    const legendItems = [];
    if (hasAnyIng) legendItems.push(`<span class="cortero-leg-item"><i style="background:#2E7D32;"></i>Entró</span>`);
    if (hasAnyEgr) legendItems.push(`<span class="cortero-leg-item"><i style="background:#C62828;"></i>Salió</span>`);
    if (hasAnyPC) legendItems.push(`<span class="cortero-leg-item"><i style="background:#F9A825;"></i>Por cobrar</span>`);

    root.innerHTML = `
      <div class="cortero-bars-grid">${groupsHtml}</div>
      <div class="cortero-bars-legend">${legendItems.join("")}</div>
    `;

    const statusLabels = {
      pending: "Pendiente",
      confirmed: "Confirmado",
      preparing: "Preparando",
      shipped: "Enviado",
      delivered: "Entregado"
    };

    let selectedIdx = null;

    function renderBarBreakdown(idx) {
      if (!barBreakdownEl) return;
      if (idx === null) {
        barBreakdownEl.innerHTML = "";
        return;
      }
      const movs = bucketMovs[idx] || [];
      const pcs = bucketPCs[idx] || [];
      const ingresos = movs.filter((m) => m.tipo === "ingreso");
      const egresos = movs.filter((m) => m.tipo === "egreso");

      if (!ingresos.length && !egresos.length && !pcs.length) {
        barBreakdownEl.innerHTML = `
          <div class="fin-grupo-header">${labels[idx]}</div>
          <div class="fin-rep-bk-row" style="cursor:default;">
            <span class="fin-rep-bk-name" style="color:#6B6B6B;">Sin movimientos en este período</span>
          </div>
        `;
        return;
      }

      const fmtSubFecha = (iso) => {
        if (!iso) return "";
        const d = new Date(iso.length === 10 ? `${iso}T12:00:00` : iso);
        if (isNaN(d.getTime())) return iso;
        return d.toLocaleDateString("es-HN", { day: "numeric", month: "short" });
      };

      let html = "";

      if (ingresos.length) {
        html += `<div class="fin-grupo-header" style="color:#2E7D32;">${labels[idx]} · Entró (${ingresos.length})</div>`;
        html += ingresos.map((m, mi) => {
          const rawTitle = m.concepto || m.descripcion || m.categoria || "Ingreso";
          const title = typeof formatMovimientoTitulo === "function" ? formatMovimientoTitulo(rawTitle) : rawTitle;
          const catLabel = typeof formatMovimientoTitulo === "function" ? formatMovimientoTitulo(m.categoria || "") : (m.categoria || "");
          const metaParts = [fmtSubFecha(m.fecha), catLabel].filter(Boolean);
          return `
            <div class="fin-rep-bk-row" data-bar-kind="ing" data-bar-i="${mi}" style="cursor:pointer;">
              <div style="display:flex;flex-direction:column;gap:2px;min-width:0;flex:1;">
                <span class="fin-rep-bk-name" style="font-weight:600;color:#2B2B2B;">${title}</span>
                <span style="font-size:11.5px;color:#6B6B6B;">${metaParts.join(" · ")}</span>
              </div>
              <span class="fin-rep-bk-val font-mono" style="color:#2E7D32;">+ L ${fmtSoloNum(Number(m.monto || 0))}</span>
            </div>
          `;
        }).join("");
      }

      if (egresos.length) {
        html += `<div class="fin-grupo-header" style="color:#C62828;${ingresos.length ? "margin-top:10px;" : ""}">${labels[idx]} · Salió (${egresos.length})</div>`;
        html += egresos.map((m, mi) => {
          const rawTitle = m.concepto || m.descripcion || m.categoria || "Egreso";
          const title = typeof formatMovimientoTitulo === "function" ? formatMovimientoTitulo(rawTitle) : rawTitle;
          const catLabel = typeof formatMovimientoTitulo === "function" ? formatMovimientoTitulo(m.categoria || "") : (m.categoria || "");
          const metaParts = [fmtSubFecha(m.fecha), catLabel].filter(Boolean);
          return `
            <div class="fin-rep-bk-row" data-bar-kind="egr" data-bar-i="${mi}" style="cursor:pointer;">
              <div style="display:flex;flex-direction:column;gap:2px;min-width:0;flex:1;">
                <span class="fin-rep-bk-name" style="font-weight:600;color:#2B2B2B;">${title}</span>
                <span style="font-size:11.5px;color:#6B6B6B;">${metaParts.join(" · ")}</span>
              </div>
              <span class="fin-rep-bk-val font-mono" style="color:#C62828;">- L ${fmtSoloNum(Number(m.monto || 0))}</span>
            </div>
          `;
        }).join("");
      }

      if (pcs.length) {
        html += `<div class="fin-grupo-header" style="color:#B26A00;${(ingresos.length || egresos.length) ? "margin-top:10px;" : ""}">${labels[idx]} · Por cobrar (${pcs.length})</div>`;
        html += pcs.map((o, pi) => {
          const payLabel = o.payment_method === "bank_transfer" ? "Transferencia" : "Contra entrega";
          const stLabel = statusLabels[o.status] || o.status || "Pendiente";
          const metaParts = [fmtSubFecha(o.created_at), stLabel, payLabel].filter(Boolean);
          return `
            <div class="fin-rep-bk-row" data-bar-kind="pc" data-bar-i="${pi}" style="cursor:pointer;">
              <div style="display:flex;flex-direction:column;gap:2px;min-width:0;flex:1;">
                <span class="fin-rep-bk-name" style="font-weight:600;color:#2B2B2B;">Pedido #${o.order_number || "—"}</span>
                <span style="font-size:11.5px;color:#6B6B6B;">${metaParts.join(" · ")}</span>
              </div>
              <span class="fin-rep-bk-val font-mono" style="color:#B26A00;">L ${fmtSoloNum(Number(o.total || 0))}</span>
            </div>
          `;
        }).join("");
      }

      barBreakdownEl.innerHTML = html;

      barBreakdownEl.querySelectorAll(".fin-rep-bk-row[data-bar-kind]").forEach((row) => {
        row.addEventListener("click", () => {
          const kind = row.dataset.barKind;
          const i = Number(row.dataset.barI);
          if (kind === "ing" && ingresos[i]) {
            openMovementBottomSheet(ingresos[i]);
          } else if (kind === "egr" && egresos[i]) {
            openMovementBottomSheet(egresos[i]);
          } else if (kind === "pc" && pcs[i]) {
            const o = pcs[i];
            const created = o.created_at ? new Date(o.created_at) : new Date();
            const pad = (n) => String(n).padStart(2, "0");
            const fechaLocal = `${created.getFullYear()}-${pad(created.getMonth() + 1)}-${pad(created.getDate())}`;
            const horaLocal = `${pad(created.getHours())}:${pad(created.getMinutes())}:${pad(created.getSeconds())}`;
            const payLabel = o.payment_method === "bank_transfer" ? "Transferencia bancaria" : "Pago contra entrega";
            const statusLabel = statusLabels[o.status] || o.status || "Pendiente";
            openMovementBottomSheet({
              id: o.id,
              order_id: o.id,
              isPorCobrar: true,
              tipo: "ingreso",
              categoria: `Pedido #${o.order_number || ""}`,
              concepto: `Pedido #${o.order_number || ""}`,
              notas: o.order_notes || `Estado: ${statusLabel}`,
              monto: Number(o.total || 0),
              fecha: fechaLocal,
              hora: horaLocal,
              metodo_pago: payLabel
            });
          }
        });
      });
    }

    root.querySelectorAll(".cortero-bar-group").forEach((btn) => {
      btn.addEventListener("click", () => {
        const idx = Number(btn.dataset.idx);
        const toggleOff = selectedIdx === idx;
        selectedIdx = toggleOff ? null : idx;

        root.querySelectorAll(".cortero-bar-group").forEach((b) => {
          b.classList.toggle("is-selected", !toggleOff && Number(b.dataset.idx) === idx);
        });

        renderBarBreakdown(selectedIdx);
      });
    });

    chartWrap.appendChild(root);
  }

  /* --- HISTORIAL Y RENDER DE MOVIMIENTOS --- */
  function renderHistorial(data) {
    const container = els.historial();
    if (!container) return;

    if (activeRubro === "porcobrar") {
      const footerEl = document.getElementById("fin-history-footer");
      if (footerEl) footerEl.style.display = "none";

      const statusLabels = {
        pending: "Pendiente",
        confirmed: "Confirmado",
        preparing: "Preparando",
        shipped: "Enviado",
        delivered: "Entregado"
      };
      const q = busqueda.trim().toLowerCase();
      let items = porCobrarItems;
      if (q) {
        const numQ = parseFloat(q.replace(/[^0-9.,]/g, "").replace(/,/g, ""));
        items = items.filter((o) => {
          const payLabel = o.payment_method === "bank_transfer" ? "transferencia" : "contra entrega";
          const statusLabel = (statusLabels[o.status] || o.status || "").toLowerCase();
          if (String(o.order_number || "").toLowerCase().includes(q)) return true;
          if ((o.payment_method || "").toLowerCase().includes(q) || payLabel.includes(q)) return true;
          if ((o.status || "").toLowerCase().includes(q) || statusLabel.includes(q)) return true;
          if (!isNaN(numQ) && Number(o.total) === numQ) return true;
          return false;
        });
      }

      if (items.length === 0) {
        container.innerHTML = `
          <div class="fin-empty">
            <span class="material-symbols-outlined">schedule</span>
            <div class="fin-empty-title">${q ? "Sin resultados de búsqueda" : "Sin cobros pendientes"}</div>
            <div class="fin-empty-desc">${q ? "Intentá con otros términos" : "No hay pedidos pendientes de pago"}</div>
          </div>`;
        return;
      }

      let html = `<div class="fin-grupo-header">Pedidos por cobrar</div>`;
      items.forEach((o, idx) => {
        const payLabel = o.payment_method === "bank_transfer" ? "Transferencia" : "Contra entrega";
        const statusLabel = statusLabels[o.status] || o.status || "Pendiente";
        html += `
          <div class="fin-item" data-order-id="${o.id || ""}" data-order-number="${o.order_number || ""}" style="cursor:pointer;">
            <div class="fin-item-leading" style="background: rgba(249, 168, 37, 0.14); color: #F9A825;">
              <span class="material-symbols-outlined">schedule</span>
            </div>
            <div class="fin-item-body">
              <div class="fin-item-head">
                <div class="fin-item-concept">Pedido #${o.order_number || ""}</div>
                <div class="fin-item-trailing">
                  ${fmtMontoHTML(o.total, "", "#B26A00")}
                </div>
              </div>
              <div class="fin-item-categoria">${payLabel} · ${statusLabel}</div>
            </div>
            <span class="material-symbols-outlined fin-item-chevron">chevron_right</span>
          </div>`;
        if (idx < items.length - 1) {
          html += `<div class="fin-item-divider"></div>`;
        }
      });
      container.innerHTML = html;

    container.querySelectorAll(".fm-acc-header").forEach((hdr) => {
      hdr.addEventListener("click", (e) => {
        e.stopPropagation();
        const card = hdr.closest(".fm-acc-card");
        const body = card?.querySelector(".fm-acc-body");
        const chev = card?.querySelector(".fm-acc-chev");
        if (!body) return;
        const isOpen = body.style.display === "flex";
        body.style.display = isOpen ? "none" : "flex";
        if (chev) chev.style.transform = isOpen ? "rotate(0deg)" : "rotate(180deg)";
      });
    });

      container.querySelectorAll(".fin-item[data-order-id]").forEach((el) => {
        el.addEventListener("click", () => {
          const orderId = el.dataset.orderId;
          const orderNum = el.dataset.orderNumber;
          const o = items.find(
            (ord) =>
              (orderId && String(ord.id) === String(orderId)) ||
              (orderNum && String(ord.order_number) === String(orderNum))
          );
          if (!o) return;

          const created = o.created_at ? new Date(o.created_at) : new Date();
          const pad = (n) => String(n).padStart(2, "0");
          const fechaLocal = `${created.getFullYear()}-${pad(created.getMonth() + 1)}-${pad(created.getDate())}`;
          const horaLocal = `${pad(created.getHours())}:${pad(created.getMinutes())}:${pad(created.getSeconds())}`;
          const payLabel = o.payment_method === "bank_transfer" ? "Transferencia bancaria" : "Pago contra entrega";
          const statusLabel = statusLabels[o.status] || o.status || "Pendiente";

          openMovementBottomSheet({
            id: o.id,
            order_id: o.id,
            isPorCobrar: true,
            tipo: "ingreso",
            categoria: `Pedido #${o.order_number || ""}`,
            concepto: `Pedido #${o.order_number || ""}`,
            notas: o.order_notes || `Estado: ${statusLabel}`,
            monto: Number(o.total || 0),
            fecha: fechaLocal,
            hora: horaLocal,
            metodo_pago: payLabel
          });
        });
      });
      return;
    }

    let filtered = data;
    if (filtro === "ingreso") filtered = data.filter((r) => r.tipo === "ingreso");
    else if (filtro === "egreso") filtered = data.filter((r) => r.tipo === "egreso");
    else if (filtro === "ahorro") filtered = data.filter((r) => r.tipo === "ahorro");
    else if (filtro === "prestamo") filtered = data.filter((r) => r.tipo === "prestamo");

    const q = busqueda.trim().toLowerCase();
    if (q) {
      const numQ = parseFloat(q.replace(/[^0-9.,]/g, "").replace(/,/g, ""));
      filtered = filtered.filter((r) => {
        if ((r.categoria || "").toLowerCase().includes(q)) return true;
        if ((r.notas || r.concepto || "").toLowerCase().includes(q)) return true;
        if (!isNaN(numQ) && Number(r.monto) === numQ) return true;
        return false;
      });
    }

    const total = filtered.length;
    const totalPaginas = Math.max(1, Math.ceil(total / REGS_POR_PAGINA));
    if (pagina > totalPaginas) pagina = totalPaginas;

    const showAll = verTodoMovs || window.innerWidth <= 768;
    const start = showAll ? 0 : (pagina - 1) * REGS_POR_PAGINA;
    const pageItems = showAll ? filtered : filtered.slice(start, start + REGS_POR_PAGINA);

    const footerEl = document.getElementById("fin-history-footer");
    const info = document.getElementById("fin-pagination-info");
    const prevBtn = document.getElementById("pag-prev");
    const nextBtn = document.getElementById("pag-next");
    if (footerEl) {
      footerEl.style.display = (verTodoMovs || total <= REGS_POR_PAGINA) && total === 0 ? "none" : "flex";
    }
    if (info) {
      if (total === 0) {
        info.textContent = "Sin resultados";
      } else if (verTodoMovs) {
        info.textContent = `Mostrando ${total} registros`;
      } else {
        const end = Math.min(start + REGS_POR_PAGINA, total);
        info.textContent = `Mostrando ${start + 1}–${end} de ${total} registros`;
      }
    }
    if (prevBtn) prevBtn.disabled = verTodoMovs || pagina <= 1;
    if (nextBtn) nextBtn.disabled = verTodoMovs || pagina >= totalPaginas;

    if (pageItems.length === 0) {
      container.innerHTML = `
        <div class="fin-empty">
          <span class="material-symbols-outlined">receipt_long</span>
          <div class="fin-empty-title">${q ? "Sin resultados de búsqueda" : "Sin movimientos en este período"}</div>
          <div class="fin-empty-desc">${q ? "Intentá con otros términos" : "Registrá tu primer movimiento con el botón +"}</div>
        </div>`;
      return;
    }

    const grupos = agruparPorPeriodo(pageItems, periodo);
    let html = "";

    Object.keys(grupos).forEach((key) => {
      html += `<div class="fin-grupo-header">${key}</div>`;
      grupos[key].forEach((item, idx) => {
        const fmMeta = (() => {
          const raw = String(item.notas || "");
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
              cleanNotas = (raw.slice(0, startIdx) + raw.slice(closeBracket));
            }
          }
          cleanNotas = cleanNotas.replace(/\[fm_ref:[^\]]+\]/g, "").trim();
          return { meta, cleanNotas };
        })();

        const fmtLatasF = (val) => {
          const n = Number(val) || 0;
          const whole = Math.floor(n);
          const frac = Math.round((n - whole) * 4) / 4;
          const sym = frac === 0.25 ? "¼" : frac === 0.5 ? "½" : frac === 0.75 ? "¾" : "";
          if (whole === 0 && sym) return sym;
          return sym ? `${whole} ${sym}` : String(whole);
        };

        const fmtLShort = (n) => {
          const num = Number(n) || 0;
          return Math.abs(num - Math.round(num)) < 0.005
            ? Math.round(num).toLocaleString("en-US")
            : num.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
        };

        if (fmMeta.meta && Array.isArray(fmMeta.meta.items) && fmMeta.meta.items.length > 0) {
          const m = fmMeta.meta;
          const semanaTxt = String(m.semana || "Cosecha")
            .replace(/^Sem\.\s*/i, "Semana ")
            .replace(/–/g, " – ");
          const fd = item.fecha ? new Date(`${item.fecha}T12:00:00`) : null;
          const fechaCorta = fd && !Number.isNaN(fd.getTime())
            ? fd.toLocaleDateString("es-HN", { day: "numeric", month: "short" }).replace(".", "")
            : (item.fecha || "");
          const loteTxt = m.lote ? ` · Lote ${m.lote}` : "";
          const subItemsHtml = m.items.map((it) => {
            const lNum = Number(it.latas) || 0;
            const unit = Math.abs(lNum - 1) < 1e-4 ? "lata" : "latas";
            return `
              <div style="background:#ffffff;border:1px solid #e8eee6;border-radius:14px;padding:12px 14px;display:flex;justify-content:space-between;align-items:center;gap:10px;">
                <div style="min-width:0;flex:1;">
                  <div style="font-size:14px;font-weight:700;color:#111827;line-height:1.25;">${String(it.nombre || "Colaborador").replace(/</g, "&lt;")}</div>
                  <div style="margin-top:3px;font-size:12.5px;color:#5a6b58;line-height:1.3;display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                    <span style="display:inline-flex;align-items:center;background:#E8F3EB;color:#2E7D32;font-weight:700;font-size:11.5px;padding:1px 8px;border-radius:999px;white-space:nowrap;">${fmtLatasF(lNum)} ${unit}</span>
                    <span>de café${String(loteTxt).replace(/</g, "&lt;")}</span>
                  </div>
                </div>
                <div style="font-family:'JetBrains Mono',monospace;font-size:14.5px;font-weight:700;color:#1976D2;white-space:nowrap;flex-shrink:0;">– L ${fmtLShort(it.monto)}</div>
              </div>`;
          }).join("");

          html += `
            <div class="fm-acc-card" data-fm-id="${item.id}" style="margin:0;border-radius:0;background:transparent;border:none;padding:12px 0;">
              <div class="fm-acc-header" style="display:flex;align-items:center;justify-content:space-between;gap:10px;cursor:pointer;user-select:none;">
                <div style="width:40px;height:40px;border-radius:50%;background:#E8F1FB;color:#1976D2;display:inline-flex;align-items:center;justify-content:center;flex-shrink:0;">
                  <span aria-hidden="true" style="display:inline-block;width:20px;height:20px;background-color:#1976D2;-webkit-mask:url('/imagenes/corta-cafe.png') center/contain no-repeat;mask:url('/imagenes/corta-cafe.png') center/contain no-repeat;"></span>
                </div>
                <div style="flex:1;min-width:0;">
                  <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                    <span style="font-size:14px;font-weight:700;color:#111827;">${String(semanaTxt).replace(/</g, "&lt;")}</span>
                    <span style="background:#E8F1FB;color:#1976D2;border:1px solid rgba(25,118,210,0.22);border-radius:999px;font-size:11px;font-weight:700;padding:2px 9px;white-space:nowrap;">Cosecha</span>
                  </div>
                  <div style="margin-top:3px;font-size:12px;color:#5a6b58;">${m.items.length} movimientos · ${fmtLatasF(m.total_latas)} latas · Registrado ${fechaCorta}</div>
                </div>
                <div style="display:inline-flex;align-items:center;gap:4px;flex-shrink:0;">
                  <span style="font-family:'JetBrains Mono',monospace;font-size:14px;font-weight:700;color:#1976D2;white-space:nowrap;">– L ${fmtLShort(m.total_monto != null ? m.total_monto : item.monto)}</span>
                  <span class="material-symbols-outlined fm-acc-chev" style="font-size:20px;color:#1976D2;transition:transform 0.22s ease;">expand_more</span>
                </div>
              </div>
              <div class="fm-acc-body" style="display:none;flex-direction:column;gap:8px;border-top:1px dashed #e3ebe0;margin-top:10px;padding-top:10px;">
                ${subItemsHtml}
              </div>
            </div>`;
          return;
        }

        const isIngreso = item.tipo === "ingreso";
        const isAhorro = item.tipo === "ahorro";
        const isPrestamo = item.tipo === "prestamo";
        const isCortaCafe = isPrestamo && /corta de caf/i.test(item.categoria || "");
        const typeClass = isIngreso ? "primary" : isAhorro ? "secondary" : isPrestamo ? "info" : "error";
        const sign = isIngreso ? "+" : isAhorro ? "+" : isPrestamo ? (/abono|devoluci/i.test(item.categoria || "") ? "+" : "-") : "-";
        const amtColor = isIngreso ? "#2E7D32" : isAhorro ? "#512615" : isPrestamo ? "#1976D2" : "#C62828";
        const leadingStyle = isPrestamo ? ' style="background:#E8F1FB;color:#1976D2;"' : "";
        const icon = CATEGORY_ICONS[item.categoria] || (isIngreso ? "north_east" : isAhorro ? "savings" : isPrestamo ? "account_balance" : "south_east");
        const iconHtml = isCortaCafe
          ? `<span aria-hidden="true" style="display:inline-block;width:20px;height:20px;background-color:#1976D2;-webkit-mask:url('/imagenes/corta-cafe.png') center/contain no-repeat;mask:url('/imagenes/corta-cafe.png') center/contain no-repeat;"></span>`
          : `<span class="material-symbols-outlined">${icon}</span>`;

        html += `
          <div class="fin-item" data-id="${item.id}" style="cursor:pointer;">
            <div class="fin-item-leading ${typeClass}"${leadingStyle}>
              ${iconHtml}
            </div>
            <div class="fin-item-body">
              <div class="fin-item-head">
                <div class="fin-item-concept">${formatMovimientoTitulo(item.categoria)}</div>
                <div class="fin-item-trailing ${typeClass}">
                  ${fmtMontoHTML(item.monto, sign, amtColor)}
                </div>
              </div>
              <div class="fin-item-categoria">${fmMeta.cleanNotas || item.concepto || "Sin notas adicionales"}</div>
            </div>
            <span class="material-symbols-outlined fin-item-chevron">chevron_right</span>
          </div>`;
        if (idx < grupos[key].length - 1) {
          html += `<div class="fin-item-divider"></div>`;
        }
      });
    });

    container.innerHTML = html;

    container.querySelectorAll(".fm-acc-header").forEach((hdr) => {
      hdr.addEventListener("click", (e) => {
        e.stopPropagation();
        const card = hdr.closest(".fm-acc-card");
        const body = card?.querySelector(".fm-acc-body");
        const chev = card?.querySelector(".fm-acc-chev");
        if (!body) return;
        const isOpen = body.style.display === "flex";
        body.style.display = isOpen ? "none" : "flex";
        if (chev) chev.style.transform = isOpen ? "rotate(0deg)" : "rotate(180deg)";
      });
    });

    // Conectar clic para abrir el M3 Bottom Sheet
    container.querySelectorAll(".fin-item").forEach((el) => {
      el.addEventListener("click", () => {
        const id = el.dataset.id;
        const item = data.find((r) => r.id === id);
        if (item) openMovementBottomSheet(item);
      });
    });
  }

  /* ============================================================
     3. M3 BOTTOM SHEET MODAL (COMPROBANTE & WHATSAPP)
     ============================================================ */
  function numeroALetras(num) {
    const Unidades = (n) => {
      switch (n) {
        case 1: return "UN";
        case 2: return "DOS";
        case 3: return "TRES";
        case 4: return "CUATRO";
        case 5: return "CINCO";
        case 6: return "SEIS";
        case 7: return "SIETE";
        case 8: return "OCHO";
        case 9: return "NUEVE";
        default: return "";
      }
    };

    const Decenas = (n) => {
      let decena = Math.floor(n / 10);
      let unidad = n % 10;
      switch (decena) {
        case 1:
          switch (unidad) {
            case 0: return "DIEZ";
            case 1: return "ONCE";
            case 2: return "DOCE";
            case 3: return "TRECE";
            case 4: return "CATORCE";
            case 5: return "QUINCE";
            default: return "DIECI" + Unidades(unidad);
          }
        case 2:
          if (unidad === 0) return "VEINTE";
          return "VEINTI" + Unidades(unidad);
        case 3: return DecenasY("TREINTA", unidad);
        case 4: return DecenasY("CUARENTA", unidad);
        case 5: return DecenasY("CINCUENTA", unidad);
        case 6: return DecenasY("SESENTA", unidad);
        case 7: return DecenasY("SETENTA", unidad);
        case 8: return DecenasY("OCHENTA", unidad);
        case 9: return DecenasY("NOVENTA", unidad);
        case 0: return Unidades(unidad);
      }
    };

    const DecenasY = (strSin, numUnid) => {
      if (numUnid > 0) return strSin + " Y " + Unidades(numUnid);
      return strSin;
    };

    const Centenas = (n) => {
      let centena = Math.floor(n / 100);
      let decena = n % 100;
      switch (centena) {
        case 1:
          if (decena > 0) return "CIENTO " + Decenas(decena);
          return "CIEN";
        case 2: return "DOSCIENTOS " + Decenas(decena);
        case 3: return "TRESCIENTOS " + Decenas(decena);
        case 4: return "CUATROCIENTOS " + Decenas(decena);
        case 5: return "QUINIENTOS " + Decenas(decena);
        case 6: return "SEISCIENTOS " + Decenas(decena);
        case 7: return "SETECIENTOS " + Decenas(decena);
        case 8: return "OCHOCIENTOS " + Decenas(decena);
        case 9: return "NOVECIENTOS " + Decenas(decena);
        default: return Decenas(decena);
      }
    };

    const Seccion = (n, divisor, strSingular, strPlural) => {
      let cientos = Math.floor(n / divisor);
      let resto = n % divisor;
      let letras = "";
      if (cientos > 0) {
        if (cientos > 1) letras = Centenas(cientos) + " " + strPlural;
        else letras = strSingular;
      }
      if (resto > 0) letras += (letras !== "" ? " " : "") + Centenas(resto);
      return letras;
    };

    const Miles = (n) => {
      let divisor = 1000;
      let cientos = Math.floor(n / divisor);
      let resto = n % divisor;
      let strMiles = Seccion(n, divisor, "MIL", "MIL");
      let strCentenas = Centenas(resto);
      if (strMiles === "") return strCentenas;
      return strMiles + " " + (strCentenas || "");
    };

    const Millones = (n) => {
      let divisor = 1000000;
      let cientos = Math.floor(n / divisor);
      let resto = n % divisor;
      let strMillones = Seccion(n, divisor, "UN MILLON", "MILLONES");
      let strMiles = Miles(resto);
      if (strMillones === "") return strMiles;
      return strMillones + " " + strMiles;
    };

    const enteros = Math.floor(num);
    const centavos = Math.round((num - enteros) * 100);
    const strCentavos = `${centavos.toString().padStart(2, "0")}/100`;

    let letrasEnteros = Millones(enteros).trim();
    if (enteros === 0) letrasEnteros = "CERO";
    if (enteros === 1) return `UN LEMPIRA CON ${strCentavos}`;
    
    return `${letrasEnteros} LEMPIRAS CON ${strCentavos}`;
  }

  function roundRect(ctx, x, y, w, h, r) {
    if (w < 2 * r) r = w / 2;
    if (h < 2 * r) r = h / 2;
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function roundRectTop(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.lineTo(x + w, y + h);
    ctx.lineTo(x, y + h);
    ctx.arcTo(x, y, x + r, y, r);
    ctx.closePath();
  }

  function truncateText(ctx, text, maxWidth) {
    if (!text) return "";
    if (ctx.measureText(text).width <= maxWidth) return text;
    let str = text;
    while (str.length > 0 && ctx.measureText(str + "...").width > maxWidth) {
      str = str.slice(0, -1);
    }
    return str ? str + "..." : "";
  }

  function wrapText(ctx, text, x, y, maxWidth, lineHeight) {
    const words = (text || "").split(" ");
    let line = "";
    let curY = y;
    for (let n = 0; n < words.length; n++) {
      const testLine = line + words[n] + " ";
      if (ctx.measureText(testLine).width > maxWidth && n > 0) {
        ctx.fillText(line, x, curY);
        line = words[n] + " ";
        curY += lineHeight;
      } else {
        line = testLine;
      }
    }
    ctx.fillText(line, x, curY);
    return curY;
  }

  function showDashboardToast(msg, type = "success") {
    let toast = document.getElementById("fin-dashboard-toast");
    if (!toast) {
      toast = document.createElement("div");
      toast.id = "fin-dashboard-toast";
      toast.style.cssText = [
        "position: fixed",
        "bottom: 24px",
        "left: 50%",
        "transform: translateX(-50%) translateY(20px)",
        "background: #1b2e23",
        "color: #ffffff",
        "padding: 12px 20px",
        "border-radius: 9999px",
        "font-size: 13px",
        "font-weight: 600",
        "font-family: 'Poppins', sans-serif",
        "box-shadow: 0 8px 24px rgba(0,0,0,0.22)",
        "z-index: 99999",
        "opacity: 0",
        "pointer-events: none",
        "transition: all 0.3s cubic-bezier(0.16, 1, 0.3, 1)",
        "display: flex",
        "align-items: center",
        "gap: 8px",
        "max-width: 90vw",
        "text-align: center"
      ].join("; ");
      document.body.appendChild(toast);
    }
    const icon = type === "success" ? "check_circle" : "info";
    toast.innerHTML = `<span class="material-symbols-outlined" style="font-size: 18px; color: #4ade80;">${icon}</span><span>${msg}</span>`;

    requestAnimationFrame(() => {
      toast.style.opacity = "1";
      toast.style.transform = "translateX(-50%) translateY(0)";
    });

    clearTimeout(toast._timeout);
    toast._timeout = setTimeout(() => {
      toast.style.opacity = "0";
      toast.style.transform = "translateX(-50%) translateY(20px)";
    }, 4500);
  }

  async function generateInvoiceCanvas(data) {
    const logicalWidth = 800;
    const itemsCount = Math.max(1, (data.items || []).length);
    const itemsHeight = itemsCount * 50;
    const logicalHeight = 650 + itemsHeight;
    const scale = 2; // Ultra sharp 2x export (1600px)

    const canvas = document.createElement("canvas");
    canvas.width = logicalWidth * scale;
    canvas.height = logicalHeight * scale;
    const ctx = canvas.getContext("2d");
    ctx.scale(scale, scale);

    // Fondo blanco
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, logicalWidth, logicalHeight);

    // Borde exterior suave con esquinas redondeadas
    ctx.strokeStyle = "#e4eae6";
    ctx.lineWidth = 2;
    roundRect(ctx, 4, 4, logicalWidth - 8, logicalHeight - 8, 16);
    ctx.stroke();

    // Banda verde superior
    ctx.fillStyle = "#377b4c";
    roundRectTop(ctx, 4, 4, logicalWidth - 8, 8, 16);
    ctx.fill();

    // Cargar logo con fallback
    let logoImg = null;
    try {
      logoImg = await new Promise((resolve) => {
        const img = new Image();
        img.crossOrigin = "anonymous";
        img.onload = () => resolve(img);
        img.onerror = () => resolve(null);
        img.src = "/imagenes/logo.png";
        setTimeout(() => resolve(null), 1200);
      });
    } catch (e) {
      logoImg = null;
    }

    // Dibujar logo o icono de contingencia
    if (logoImg) {
      ctx.save();
      roundRect(ctx, 40, 36, 70, 70, 10);
      ctx.clip();
      ctx.drawImage(logoImg, 40, 36, 70, 70);
      ctx.restore();
      ctx.strokeStyle = "#e4eae6";
      ctx.lineWidth = 1;
      roundRect(ctx, 40, 36, 70, 70, 10);
      ctx.stroke();
    } else {
      ctx.fillStyle = "#377b4c";
      roundRect(ctx, 40, 36, 70, 70, 12);
      ctx.fill();
      ctx.fillStyle = "#ffffff";
      ctx.font = "bold 26px 'Poppins', 'Inter', sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("CC", 75, 80);
      ctx.textAlign = "left";
    }

    // Encabezado empresa
    ctx.fillStyle = "#2e633d";
    ctx.font = "bold 22px 'Poppins', 'Inter', sans-serif";
    ctx.fillText("CAFÉ CORTERO", 124, 62);

    ctx.fillStyle = "#555555";
    ctx.font = "600 12px 'Inter', sans-serif";
    ctx.fillText("RTN: 05019654135885", 124, 82);

    ctx.fillStyle = "#777777";
    ctx.font = "500 11px 'Inter', sans-serif";
    ctx.fillText("Danlí, El Paraíso, Honduras • Tel: +504 9667-0613", 124, 99);

    // Encabezado derecho: Factura & Número
    ctx.textAlign = "right";
    ctx.fillStyle = "#e2ebe5";
    ctx.font = "800 32px 'Poppins', 'Inter', sans-serif";
    ctx.fillText("FACTURA", 760, 64);

    ctx.fillStyle = "#3e2723";
    ctx.font = "bold 15px 'Poppins', 'Inter', sans-serif";
    ctx.fillText(`N° ${data.numFactura}`, 760, 84);

    // Badge Original Cliente
    const badgeText = "ORIGINAL: CLIENTE";
    ctx.font = "bold 10px 'Inter', sans-serif";
    const badgeWidth = ctx.measureText(badgeText).width + 16;
    ctx.fillStyle = "#f0f4f1";
    roundRect(ctx, 760 - badgeWidth, 92, badgeWidth, 20, 6);
    ctx.fill();
    ctx.fillStyle = "#2e633d";
    ctx.fillText(badgeText, 760 - 8, 106);
    ctx.textAlign = "left";

    // Divisor
    ctx.strokeStyle = "#e8ece9";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(40, 124);
    ctx.lineTo(760, 124);
    ctx.stroke();

    // Twin Meta Boxes (y = 138, height = 114)
    const boxY = 138;
    const boxH = 114;
    const boxW = 348;

    // Caja 1: Datos Cliente
    ctx.fillStyle = "#f8fbf9";
    roundRect(ctx, 40, boxY, boxW, boxH, 8);
    ctx.fill();
    ctx.strokeStyle = "#e2ebe5";
    ctx.stroke();

    ctx.fillStyle = "#377b4c";
    ctx.font = "bold 10px 'Inter', sans-serif";
    ctx.fillText("DATOS DEL CLIENTE", 56, boxY + 24);

    ctx.fillStyle = "#3e2723";
    ctx.font = "bold 15px 'Poppins', 'Inter', sans-serif";
    const clientNameTrunc = truncateText(ctx, data.finalClientName, boxW - 32);
    ctx.fillText(clientNameTrunc, 56, boxY + 48);

    ctx.fillStyle = "#444444";
    ctx.font = "500 12px 'Inter', sans-serif";
    const phoneText = data.finalPhone ? `Tel: ${data.finalPhone}` : "Consumidor Final";
    ctx.fillText(phoneText, 56, boxY + 68);

    ctx.fillStyle = "#666666";
    ctx.font = "400 11px 'Inter', sans-serif";
    const addrText = truncateText(ctx, data.finalAddress || "Danlí, El Paraíso, Honduras", boxW - 32);
    ctx.fillText(addrText, 56, boxY + 86);
    if (data.finalEmail) {
      ctx.fillText(truncateText(ctx, data.finalEmail, boxW - 32), 56, boxY + 102);
    }

    // Caja 2: Emisión y Fiscal
    const box2X = 412;
    ctx.fillStyle = "#f8fbf9";
    roundRect(ctx, box2X, boxY, boxW, boxH, 8);
    ctx.fill();
    ctx.strokeStyle = "#e2ebe5";
    ctx.stroke();

    ctx.fillStyle = "#377b4c";
    ctx.font = "bold 10px 'Inter', sans-serif";
    ctx.fillText("DETALLE DE EMISIÓN", box2X + 16, boxY + 24);

    ctx.fillStyle = "#3e2723";
    ctx.font = "bold 14px 'Poppins', 'Inter', sans-serif";
    ctx.fillText(`${data.fechaStr}${data.horaStr ? ` · ${data.horaStr}` : ""}`, box2X + 16, boxY + 48);

    ctx.fillStyle = "#555555";
    ctx.font = "500 12px 'Inter', sans-serif";
    ctx.fillText("Lugar: Danlí, El Paraíso, Honduras", box2X + 16, boxY + 68);

    // Insignia de validación SAR
    ctx.fillStyle = "#e8f5e9";
    roundRect(ctx, box2X + 16, boxY + 80, 260, 22, 6);
    ctx.fill();
    ctx.fillStyle = "#2e7d32";
    ctx.font = "bold 10px 'Inter', sans-serif";
    ctx.fillText("✓ DOCUMENTO VÁLIDO AUTORIZADO POR SAR", box2X + 26, boxY + 95);

    // Encabezado de Tabla de Productos (y = 268)
    const tblY = 268;
    ctx.fillStyle = "#f0f4f1";
    roundRect(ctx, 40, tblY, 720, 32, 6);
    ctx.fill();
    ctx.fillStyle = "#3e2723";
    ctx.font = "bold 10px 'Inter', sans-serif";
    ctx.fillText("CANT.", 56, tblY + 20);
    ctx.fillText("DESCRIPCIÓN DEL PRODUCTO", 120, tblY + 20);
    ctx.textAlign = "right";
    ctx.fillText("PRECIO UNIT.", 610, tblY + 20);
    ctx.fillText("TOTAL", 744, tblY + 20);
    ctx.textAlign = "left";

    // Filas de Productos
    let curItemY = tblY + 36;
    (data.items || []).forEach((it, idx) => {
      const p = it.products || {};
      const lineTot = it.quantity * it.price;
      const desc = [p.presentation, p.grind_type].filter(Boolean).join(" • ");

      if (idx % 2 === 1) {
        ctx.fillStyle = "#fafbfa";
        ctx.fillRect(40, curItemY, 720, 48);
      }

      // Cantidad
      ctx.fillStyle = "#3e2723";
      ctx.font = "bold 13px 'Poppins', sans-serif";
      ctx.fillText(`${it.quantity}x`, 56, curItemY + 25);

      // Nombre Producto
      ctx.fillStyle = "#222222";
      ctx.font = "600 13px 'Inter', sans-serif";
      const prodName = truncateText(ctx, p.name || "Café Cortero", 400);
      ctx.fillText(prodName, 120, curItemY + 21);

      // Presentación / Molienda
      if (desc) {
        ctx.fillStyle = "#777777";
        ctx.font = "italic 11px 'Inter', sans-serif";
        ctx.fillText(truncateText(ctx, desc, 400), 120, curItemY + 38);
      }

      // Precio
      ctx.textAlign = "right";
      ctx.fillStyle = "#555555";
      ctx.font = "500 13px 'Inter', sans-serif";
      ctx.fillText(`L ${fmtMonto(it.price)}`, 610, curItemY + 28);

      // Total Línea
      ctx.fillStyle = "#3e2723";
      ctx.font = "bold 13px 'Poppins', sans-serif";
      ctx.fillText(`L ${fmtMonto(lineTot)}`, 744, curItemY + 28);
      ctx.textAlign = "left";

      // Línea divisoria fila
      ctx.strokeStyle = "#f0f0f0";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(40, curItemY + 48);
      ctx.lineTo(760, curItemY + 48);
      ctx.stroke();

      curItemY += 48;
    });

    // Sección: Letras (Izquierda) & Totales (Derecha)
    const secY = curItemY + 16;

    // Caja izquierda: Total en Letras y Desglose Fiscal
    ctx.fillStyle = "#f8fbf9";
    roundRect(ctx, 40, secY, 410, 140, 8);
    ctx.fill();
    ctx.strokeStyle = "#e2ebe5";
    ctx.stroke();

    ctx.fillStyle = "#377b4c";
    ctx.font = "bold 10px 'Inter', sans-serif";
    ctx.fillText("TOTAL EN LETRAS:", 56, secY + 22);

    ctx.fillStyle = "#3e2723";
    ctx.font = "italic 600 11px 'Inter', sans-serif";
    wrapText(ctx, `SON: ${data.letrasTotal}`, 56, secY + 40, 378, 16);

    ctx.strokeStyle = "#e8ece9";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(56, secY + 68);
    ctx.lineTo(434, secY + 68);
    ctx.stroke();

    ctx.fillStyle = "#666666";
    ctx.font = "500 10px 'Inter', sans-serif";
    ctx.fillText(`• Importe Gravado 15%:  L ${fmtMonto(data.subtotalCalc)}`, 56, secY + 86);
    ctx.fillText(`• ISV (15%):  L ${fmtMonto(data.isv15Calc)}`, 56, secY + 102);
    ctx.fillText(`• Importe Exento: L 0.00   • Importe Exonerado: L 0.00`, 56, secY + 118);

    // Caja derecha: Resumen de Totales
    const totX = 470;
    const totW = 290;
    ctx.fillStyle = "#ffffff";
    roundRect(ctx, totX, secY, totW, 140, 8);
    ctx.fill();
    ctx.strokeStyle = "#e2ebe5";
    ctx.stroke();

    ctx.fillStyle = "#666666";
    ctx.font = "500 12px 'Inter', sans-serif";
    ctx.fillText("Subtotal:", totX + 16, secY + 26);
    ctx.textAlign = "right";
    ctx.fillText(`L ${fmtMonto(data.subtotalCalc)}`, totX + totW - 16, secY + 26);

    ctx.textAlign = "left";
    ctx.fillText("ISV (15%):", totX + 16, secY + 48);
    ctx.textAlign = "right";
    ctx.fillText(`L ${fmtMonto(data.isv15Calc)}`, totX + totW - 16, secY + 48);

    if (data.envioCalc > 0) {
      ctx.textAlign = "left";
      ctx.fillText("Envío:", totX + 16, secY + 70);
      ctx.textAlign = "right";
      ctx.fillText(`L ${fmtMonto(data.envioCalc)}`, totX + totW - 16, secY + 70);
    }

    // Línea sobre Total Final
    ctx.strokeStyle = "#377b4c";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(totX + 16, secY + 78);
    ctx.lineTo(totX + totW - 16, secY + 78);
    ctx.stroke();

    // Gran Total
    ctx.textAlign = "left";
    ctx.fillStyle = "#377b4c";
    ctx.font = "bold 13px 'Poppins', sans-serif";
    ctx.fillText("TOTAL A PAGAR:", totX + 16, secY + 104);

    ctx.textAlign = "right";
    ctx.fillStyle = "#2e633d";
    ctx.font = "bold 20px 'Poppins', sans-serif";
    ctx.fillText(`L ${fmtMonto(data.montoTotalCalc)}`, totX + totW - 16, secY + 104);

    ctx.fillStyle = "#777777";
    ctx.font = "500 11px 'Inter', sans-serif";
    ctx.fillText(`Método: ${data.metodoPago || "Efectivo"}`, totX + totW - 16, secY + 124);
    ctx.textAlign = "left";

    // Caja Autorización SAR (y = secY + 152)
    const sarY = secY + 152;
    ctx.fillStyle = "#fafafa";
    roundRect(ctx, 40, sarY, 720, 64, 6);
    ctx.fill();
    ctx.strokeStyle = "#e8ece9";
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.fillStyle = "#555555";
    ctx.font = "600 9px 'Inter', sans-serif";
    ctx.fillText("DATOS DE AUTORIZACIÓN SAR:", 54, sarY + 18);
    ctx.font = "400 9px 'Inter', sans-serif";
    ctx.fillStyle = "#666666";
    ctx.fillText("• Rango Autorizado: 6549864654-00000001 al 6549864654-00000100", 54, sarY + 34);
    ctx.fillText("• CAI: 3AE914-B7C623-5D8B2F-40FD9A-8721BC-4E", 54, sarY + 49);

    ctx.fillText("• Fecha Límite de Emisión: 2025-12-31", 420, sarY + 34);
    ctx.fillText("• Lugar de Emisión: Danlí, El Paraíso, Honduras", 420, sarY + 49);

    // Lema y contacto
    const botY = sarY + 84;
    ctx.textAlign = "center";
    ctx.fillStyle = "#512615";
    ctx.font = "bold 11px 'Poppins', sans-serif";
    ctx.fillText("☕ COSECHADO EN HONDURAS • TOSTADO CON ALMA ☕", 400, botY);

    ctx.fillStyle = "#888888";
    ctx.font = "500 10px 'Inter', sans-serif";
    ctx.fillText("Dudas o consultas: +504 9667-0613 / 9867-5101 • cafecortero@gmail.com", 400, botY + 16);
    ctx.textAlign = "left";

    return new Promise((resolve) => {
      canvas.toBlob((blob) => resolve(blob), "image/png", 0.95);
    });
  }

  function openInvoiceModal(blob, data, orderForInvoice) {
    const backdrop = document.getElementById("fin-invoice-modal-backdrop");
    const modal = document.getElementById("fin-invoice-modal");
    const imgEl = document.getElementById("invoice-modal-img");
    const titleEl = document.getElementById("invoice-modal-title");
    const subEl = document.getElementById("invoice-modal-subtitle");
    const btnWa = document.getElementById("invoice-modal-btn-wa");
    const btnPdf = document.getElementById("invoice-modal-btn-pdf");
    const btnDownload = document.getElementById("invoice-modal-btn-download");
    const closeBtn = document.getElementById("invoice-modal-close-btn");

    if (!modal || !imgEl) return;

    // Crear URL de objeto para la imagen
    const imgUrl = URL.createObjectURL(blob);
    imgEl.src = imgUrl;

    if (titleEl) titleEl.textContent = `Factura N° ${data.numFactura}`;
    if (subEl) {
      const clientStr = data.finalClientName ? data.finalClientName : "Consumidor Final";
      const telStr = data.finalPhone ? ` · Tel: ${data.finalPhone}` : "";
      subEl.textContent = `${clientStr}${telStr}`;
    }

    const closeInvoiceModal = () => {
      backdrop?.classList.remove("active");
      modal?.classList.remove("active");
      setTimeout(() => {
        try { URL.revokeObjectURL(imgUrl); } catch (e) {}
      }, 500);
    };

    if (closeBtn) closeBtn.onclick = closeInvoiceModal;
    if (backdrop) backdrop.onclick = closeInvoiceModal;

    let cleanPhone = (data.finalPhone || "").replace(/\D/g, "");
    if (cleanPhone.length === 8) cleanPhone = `504${cleanPhone}`;

    const fileName = `Factura_${data.numFactura}.png`;
    const file = new File([blob], fileName, { type: "image/png" });
    const invoiceUrl = `${window.location.origin}/pages/admin/admin-factura-impresion.html?order_id=${orderForInvoice.id}`;

    // 1. BOTÓN ENVIAR POR WHATSAPP
    if (btnWa) {
      btnWa.onclick = async () => {
        // En dispositivos móviles (Android / iOS): adjuntar la imagen directamente a WhatsApp
        if (navigator.canShare && navigator.canShare({ files: [file] })) {
          try {
            await navigator.share({
              title: `Factura ${data.numFactura} - Café Cortero`,
              text: `Factura ${data.numFactura} de Café Cortero`,
              files: [file]
            });
            return;
          } catch (err) {
            if (err.name === "AbortError") return;
            console.warn("navigator.share falló, usando fallback WhatsApp:", err);
          }
        }

        // En computadoras / navegadores de escritorio:
        // Copiar la imagen al portapapeles
        let copiado = false;
        if (navigator.clipboard && window.ClipboardItem) {
          try {
            await navigator.clipboard.write([
              new ClipboardItem({ "image/png": blob })
            ]);
            copiado = true;
          } catch (clipErr) {
            console.warn("No se pudo copiar imagen al portapapeles:", clipErr);
          }
        }

        const msgWa = [
          `☕ *CAFÉ CORTERO — FACTURA N° ${data.numFactura}* 🧾`,
          `👤 *Cliente:* ${data.finalClientName}`,
          `💰 *Total:* L ${fmtMonto(data.montoTotalCalc)}`,
          `💳 *Forma de pago:* ${data.metodoPago || 'Efectivo'}`,
          ``,
          `📄 *Ver Factura Digital / PDF:*`,
          `${invoiceUrl}`,
          ``,
          copiado ? `_(Se copió la imagen de la factura al portapapeles. ¡Pégala aquí con Ctrl + V!)_` : ``,
          `_Cosechado en Honduras • Tostado con Alma_`
        ].filter(Boolean).join('\n');

        const waUrl = (cleanPhone.length >= 8)
          ? `https://wa.me/${cleanPhone}?text=${encodeURIComponent(msgWa)}`
          : `https://wa.me/?text=${encodeURIComponent(msgWa)}`;

        window.open(waUrl, "_blank");

        showDashboardToast(
          copiado
            ? "¡Imagen copiada! Chat de WhatsApp abierto. Pega con Ctrl + V."
            : "Abriendo chat de WhatsApp con la información y enlace de la factura."
        );
      };
    }

    // 2. BOTÓN FACTURA PDF (abre la vista oficial para imprimir o guardar como PDF)
    if (btnPdf) {
      btnPdf.onclick = () => {
        sessionStorage.setItem("printOrderData", JSON.stringify(orderForInvoice));
        window.open(invoiceUrl, "_blank");
      };
    }

    // 3. BOTÓN DESCARGAR IMAGEN
    if (btnDownload) {
      btnDownload.onclick = () => {
        const a = document.createElement("a");
        a.href = imgUrl;
        a.download = fileName;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        showDashboardToast("¡Imagen de factura descargada!");
      };
    }

    backdrop?.classList.add("active");
    modal?.classList.add("active");
  }

  async function openMovementBottomSheet(item) {
    const isPorCobrar = Boolean(item.isPorCobrar);
    const isIngreso = item.tipo === "ingreso";
    const isAhorro = item.tipo === "ahorro";
    const isPrestamo = item.tipo === "prestamo";
    const typeClass = isPorCobrar ? "primary" : isIngreso ? "primary" : isAhorro ? "secondary" : isPrestamo ? "info" : "error";
    const typeLabel = isPorCobrar ? "Por cobrar" : isIngreso ? "Ingreso" : isAhorro ? "Ahorro" : isPrestamo ? "Préstamo" : "Egreso";
    const sign = isPorCobrar ? "" : isIngreso ? "+" : isAhorro ? "+" : isPrestamo ? (/abono|devoluci/i.test(item.categoria || "") ? "+" : "−") : "−";
    const icon = isPorCobrar ? "schedule" : (CATEGORY_ICONS[item.categoria] || (isIngreso ? "trending_up" : isAhorro ? "savings" : isPrestamo ? "account_balance" : "trending_down"));

    const fechaObj = new Date(item.fecha + "T" + (item.hora || "00:00:00"));
    const fechaStr = fechaObj.toLocaleDateString("es-HN", {
      weekday: "long", day: "numeric", month: "long", year: "numeric",
    });
    const horaStr = item.hora ? item.hora.slice(0, 5) : "";

    const iconEl = document.getElementById("sheet-icon");
    const iconSym = document.getElementById("sheet-icon-sym");
    const badgeEl = document.getElementById("sheet-type-badge");
    const titleEl = document.getElementById("sheet-title");
    const montoEl = document.getElementById("sheet-monto");
    const montosubEl = document.getElementById("sheet-monto-sub");
    const notasEl = document.getElementById("sheet-notas");
    const rowNotas = document.getElementById("sheet-row-notas");
    const fechaEl = document.getElementById("sheet-fecha");
    const metodoEl = document.getElementById("sheet-metodo");
    const usuarioEl = document.getElementById("sheet-usuario");
    const clienteEl = document.getElementById("sheet-cliente");
    const rowCliente = document.getElementById("sheet-row-cliente");

    // Desplegar modal de inmediato para experiencia fluida
    document.getElementById("fin-sheet-backdrop")?.classList.add("active");
    document.getElementById("fin-bottomsheet")?.classList.add("active");
    document.body.style.overflow = "hidden";

    let clienteNombre = null;
    let clienteTelefono = null;
    let clienteEmail = null;
    let clienteDireccion = null;
    let unidadesTexto = null;
    let cantidadComprada = 0;
    let ord = null;
    let oiList = [];

    // 1. Si está vinculado a un pedido (order_id) en la base de datos
    if (item.order_id) {
      try {
        const [orderRes, itemsRes] = await Promise.all([
          sb.from("orders").select("*, users(*), addresses(*)").eq("id", item.order_id).maybeSingle(),
          sb.from("order_items").select("*, products(*)").eq("order_id", item.order_id)
        ]);

        ord = orderRes?.data;
        oiList = itemsRes?.data || [];

        if (ord?.users) {
          if (ord.users.name) clienteNombre = ord.users.name;
          if (ord.users.phone) clienteTelefono = ord.users.phone;
          if (ord.users.email) clienteEmail = ord.users.email;
        }

        if (ord?.addresses) {
          if (!clienteNombre && ord.addresses.full_name) clienteNombre = ord.addresses.full_name;
          if (!clienteTelefono && ord.addresses.phone) clienteTelefono = ord.addresses.phone;
          const parts = [
            ord.addresses.street || ord.addresses.address_line1 || "",
            ord.addresses.city || "",
            ord.addresses.state || "",
            ord.addresses.country || ""
          ].filter(Boolean);
          if (parts.length > 0) clienteDireccion = parts.join(", ");
        }

        if (!clienteNombre && ord?.order_notes) {
          const m = ord.order_notes.match(/(?:cliente|nombre|para):\s*([^\n\r,]+)/i);
          if (m) clienteNombre = m[1].trim();
        }

        if (!clienteTelefono && ord?.order_notes) {
          const m = ord.order_notes.match(/(?:tel|cel|telefono|phone|whatsapp):\s*([+0-9\s-]+)/i);
          if (m) clienteTelefono = m[1].trim();
        }

        // Calcular unidades compradas desde order_items
        if (oiList.length > 0) {
          if (item.product_id) {
            const prodItem = oiList.find(it => it.product_id === item.product_id);
            if (prodItem && prodItem.quantity) {
              cantidadComprada = Number(prodItem.quantity);
            }
          }
          if (!cantidadComprada) {
            cantidadComprada = oiList.reduce((acc, curr) => acc + (Number(curr.quantity) || 0), 0);
          }
        }
      } catch (err) {
        console.warn("Aviso al obtener datos de order_id:", err);
      }
    }

    // 2. Si el concepto contiene el nombre (ej. "Pedido #105 — Juan Pérez")
    if (!clienteNombre && item.concepto && item.concepto.includes(" — ")) {
      const parts = item.concepto.split(" — ");
      if (parts.length >= 2 && !parts[1].toLowerCase().includes("bolsa")) {
        clienteNombre = parts[1].trim();
      }
    }

    // 3. Si en las notas del movimiento se especificó el cliente o teléfono
    if (item.notas) {
      if (!clienteNombre && /cliente:\s*([^\n\r,]+)/i.test(item.notas)) {
        const match = item.notas.match(/cliente:\s*([^\n\r,]+)/i);
        if (match) clienteNombre = match[1].trim();
      }
      if (!clienteTelefono && /(?:tel|cel|telefono|phone|whatsapp):\s*([+0-9\s-]+)/i.test(item.notas)) {
        const match = item.notas.match(/(?:tel|cel|telefono|phone|whatsapp):\s*([+0-9\s-]+)/i);
        if (match) clienteTelefono = match[1].trim();
      }
    }

    // 4. Si no se obtuvo de la BD, buscar si las unidades están en el concepto o notas
    if (!cantidadComprada && item.concepto) {
      const m = item.concepto.match(/(\d+)\s*(?:bolsa|unidad|paquete|libra|lb)s?/i);
      if (m) cantidadComprada = parseInt(m[1], 10);
    }
    if (!cantidadComprada && item.notas) {
      const m = item.notas.match(/(?:cant(?:idad)?|unidades?|bolsas?):\s*(\d+)/i) || item.notas.match(/(\d+)\s*(?:bolsa|unidad|paquete|libra|lb)s?/i);
      if (m) cantidadComprada = parseInt(m[1], 10);
    }

    if (cantidadComprada > 0) {
      unidadesTexto = `${cantidadComprada} ${cantidadComprada === 1 ? 'unidad' : 'unidades'}`;
    }

    // Configurar píldora dentro de la caja de monto (Tipo de café + Unidades)
    if (montosubEl) {
      const prodNombre = item.concepto || item.categoria || "Café";
      if (unidadesTexto) {
        montosubEl.innerHTML = `<span>${prodNombre}</span> · <span class="sub-units">${unidadesTexto}</span>`;
      } else {
        montosubEl.innerHTML = `<span>${prodNombre}</span>`;
      }
      montosubEl.style.display = "inline-flex";
    }

    // Configurar visualización del cliente en el Bottom Sheet
    if (rowCliente && clienteEl) {
      if (clienteNombre) {
        clienteEl.textContent = clienteNombre;
        rowCliente.style.display = "flex";
      } else if (item.categoria === "Pedido POS" || item.categoria === "Pedidos en Línea" || item.order_id) {
        clienteEl.textContent = "Cliente Mostrador";
        rowCliente.style.display = "flex";
      } else {
        rowCliente.style.display = "none";
      }
    }

    if (iconEl) {
      iconEl.className = `fin-sheet-icon ${typeClass}`;
      iconEl.style.background = isPrestamo ? "#E8F1FB" : "";
      iconEl.style.color = isPrestamo ? "#1976D2" : "";
    }
    if (iconSym) iconSym.textContent = icon;
    if (badgeEl) {
      badgeEl.className = `fin-sheet-type-badge ${typeClass}`;
      badgeEl.textContent = typeLabel;
      badgeEl.style.color = isPrestamo ? "#1976D2" : "";
    }
    if (titleEl) titleEl.textContent = formatMovimientoTitulo(item.categoria);
    if (montoEl) {
      montoEl.className = `fin-sheet-monto ${typeClass}`;
      montoEl.textContent = `${sign}${fmtMonto(item.monto)}`;
      montoEl.style.color = isPrestamo ? "#1976D2" : "";
      montoEl.style.cursor = isPrestamo ? "pointer" : "";
      montoEl.onclick = isPrestamo
        ? () => { window.location.href = "/pages/admin/finanzas/prestamos.html"; }
        : null;
    }
    const fmSheetRaw = String(item.notas || "");
    let fmSheetMeta = null;
    let cleanSheetNotas = fmSheetRaw;
    {
      const marker = "[fm_json:";
      const startIdx = fmSheetRaw.indexOf(marker);
      if (startIdx !== -1) {
        const jsonStart = startIdx + marker.length;
        let depth = 0, inStr = false, esc = false, endIdx = -1;
        for (let i = jsonStart; i < fmSheetRaw.length; i++) {
          const ch = fmSheetRaw[i];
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
          try { fmSheetMeta = JSON.parse(fmSheetRaw.slice(jsonStart, endIdx + 1)); } catch (_) {}
          const closeBracket = fmSheetRaw[endIdx + 1] === "]" ? endIdx + 2 : endIdx + 1;
          cleanSheetNotas = fmSheetRaw.slice(0, startIdx) + fmSheetRaw.slice(closeBracket);
        }
      }
      cleanSheetNotas = cleanSheetNotas.replace(/\[fm_ref:[^\]]+\]/g, "").trim();
    }
    if (notasEl && rowNotas) {
      if (fmSheetMeta && Array.isArray(fmSheetMeta.items) && fmSheetMeta.items.length > 0) {
        const loteTxt = fmSheetMeta.lote ? ` · Lote ${fmSheetMeta.lote}` : "";
        const fmtLatasS = (val) => {
          const n = Number(val) || 0;
          const whole = Math.floor(n);
          const frac = Math.round((n - whole) * 4) / 4;
          const sym = frac === 0.25 ? "¼" : frac === 0.5 ? "½" : frac === 0.75 ? "¾" : "";
          if (whole === 0 && sym) return sym;
          return sym ? `${whole} ${sym}` : String(whole);
        };
        const rowsHtml = fmSheetMeta.items.map((it) => {
          const lNum = Number(it.latas) || 0;
          const unit = Math.abs(lNum - 1) < 1e-4 ? "lata" : "latas";
          const mVal = Number(it.monto) || 0;
          const mTxt = Math.abs(mVal - Math.round(mVal)) < 0.005
            ? Math.round(mVal).toLocaleString("en-US")
            : mVal.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
          return `
            <div style="background:#ffffff;border:1px solid #e8eee6;border-radius:12px;padding:10px 12px;display:flex;justify-content:space-between;align-items:center;gap:10px;width:100%;box-sizing:border-box;">
              <div style="min-width:0;flex:1;">
                <div style="font-size:13px;font-weight:700;color:#111827;line-height:1.25;">${String(it.nombre || "Colaborador").replace(/</g, "&lt;")}</div>
                <div style="margin-top:3px;font-size:12px;color:#5a6b58;line-height:1.3;display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                  <span style="display:inline-flex;align-items:center;background:#E8F3EB;color:#2E7D32;font-weight:700;font-size:11px;padding:1px 7px;border-radius:999px;white-space:nowrap;">${fmtLatasS(lNum)} ${unit}</span>
                  <span>de café${String(loteTxt).replace(/</g, "&lt;")}</span>
                </div>
              </div>
              <div style="font-family:'JetBrains Mono',monospace;font-size:13.5px;font-weight:700;color:#1976D2;white-space:nowrap;flex-shrink:0;">– L ${mTxt}</div>
            </div>`;
        }).join("");
        rowNotas.style.display = "flex";
        rowNotas.style.flexDirection = "column";
        rowNotas.style.alignItems = "stretch";
        rowNotas.style.gap = "8px";
        notasEl.style.width = "100%";
        notasEl.style.display = "flex";
        notasEl.style.flexDirection = "column";
        notasEl.style.gap = "8px";
        notasEl.innerHTML = rowsHtml;
      } else {
        rowNotas.style.flexDirection = "";
        rowNotas.style.alignItems = "";
        rowNotas.style.gap = "";
        notasEl.style.width = "";
        notasEl.style.display = "";
        notasEl.style.flexDirection = "";
        notasEl.style.gap = "";
        notasEl.textContent = cleanSheetNotas || "—";
        rowNotas.style.display = cleanSheetNotas ? "flex" : "none";
      }
    }
    if (fechaEl) fechaEl.textContent = `${fechaStr}${horaStr ? ` · ${horaStr}` : ""}`;
    if (metodoEl) metodoEl.textContent = item.metodo_pago || "Efectivo";

    const userName = obtenerNombreUsuario();
    if (usuarioEl) usuarioEl.textContent = userName;

    // === ESTRUCTURA DE FACTURA COMPLETA (ADMIN-FACTURA-IMPRESION.HTML) ===
    const numFactura = ord?.order_number || (item.order_id ? item.order_id.substring(0, 8).toUpperCase() : item.id.substring(0, 8).toUpperCase());
    const finalClientName = clienteNombre || ord?.addresses?.full_name || ord?.users?.name || "Consumidor final";
    const finalPhone = clienteTelefono || ord?.addresses?.phone || ord?.users?.phone || "";
    const finalEmail = clienteEmail || ord?.users?.email || "";
    const finalAddress = clienteDireccion || (ord?.addresses ? [ord.addresses.street, ord.addresses.city].filter(Boolean).join(", ") : "Danlí, El Paraíso, Honduras");

    // Construcción de la lista de productos
    let listaItemsFactura = [];
    if (oiList && oiList.length > 0) {
      listaItemsFactura = oiList.map(it => {
        const prod = it.products || {};
        const q = Number(it.quantity) || 1;
        const p = Number(it.price) || (item.monto / q);
        return {
          quantity: q,
          price: p,
          products: {
            name: prod.name || item.concepto || "Café Cortero",
            presentation: prod.presentation || item.tamano || "Unidad",
            grind_type: prod.grind_type || ""
          }
        };
      });
    } else {
      const q = cantidadComprada > 0 ? cantidadComprada : 1;
      const p = cantidadComprada > 0 ? (item.monto / cantidadComprada) : item.monto;
      listaItemsFactura = [{
        quantity: q,
        price: p,
        products: {
          name: item.concepto || item.categoria || "Café Convencional",
          presentation: item.tamano || "Bolsa",
          grind_type: ""
        }
      }];
    }

    const subtotalCalc = listaItemsFactura.reduce((acc, it) => acc + (it.price * it.quantity), 0) || item.monto;
    const montoTotalCalc = ord?.total ? Number(ord.total) : subtotalCalc;
    const isv15Calc = subtotalCalc * 0.15;
    const envioCalc = (montoTotalCalc > subtotalCalc) ? (montoTotalCalc - subtotalCalc) : 0;
    const letrasTotal = numeroALetras(montoTotalCalc);

    // Objeto compatible con sessionStorage para admin-factura-impresion.html
    const orderForInvoice = {
      id: ord?.id || item.order_id || item.id,
      order_number: numFactura,
      created_at: ord?.created_at || (item.fecha ? `${item.fecha}T${item.hora || '12:00:00'}` : item.created_at),
      status: ord?.status || "confirmed",
      total: montoTotalCalc,
      payment_method: item.metodo_pago || ord?.payment_method || "Efectivo",
      users: {
        name: finalClientName,
        phone: finalPhone,
        email: finalEmail
      },
      address: {
        full_name: finalClientName,
        phone: finalPhone,
        street: finalAddress,
        city: "Danlí",
        state: "El Paraíso",
        country: "Honduras"
      },
      items: listaItemsFactura
    };

    // Guardar en sessionStorage para que admin-factura-impresion.html cargue de inmediato
    sessionStorage.setItem("printOrderData", JSON.stringify(orderForInvoice));

    // BOTÓN "COMPARTIR FACTURA" (sheet-btn-factura)
    const shareBtn = document.getElementById("sheet-btn-factura");
    if (shareBtn) {
      shareBtn.onclick = async () => {
        // Guardar por si abren el link en la misma sesión
        sessionStorage.setItem("printOrderData", JSON.stringify(orderForInvoice));

        const originalContent = shareBtn.innerHTML;
        shareBtn.disabled = true;
        shareBtn.innerHTML = `
          <span class="material-symbols-outlined animate-spin">progress_activity</span>
          <span>Cargando...</span>
        `;

        try {
          const invoicePayload = {
            numFactura,
            fechaStr,
            horaStr,
            finalClientName,
            finalPhone,
            finalEmail,
            finalAddress,
            items: listaItemsFactura,
            subtotalCalc,
            isv15Calc,
            envioCalc,
            montoTotalCalc,
            letrasTotal,
            metodoPago: item.metodo_pago || ord?.payment_method || "Efectivo"
          };

          const blob = await generateInvoiceCanvas(invoicePayload);
          if (!blob) throw new Error("No se pudo generar la imagen de la factura.");

          // Cerrar el panel inferior y abrir la vista previa de la factura
          closeMovementBottomSheet();
          openInvoiceModal(blob, invoicePayload, orderForInvoice);
        } catch (err) {
          console.error("Error al preparar vista previa de factura:", err);
          showDashboardToast("No se pudo cargar la vista de la factura.", "error");
        } finally {
          shareBtn.disabled = false;
          shareBtn.innerHTML = originalContent;
        }
      };
    }

    // BOTÓN EDITAR
    const editBtn = document.getElementById("sheet-btn-edit");
    if (editBtn) {
      editBtn.style.display = isPorCobrar ? "none" : "";
      editBtn.onclick = () => {
        window.location.href = `/pages/admin/finanzas/registrar.html?id=${item.id}`;
      };
    }

    // BOTÓN ELIMINAR
    const deleteBtn = document.getElementById("sheet-btn-delete");
    if (deleteBtn) {
      deleteBtn.style.display = isPorCobrar ? "none" : "";
      deleteBtn.onclick = async () => {
        closeMovementBottomSheet();
        const confirmMsg = item.order_id
          ? "¿Eliminar este movimiento y su pedido asociado de todo el sistema?"
          : "¿Eliminar este movimiento?";
        if (!await showConfirmSnackbar(confirmMsg)) return;
        const { error } = await sb.rpc("delete_finanzas_movement_cascade", { p_movement_id: item.id });
        if (!error) {
          showSnackbar(item.order_id ? "Movimiento y pedido eliminados" : "Movimiento eliminado");
          window.dispatchEvent(new CustomEvent("fin:refresh"));
        } else {
          console.error("Error al eliminar en cascada:", error);
          showSnackbar("Error al eliminar");
        }
      };
    }

    // Desplegar modal
    document.getElementById("fin-sheet-backdrop")?.classList.add("active");
    document.getElementById("fin-bottomsheet")?.classList.add("active");
    document.body.style.overflow = "hidden";
  }

  function closeMovementBottomSheet() {
    document.getElementById("fin-sheet-backdrop")?.classList.remove("active");
    const sheet = document.getElementById("fin-bottomsheet");
    sheet?.classList.remove("active");
    sheet?.classList.remove("expanded");
    document.getElementById("sheet-more-menu")?.classList.remove("open");
    document.getElementById("sheet-more-backdrop")?.classList.remove("open");
    document.getElementById("sheet-more-btn")?.setAttribute("aria-expanded", "false");
    document.body.style.overflow = "";
  }

  function setupBottomSheetListeners() {
    document.getElementById("sheet-close-btn")?.addEventListener("click", closeMovementBottomSheet);
    document.getElementById("fin-sheet-backdrop")?.addEventListener("click", closeMovementBottomSheet);

    // Cerrar con Escape
    window.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        if (document.body.classList.contains("header-search-active")) {
          closeFinanzasSearch();
        }
        closeRegistrarSheet();
        closeMovementBottomSheet();
        closeReportesSheet();
        document.getElementById("fin-invoice-modal-backdrop")?.classList.remove("active");
        document.getElementById("fin-invoice-modal")?.classList.remove("active");
      }
    });

    // Soporte táctil + clic en handle/cabecera para expandir o cerrar
    const sheet = document.getElementById("fin-bottomsheet");
    if (!sheet) return;

    const toggleExpandSheet = () => {
      if (window.innerWidth > 768) return;
      sheet.classList.toggle("expanded");
    };

    sheet.querySelector(".fin-sheet-handle")?.addEventListener("click", toggleExpandSheet);
    sheet.querySelector(".fin-sheet-header")?.addEventListener("click", (e) => {
      if (e.target.closest("#sheet-close-btn") || e.target.closest(".fin-sheet-more-wrap")) return;
      toggleExpandSheet();
    });

    const moreBtn = document.getElementById("sheet-more-btn");
    const moreMenu = document.getElementById("sheet-more-menu");
    const moreBackdrop = document.getElementById("sheet-more-backdrop");
    const closeMoreMenu = () => {
      moreMenu?.classList.remove("open");
      moreBackdrop?.classList.remove("open");
      moreBtn?.setAttribute("aria-expanded", "false");
    };
    moreBtn?.addEventListener("click", (e) => {
      e.stopPropagation();
      const willOpen = !moreMenu?.classList.contains("open");
      moreMenu?.classList.toggle("open", willOpen);
      moreBackdrop?.classList.toggle("open", willOpen);
      moreBtn.setAttribute("aria-expanded", willOpen ? "true" : "false");
    });
    moreBackdrop?.addEventListener("click", (e) => {
      e.stopPropagation();
      closeMoreMenu();
    });
    moreMenu?.querySelectorAll(".fin-sheet-menu-item").forEach((btn) => {
      btn.addEventListener("click", () => closeMoreMenu());
    });
    document.addEventListener("click", (e) => {
      if (moreMenu?.classList.contains("open") && !e.target.closest(".fin-sheet-more-wrap")) {
        closeMoreMenu();
      }
    });

    let startY = 0;
    let currentTranslate = 0;
    let swipeDeltaY = 0;

    sheet.addEventListener("touchstart", (e) => {
      if (sheet.scrollTop > 0) return;
      startY = e.touches[0].clientY;
      swipeDeltaY = 0;
    }, { passive: true });

    sheet.addEventListener("touchmove", (e) => {
      if (sheet.scrollTop > 0) return;
      const touchY = e.touches[0].clientY;
      const deltaY = touchY - startY;
      swipeDeltaY = deltaY;
      if (deltaY > 0) {
        currentTranslate = deltaY;
        sheet.style.transform = `translateY(${deltaY}px)`;
      }
    }, { passive: true });

    sheet.addEventListener("touchend", () => {
      if (swipeDeltaY < -50 && window.innerWidth <= 768) {
        sheet.classList.add("expanded");
      } else if (currentTranslate > 120) {
        closeMovementBottomSheet();
      }
      sheet.style.transform = "";
      currentTranslate = 0;
      swipeDeltaY = 0;
    });
  }

  /* --- MAPEO DE ICONOS DE CATEGORÍAS --- */
  const CATEGORY_ICONS = {
    "Gasolina": "local_gas_station",
    "Aceite": "oil_barrel",
    "Mano de obra": "groups",
    "Gas tostadora": "whatshot",
    "Insumos": "eco",
    "Mantenimiento": "build",
    "Empaque": "inventory_2",
    "Tienda": "shopping_bag",
    "Café Trillado": "local_cafe",
    "Café Tostado": "local_fire_department",
    "Café Molido": "blender",
    "Todo en Uno": "all_inclusive",
    "Pedidos en Línea": "orders",
    "Pedido POS": "point_of_sale",
    "Otros": "more_horiz",
  };

  /* --- FAB FIJO ESTÁTICO + BOTTOM SHEET DE REGISTRO --- */
  function setupFabScroll() {
    const fab = els.fab();
    if (!fab) return;
    fab.classList.remove("collapsed");
  }

  function restoreBodyOverflowIfIdle() {
    const anyOpen =
      document.getElementById("fin-reportes-sheet")?.classList.contains("active") ||
      document.getElementById("fin-movimientos-sheet")?.classList.contains("active") ||
      document.getElementById("fin-bottomsheet")?.classList.contains("active") ||
      document.getElementById("fin-registrar-sheet")?.classList.contains("active") ||
      document.body.classList.contains("header-search-active");
    if (!anyOpen) document.body.style.overflow = "";
  }

  function openRegistrarSheet() {
    const backdrop = document.getElementById("fin-registrar-backdrop");
    const sheet = document.getElementById("fin-registrar-sheet");
    const iframe = document.getElementById("fin-registrar-iframe");
    if (!sheet || !iframe) return;

    iframe.src = `/pages/admin/finanzas/registrar.html?embedded=1&_=${Date.now()}`;
    backdrop?.classList.add("active");
    sheet.classList.add("active");
    sheet.setAttribute("aria-hidden", "false");
    document.body.style.overflow = "hidden";
  }

  function closeRegistrarSheet() {
    const backdrop = document.getElementById("fin-registrar-backdrop");
    const sheet = document.getElementById("fin-registrar-sheet");
    if (!sheet) return;
    backdrop?.classList.remove("active");
    sheet.classList.remove("active");
    sheet.setAttribute("aria-hidden", "true");
    restoreBodyOverflowIfIdle();
  }

  function bindSheetDragToClose(sheet, dragZone, closeBtnSelector, onClose) {
    if (!sheet || !dragZone) return;
    let startY = 0;
    let deltaY = 0;
    let dragging = false;

    const onStart = (clientY, target) => {
      if (window.innerWidth >= 769) return false;
      if (closeBtnSelector && target?.closest(closeBtnSelector)) return false;
      startY = clientY;
      deltaY = 0;
      dragging = true;
      sheet.style.transition = "none";
      return true;
    };

    const onMove = (clientY) => {
      if (!dragging) return;
      deltaY = clientY - startY;
      if (deltaY > 0) {
        sheet.style.transform = `translateY(${deltaY}px)`;
      }
    };

    const onEnd = () => {
      if (!dragging) return;
      dragging = false;
      sheet.style.transition = "";
      sheet.style.transform = "";

      if (deltaY > 110) {
        onClose();
      }
      deltaY = 0;
    };

    dragZone.addEventListener("touchstart", (e) => onStart(e.touches[0].clientY, e.target), { passive: true });
    dragZone.addEventListener("touchmove", (e) => onMove(e.touches[0].clientY), { passive: true });
    dragZone.addEventListener("touchend", onEnd);

    dragZone.addEventListener("mousedown", (e) => {
      if (e.button !== 0) return;
      onStart(e.clientY, e.target);
    });
    window.addEventListener("mousemove", (e) => {
      if (dragging) onMove(e.clientY);
    });
    window.addEventListener("mouseup", onEnd);
  }

  function setupRegistrarBottomSheet() {
    const fab = document.getElementById("fin-fab");
    fab?.addEventListener("click", (e) => {
      e.preventDefault();
      openRegistrarSheet();
    });

    document.getElementById("btn-desktop-nuevo-movimiento")?.addEventListener("click", openRegistrarSheet);
    document.getElementById("btn-close-registrar")?.addEventListener("click", closeRegistrarSheet);
    document.getElementById("fin-registrar-backdrop")?.addEventListener("click", closeRegistrarSheet);

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        closeRegistrarSheet();
      }
    });

    // Soporte táctil y mouse para cerrar deslizando hacia abajo desde la cabecera del Bottom Sheet
    bindSheetDragToClose(
      document.getElementById("fin-registrar-sheet"),
      document.getElementById("registrar-sheet-drag-zone"),
      "#btn-close-registrar",
      closeRegistrarSheet
    );

    window.addEventListener("message", async (e) => {
      if (e.data && e.data.type === "fin:movement-saved") {
        closeRegistrarSheet();
        showSnackbar("✓ Movimiento guardado");
        await cargarDashboard();
      }
    });
  }

  /* --- M3 FOCUSED SEARCH VIEW EN HEADER --- */
  function escapeSearchHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function normSearchStr(str) {
    return String(str || "")
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .trim();
  }

  function highlightSearchMatch(text, query) {
    const raw = String(text || "");
    if (!raw || !query) return escapeSearchHtml(raw);
    const normText = normSearchStr(raw);
    const normQuery = normSearchStr(query);
    const idx = normQuery ? normText.indexOf(normQuery) : -1;
    if (idx === -1) return escapeSearchHtml(raw);
    const before = escapeSearchHtml(raw.slice(0, idx));
    const match = escapeSearchHtml(raw.slice(idx, idx + query.length));
    const after = escapeSearchHtml(raw.slice(idx + query.length));
    return `${before}<mark class="search-highlight">${match}</mark>${after}`;
  }

  function getFinRecentSearches() {
    try {
      return JSON.parse(localStorage.getItem("fin_recent_searches") || "[]");
    } catch {
      return [];
    }
  }

  function saveFinRecentSearch(term) {
    const clean = String(term || "").trim();
    if (!clean) return;
    try {
      const next = getFinRecentSearches().filter((s) => s.toLowerCase() !== clean.toLowerCase());
      next.unshift(clean);
      localStorage.setItem("fin_recent_searches", JSON.stringify(next.slice(0, 6)));
    } catch {}
  }

  function ensureHeaderSearchInjected() {
    const slot = document.getElementById("header-search-slot");
    if (!slot) return false;
    if (!document.getElementById("header-search-input")) {
      slot.innerHTML = `
        <div class="header-search-wrap">
          <div class="header-search-box">
            <span class="material-symbols-outlined search-icon btn-back-mode" id="fin-header-search-back" role="button" tabindex="0" aria-label="Volver">arrow_back</span>
            <input type="text" id="header-search-input" placeholder="Categoría, nota o monto (L)..." autocomplete="off" />
          </div>
          <div class="header-search-surface" id="header-search-surface">
            <div class="search-surface-content" id="search-surface-content"></div>
          </div>
        </div>
      `;
    }
    return true;
  }

  function renderFinSearchItem(item, query = "") {
    const isIngreso = item.tipo === "ingreso";
    const isAhorro = item.tipo === "ahorro";
    const isPrestamo = item.tipo === "prestamo";
    const sign = isIngreso ? "+" : isAhorro ? "+" : isPrestamo ? (/abono|devoluci/i.test(item.categoria || "") ? "+" : "-") : "-";
    const color = isIngreso ? "#2E7D32" : isAhorro ? "#512615" : isPrestamo ? "#1976D2" : "#C62828";
    const bg = isIngreso ? "#E8F5E9" : isAhorro ? "#F3ECE9" : "#FDECEC";
    const icon = CATEGORY_ICONS[item.categoria] || (isIngreso ? "north_east" : isAhorro ? "savings" : "south_east");
    const catHtml = highlightSearchMatch(formatMovimientoTitulo(item.categoria), query);
    const subText = String(item.notas || "")
      .replace(/\[fm_json:\{[\s\S]*?\}\]/g, "")
      .replace(/\[fm_ref:[^\]]+\]/g, "")
      .trim() || item.concepto || item.fecha || "Sin notas";
    const subHtml = highlightSearchMatch(subText, query);

    return `
      <div class="search-result-item fin-search-mov-item" data-mov-id="${escapeSearchHtml(item.id)}" tabindex="0" role="button">
        <div class="search-item-avatar">
          <div class="search-item-avatar-init" style="background:${bg};color:${color};">
            <span class="material-symbols-outlined" style="font-size:19px;">${icon}</span>
          </div>
        </div>
        <div class="search-item-info">
          <div class="search-item-name">${catHtml}</div>
          <div class="search-item-email">${subHtml}</div>
        </div>
        <span class="font-mono" style="font-size:12.5px;font-weight:700;color:${color};white-space:nowrap;">${sign} L ${fmtSoloNum(item.monto)}</span>
        <span class="material-symbols-outlined search-item-arrow">chevron_right</span>
      </div>
    `;
  }

  function bindSearchSurfaceEvents() {
    const content = document.getElementById("search-surface-content");
    if (!content) return;

    content.querySelectorAll(".search-quick-chip").forEach((chip) => {
      chip.addEventListener("click", () => {
        const filterVal = chip.dataset.filter || "ambos";
        closeFinanzasSearch();
        seleccionarRubro(filterVal === "ambos" ? "all" : filterVal);
        openMovimientosSheet();
      });
    });

    content.querySelectorAll(".search-suggestion-item").forEach((el) => {
      el.addEventListener("click", () => {
        const q = el.dataset.query || "";
        const input = document.getElementById("header-search-input");
        if (input) {
          input.value = q;
          input.focus();
          saveFinRecentSearch(q);
          renderFinSearchSurface();
        }
      });
    });

    content.querySelectorAll(".fin-search-mov-item").forEach((el) => {
      el.addEventListener("click", () => {
        const id = el.dataset.movId;
        const item = movimientos.find((m) => String(m.id) === String(id));
        if (item) {
          saveFinRecentSearch(item.categoria || item.notas || "");
          closeFinanzasSearch();
          openMovementBottomSheet(item);
        }
      });
    });

    content.querySelector(".btn-clear-search-query")?.addEventListener("click", () => {
      const input = document.getElementById("header-search-input");
      if (input) {
        input.value = "";
        input.focus();
        renderFinSearchSurface();
      }
    });
  }

  function renderFinSearchSurface() {
    const content = document.getElementById("search-surface-content");
    const input = document.getElementById("header-search-input");
    if (!content) return;

    const query = (input?.value || "").trim();
    const normQ = normSearchStr(query);

    if (!normQ) {
      const recents = getFinRecentSearches();
      const defaults = ["Pedido POS", "Venta de café", "Empaque", "Gas tostadora"];
      const suggestions = recents.length ? recents : defaults;
      const suggestedMovs = movimientos.slice(0, 5);

      let html = `
        <div class="search-section">
          <div class="search-section-header">
            <span class="material-symbols-outlined header-icon">tune</span>
            <span>Filtros rápidos</span>
          </div>
          <div class="search-chips-row">
            <button type="button" class="search-quick-chip" data-filter="ambos">
              <span class="material-symbols-outlined">receipt_long</span>
              <span>Todos</span>
            </button>
            <button type="button" class="search-quick-chip" data-filter="ingreso">
              <span class="material-symbols-outlined">trending_up</span>
              <span>Ingresos</span>
            </button>
            <button type="button" class="search-quick-chip" data-filter="ahorro">
              <span class="material-symbols-outlined">savings</span>
              <span>Ahorro</span>
            </button>
            <button type="button" class="search-quick-chip" data-filter="egreso">
              <span class="material-symbols-outlined">trending_down</span>
              <span>Egresos</span>
            </button>
          </div>
        </div>

        <div class="search-section">
          <div class="search-section-header">
            <span class="material-symbols-outlined header-icon">history</span>
            <span>${recents.length ? "Búsquedas recientes" : "Sugerencias de búsqueda"}</span>
          </div>
          <div class="search-suggestions-list">
            ${suggestions.map((s) => `
              <div class="search-suggestion-item" data-query="${escapeSearchHtml(s)}" tabindex="0" role="button">
                <span class="material-symbols-outlined item-icon">history</span>
                <span class="item-text">${escapeSearchHtml(s)}</span>
                <span class="material-symbols-outlined item-action">north_west</span>
              </div>
            `).join("")}
          </div>
        </div>
      `;

      if (suggestedMovs.length > 0) {
        html += `
          <div class="search-section">
            <div class="search-section-header">
              <span class="material-symbols-outlined header-icon">payments</span>
              <span>Movimientos sugeridos</span>
            </div>
            <div class="search-results-list">
              ${suggestedMovs.map((m) => renderFinSearchItem(m, "")).join("")}
            </div>
          </div>
        `;
      }

      content.innerHTML = html;
      bindSearchSurfaceEvents();
      return;
    }

    const tokens = normQ.split(/\s+/).filter(Boolean);
    const matches = movimientos.filter((r) => {
      const hay = normSearchStr(`${r.categoria || ""} ${r.notas || r.concepto || ""} ${r.monto || ""} ${fmtSoloNum(r.monto)} ${r.fecha || ""}`);
      return tokens.every((t) => hay.includes(t));
    });

    if (!matches.length) {
      content.innerHTML = `
        <div class="search-empty-state">
          <span class="material-symbols-outlined empty-icon">search_off</span>
          <p class="empty-title">Sin resultados</p>
          <p class="empty-subtitle">No se encontraron movimientos para "<strong>${escapeSearchHtml(query)}</strong>"</p>
          <button type="button" class="btn-clear-search-query">Borrar búsqueda</button>
        </div>
      `;
      bindSearchSurfaceEvents();
      return;
    }

    content.innerHTML = `
      <div class="search-section">
        <div class="search-section-header">
          <span class="material-symbols-outlined header-icon">search</span>
          <span>Resultados (${matches.length})</span>
        </div>
        <div class="search-results-list">
          ${matches.slice(0, 25).map((m) => renderFinSearchItem(m, query)).join("")}
        </div>
      </div>
    `;
    bindSearchSurfaceEvents();
  }

  function openFinanzasSearch() {
    if (!ensureHeaderSearchInjected()) return;
    const header = document.getElementById("main-header") || document.querySelector("header.header-fixed");
    const surface = document.getElementById("header-search-surface");
    const input = document.getElementById("header-search-input");

    header?.classList.add("header-search-active");
    document.body.classList.add("header-search-active");
    surface?.classList.add("active");
    document.body.style.overflow = "hidden";

    renderFinSearchSurface();
    setTimeout(() => input?.focus(), 40);
  }

  function closeFinanzasSearch() {
    const header = document.getElementById("main-header") || document.querySelector("header.header-fixed");
    const surface = document.getElementById("header-search-surface");
    const input = document.getElementById("header-search-input");

    if (input) {
      input.value = "";
      input.blur();
    }
    header?.classList.remove("header-search-active");
    document.body.classList.remove("header-search-active");
    surface?.classList.remove("active");
    restoreBodyOverflowIfIdle();
  }

  function setupFinanzasFocusedSearch() {
    ensureHeaderSearchInjected();
    document.addEventListener("header:ready", ensureHeaderSearchInjected);

    document.addEventListener("click", (e) => {
      if (e.target.closest("#header-fin-search-btn")) {
        e.preventDefault();
        openFinanzasSearch();
        return;
      }
      if (e.target.closest("#fin-header-search-back") || e.target.closest(".search-icon.btn-back-mode")) {
        e.preventDefault();
        e.stopPropagation();
        closeFinanzasSearch();
      }
    });

    document.addEventListener("input", (e) => {
      if (e.target && e.target.id === "header-search-input") {
        renderFinSearchSurface();
      }
    });
  }

  /* --- INICIALIZACIÓN --- */
  async function init() {
    const user = JSON.parse(localStorage.getItem("cortero_user") || "null");
    if (!user || user.rol !== "admin") {
      console.warn("📊 Dashboard: usuario no es admin o no encontrado");
      return;
    }

    periodo = localStorage.getItem("fin_periodo") || "semana";

    // Segmentos de Período (Día / Semana / Mes) sincronizados entre Dashboard y Reportes
    els.segBtns().forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.periodo === periodo);
      btn.addEventListener("click", async () => {
        periodo = btn.dataset.periodo;
        els.segBtns().forEach((b) => b.classList.toggle("active", b.dataset.periodo === periodo));
        periodoOffset = 0;
        localStorage.setItem("fin_periodo", periodo);
        await cargarDashboard();
      });
    });

    // Flechas de navegación de período (Dashboard + Reportes + Movimientos)
    const goPrevPeriodo = async () => { periodoOffset--; await cargarDashboard(); };
    const goNextPeriodo = async () => { periodoOffset++; await cargarDashboard(); };
    document.getElementById("periodo-prev")?.addEventListener("click", goPrevPeriodo);
    document.getElementById("periodo-next")?.addEventListener("click", goNextPeriodo);
    document.getElementById("rep-periodo-prev")?.addEventListener("click", goPrevPeriodo);
    document.getElementById("rep-periodo-next")?.addEventListener("click", goNextPeriodo);
    document.getElementById("mov-periodo-prev")?.addEventListener("click", goPrevPeriodo);
    document.getElementById("mov-periodo-next")?.addEventListener("click", goNextPeriodo);
    document.getElementById("mobile-date-prev")?.addEventListener("click", () => shiftMobileDateBlock(-1));
    document.getElementById("mobile-date-next")?.addEventListener("click", () => shiftMobileDateBlock(1));
    document.getElementById("rep-date-prev")?.addEventListener("click", () => shiftMobileDateBlock(-1));
    document.getElementById("rep-date-next")?.addEventListener("click", () => shiftMobileDateBlock(1));

    // Botón "Ver todo" en Movimientos
    document.getElementById("btn-ver-todo-movs")?.addEventListener("click", (e) => {
      const btn = e.currentTarget;
      const hadRestrictedFilter = filtro !== "ambos" || activeRubro !== "all" || busqueda.trim() !== "";

      if (hadRestrictedFilter) {
        busqueda = "";
        const searchInput = document.getElementById("fin-search-input");
        if (searchInput) searchInput.value = "";
        verTodoMovs = true;
        seleccionarRubro("all");
      } else {
        verTodoMovs = !verTodoMovs;
      }

      btn.textContent = verTodoMovs ? "Ver menos" : "Ver todo";
      btn.classList.toggle("active", verTodoMovs);
      pagina = 1;
      renderHistorial(movimientos);

      if (verTodoMovs) {
        showSnackbar(
          movimientos.length
            ? `Mostrando todos los movimientos (${movimientos.length})`
            : "Mostrando todos los rubros (sin movimientos en este período)"
        );
        document.getElementById("fin-historial-list")?.scrollIntoView({ behavior: "smooth", block: "nearest" });
      } else {
        showSnackbar(`Vista paginada (${REGS_POR_PAGINA} por página)`);
      }
    });

    // Chips de filtro horizontal
    els.filterChips().forEach((chip) => {
      chip.addEventListener("click", () => {
        els.filterChips().forEach((c) => c.classList.remove("active"));
        chip.classList.add("active");
        filtro = chip.dataset.filter;
        activeRubro = filtro === "ambos" ? "all" : filtro;
        actualizarActivePill();
        renderDonut360();
        pagina = 1;
        renderHistorial(movimientos);
      });
    });

    // Barra de búsqueda interna (respaldo si existe)
    document.getElementById("fin-search-input")?.addEventListener("input", (e) => {
      busqueda = e.target.value;
      pagina = 1;
      renderHistorial(movimientos);
    });

    document.getElementById("fin-search-clear")?.addEventListener("click", () => {
      const input = document.getElementById("fin-search-input");
      if (!input) return;
      input.value = "";
      busqueda = "";
      pagina = 1;
      renderHistorial(movimientos);
      input.focus();
    });

    // Paginación
    document.getElementById("pag-prev")?.addEventListener("click", () => {
      if (pagina > 1) { pagina--; renderHistorial(movimientos); }
    });
    document.getElementById("pag-next")?.addEventListener("click", () => {
      pagina++; renderHistorial(movimientos);
    });

    // Exportación a Excel
    document.getElementById("btn-exportar")?.addEventListener("click", () => {
      const active = document.querySelector(".fin-filter-chips .fin-chip.active");
      const label = active?.dataset?.filter || "ambos";

      let filtered = movimientos;
      if (label === "ingreso") filtered = movimientos.filter((r) => r.tipo === "ingreso");
      else if (label === "egreso") filtered = movimientos.filter((r) => r.tipo === "egreso");
      else if (label === "ahorro") filtered = movimientos.filter((r) => r.tipo === "ahorro");

      if (filtered.length === 0) { showSnackbar("No hay datos para exportar"); return; }

      const periodoLabel = document.querySelector(".fin-periodo-label")?.textContent || "";
      const { ingTotal, egrTotal, ahrTotal, saldoActual } = currentTotals;

      const rows = [
        ["Reporte de Finanzas - Café Cortero"],
        [`Período: ${periodoLabel}`],
        [`Ingresos Totales: HNL ${ingTotal.toFixed(2)}`, `Egresos Totales: HNL ${egrTotal.toFixed(2)}`, `Ahorro: HNL ${ahrTotal.toFixed(2)}`, `Saldo Actual: HNL ${saldoActual.toFixed(2)}`],
        [],
        ["Fecha Completa", "Tipo", "Categoría", "Descripción / Notas", "Monto"],
      ];

      filtered.forEach((r) => {
        rows.push([
          new Date(r.fecha + "T" + (r.hora || "00:00:00")).toLocaleString("es-HN"),
          r.tipo === "ingreso" ? "Ingreso" : r.tipo === "ahorro" ? "Ahorro" : "Egreso",
          r.categoria,
          r.notas || r.concepto || "",
          Number(r.monto),
        ]);
      });

      const ws = XLSX.utils.aoa_to_sheet(rows);
      const colCount = rows[4].length;
      const colWidths = [];
      for (let c = 0; c < colCount; c++) {
        let maxLen = 0;
        rows.forEach((r) => {
          const val = r[c] != null ? String(r[c]) : "";
          maxLen = Math.max(maxLen, val.length);
        });
        colWidths.push({ wch: Math.max(maxLen, 10) + 2 });
      }
      ws["!cols"] = colWidths;
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, "Historial");
      const map = { ambos: "Ambos", ingreso: "Ingresos", egreso: "Egresos", ahorro: "Ahorro" };
      XLSX.writeFile(wb, `reporte_finanzas_${map[label]}_${new Date().toISOString().slice(0, 10)}.xlsx`);
    });

    // Conmutador de Vistas, Bottom Sheets, FAB y Focused Search
    setupViewToggle();
    setupBottomSheetListeners();
    setupRegistrarBottomSheet();
    setupFinanzasFocusedSearch();

    // FAB scroll
    setupFabScroll();

    // Cargar dashboard y sincronizar layout desktop
    await cargarDashboard();
    syncDesktopLayoutState();

    window.addEventListener("resize", () => {
      syncDesktopLayoutState();
    });

    // Eventos de reactivación / refresh
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible") cargarDashboard();
    });
    window.addEventListener("pageshow", (e) => {
      if (e.persisted) cargarDashboard();
    });
    window.addEventListener("fin:refresh", () => cargarDashboard());
  }

  document.addEventListener("DOMContentLoaded", () => init().catch(console.error));
})();
