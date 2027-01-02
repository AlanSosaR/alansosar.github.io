/* ============================================================
   FINANZAS — REGISTRAR | CAFÉ CORTERO
   ============================================================ */

console.log("✏️ finanzas/registrar.js — INIT");

(() => {
  const sb = window.supabaseClient;
  if (!sb) throw new Error("❌ Supabase no inicializado");

  const CATEGORIAS = {
    ingreso: [
      { icon: "point_of_sale", label: "Venta en local · Café Convencional" },
      { icon: "local_shipping", label: "Venta Mayorista · Grano Oro" },
      { icon: "local_cafe", label: "Café Trillado" },
      { icon: "blender", label: "Café Molido" },
      { icon: "local_fire_department", label: "Café Tostado" },
      { icon: "all_inclusive", label: "Todo en Uno" },
      { icon: "workspace_premium", label: "Café Finca La Rosa" },
      { icon: "orders", label: "Pedidos en Línea" },
      { icon: "payments", label: "Otros Ingresos de Finca" },
    ],
    ahorro: [
      { icon: "savings", label: "Ahorro General" },
      { icon: "savings", label: "Fondo de Reserva Cosecha" },
      { icon: "precision_manufacturing", label: "Mantenimiento Beneficio" },
      { icon: "park", label: "Inversión Renovación Lotes" },
      { icon: "account_balance", label: "Ahorro Bancario Cortero" },
      { icon: "account_balance", label: "Fondo de Emergencia" },
      { icon: "flag", label: "Meta de Ahorro" },
    ],
    egreso: [
      { icon: "local_cafe", label: "Pago por café" },
      { icon: "groups", label: "Pago de Jornales · Corte" },
      { icon: "science", label: "Fertilizantes e Insumos" },
      { icon: "inventory_2", label: "Empaque y Bolsas 1 lb" },
      { icon: "local_gas_station", label: "Transporte y Combustible" },
      { icon: "local_gas_station", label: "Gasolina" },
      { icon: "oil_barrel", label: "Aceite motor" },
      { icon: "groups", label: "Mano de obra" },
      { icon: "whatshot", label: "Gas tostadora" },
      { icon: "eco", label: "Insumos" },
      { icon: "build", label: "Mantenimiento" },
      { icon: "shopping_bag", label: "Tienda" },
      { icon: "more_horiz", label: "Otros" },
    ],
    prestamo: [
      { icon: "shopping_basket", label: "Préstamo a finca · Corta de café" },
      { icon: "local_cafe", label: "Préstamo a finca · Pago por café" },
      { icon: "groups", label: "Préstamo a finca · Mano de obra" },
      { icon: "eco", label: "Préstamo a finca · Insumos" },
      { icon: "payments", label: "Abono / Devolución de finca" },
      { icon: "account_balance", label: "Otros préstamos" },
    ],
  };

  function getTipoMeta(t) {
    if (t === "ingreso") return { color: "#377b4c", tint: "#E8F3EB", tintSheet: "#EBF5EE", label: "Ingreso", cls: "primary", pill: "ingreso", dash: "rgba(55, 123, 76, 0.45)" };
    if (t === "ahorro") return { color: "#512615", tint: "#F3ECE9", tintSheet: "#F3ECE9", label: "Ahorro", cls: "secondary", pill: "ahorro", dash: "rgba(81, 38, 21, 0.45)" };
    if (t === "prestamo") return { color: "#1976D2", tint: "#E8F1FB", tintSheet: "#E8F1FB", label: "Préstamo", cls: "info", pill: "prestamo", dash: "rgba(25, 118, 210, 0.45)" };
    return { color: "#C62828", tint: "#FDECEC", tintSheet: "#FDECEC", label: "Gasto", cls: "error", pill: "gasto", dash: "rgba(198, 40, 40, 0.45)" };
  }

  const CATEGORIAS_DEFAULT = new Set(
    Object.values(CATEGORIAS).flatMap((c) => c.map((x) => x.label))
  );
  const CATEGORIAS_CUSTOM = []; // { tipo, label }

  const PRECIOS_CAFE = {
    "Café Molido": 3,
    "Café Trillado": 3,
    "Café Tostado": 7,
    "Todo en Uno": 13,
  };

  const SERVICE_UUID_TO_LABEL = {
    "00000000-0000-4000-8000-000000000001": "Café Trillado",
    "00000000-0000-4000-8000-000000000002": "Café Tostado",
    "00000000-0000-4000-8000-000000000003": "Café Molido",
    "00000000-0000-4000-8000-000000000005": "Todo en Uno",
  };

  const PRECIOS_FINCA = {
    "Premium": 150,
    "Tradicional": 100,
  };

  const CATEGORIA_FINCA = "Café Finca La Rosa";
  const CATEGORIA_CORTA = "Préstamo a finca · Corta de café";

  function isCategoriaCafe(label) {
    return label in PRECIOS_CAFE;
  }

  function isCategoriaFinca(label) {
    return label === CATEGORIA_FINCA;
  }

  function isCategoriaCorta(label) {
    return label === CATEGORIA_CORTA;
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

  function toUnicodeFracDisplay(rawNum) {
    const whole = Math.floor(rawNum + 1e-6);
    const frac = rawNum - whole;
    if (frac < 1e-4) return String(whole);
    const fracs = [[0.25, "¼"], [0.5, "½"], [0.75, "¾"], [0.125, "⅛"], [0.375, "⅜"], [0.625, "⅝"], [0.875, "⅞"]];
    for (const [dec, txt] of fracs) {
      if (Math.abs(frac - dec) < 0.01) return whole > 0 ? `${whole} ${txt}` : txt;
    }
    return String(Number(rawNum.toFixed(2)));
  }

  function parseLatasInput(raw) {
    const s = normalizeUnicodeFracs(raw).trim().replace(/,/g, ".");
    if (!s) return null;
    // Mixto: "29 1/2" o "29 y 1/2"
    let m = s.match(/(\d+(?:\.\d+)?)\s*(?:latas?\s*)?(?:y|\+|&|\s)\s*(\d+)\s*\/\s*(\d+)/i);
    if (m) {
      const whole = parseFloat(m[1]);
      const num = parseFloat(m[2]);
      const den = parseFloat(m[3]);
      if (Number.isFinite(whole) && Number.isFinite(num) && Number.isFinite(den) && den > 0) {
        const val = whole + num / den;
        return { display: toUnicodeFracDisplay(val), value: val };
      }
    }
    // Fracción simple: "1/2", "3/4"
    m = s.match(/(\d+)\s*\/\s*(\d+)/);
    if (m) {
      const num = parseFloat(m[1]);
      const den = parseFloat(m[2]);
      if (Number.isFinite(num) && Number.isFinite(den) && den > 0) {
        const val = num / den;
        return { display: toUnicodeFracDisplay(val), value: val };
      }
    }
    // Decimal o entero: "28.25", "4"
    m = s.match(/(\d+(?:\.\d+)?)/);
    if (m) {
      const val = parseFloat(m[1]);
      if (Number.isFinite(val)) {
        return { display: toUnicodeFracDisplay(val), value: val };
      }
    }
    return null;
  }

  function formatLatasEnTexto(text) {
    return String(text || "").replace(/(\d+(?:[.,]\d+)?)(\s*latas?)/gi, (_, numStr, unit) => {
      const n = parseFloat(numStr.replace(",", "."));
      if (!Number.isFinite(n)) return `${numStr}${unit}`;
      return `${toUnicodeFracDisplay(n)}${unit}`;
    });
  }

  function extractLatasDisplay(text) {
    const s = normalizeUnicodeFracs(text);
    if (!s) return "";
    // "29 latas y 1/2", "29 y 1/2 latas", "29 1/2 latas"
    let m = s.match(/(\d+(?:\.\d+)?)\s*(?:latas?\s*)?(?:y|\+)\s*(\d+)\s*\/\s*(\d+)/i);
    if (m && parseFloat(m[3]) > 0) return toUnicodeFracDisplay(parseFloat(m[1]) + parseFloat(m[2]) / parseFloat(m[3]));
    m = s.match(/(\d+(?:\.\d+)?)\s+(\d+)\s*\/\s*(\d+)\s*latas?/i);
    if (m && parseFloat(m[3]) > 0) return toUnicodeFracDisplay(parseFloat(m[1]) + parseFloat(m[2]) / parseFloat(m[3]));
    // "1/2 lata"
    m = s.match(/(\d+)\s*\/\s*(\d+)\s*latas?/i);
    if (m && parseFloat(m[2]) > 0) return toUnicodeFracDisplay(parseFloat(m[1]) / parseFloat(m[2]));
    // "28.25 latas" o "4 latas" -> convierte decimales exactos (.25, .5, .75) a fracción
    m = s.match(/(\d+(?:[.,]\d+)?)\s*latas?/i);
    if (m) {
      const rawNum = parseFloat(m[1].replace(",", "."));
      if (Number.isFinite(rawNum)) return toUnicodeFracDisplay(rawNum);
      return m[1].replace(",", ".");
    }
    return "";
  }

  function formatDateCompact(dateObj) {
    if (!dateObj || Number.isNaN(dateObj.getTime())) return "";
    const d = String(dateObj.getDate()).padStart(2, "0");
    const m = String(dateObj.getMonth() + 1).padStart(2, "0");
    const y = dateObj.getFullYear();
    return `${d}/${m}/${y}`;
  }

  function fmtMonto(n) {
    const num = Number(n) || 0;
    const fixed = num.toFixed(2);
    const parts = fixed.split(".");
    parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ",");
    return `HNL ${parts.join(".")}`;
  }

  function showSnackbar(msg, type = "success") {
    let el = document.getElementById("snackbar");
    if (!el) {
      el = document.createElement("div");
      el.id = "snackbar";
      el.style.cssText =
        "position:fixed;left:50%;bottom:88px;transform:translateX(-50%);z-index:99999;max-width:calc(100vw - 32px);padding:12px 18px;border-radius:14px;font-family:'Poppins',sans-serif;font-size:13px;font-weight:600;color:#FFFFFF;box-shadow:0 8px 24px rgba(0,0,0,0.22);text-align:center;transition:opacity 0.25s ease,transform 0.25s ease;pointer-events:none;opacity:0;";
      document.body.appendChild(el);
    }
    const bg = type === "error" ? "#C62828" : type === "warn" ? "#F9A825" : "#377b4c";
    el.textContent = msg;
    el.style.background = bg;
    el.style.color = type === "warn" ? "#2B2B2B" : "#FFFFFF";
    el.style.opacity = "1";
    el.style.transform = "translateX(-50%) translateY(0)";
    el.className = `snackbar show ${type || ""}`;
    clearTimeout(el._hideTimer);
    el._hideTimer = setTimeout(() => {
      el.style.opacity = "0";
      el.classList.remove("show", "success", "error", "warn");
    }, 4500);
  }

  function initUnifiedForm() {
    const user = JSON.parse(localStorage.getItem("cortero_user") || "null");
    if (!user || user.rol !== "admin") {
      showSnackbar("Inicia sesión como administrador para registrar movimientos.", "warn");
      return;
    }

    let tipo = "ingreso";
    let categoriaSeleccionada = null;
    let metodoPago = "Efectivo";
    let montoValor = 0;

    const montoInput = document.getElementById("fin-monto-input");
    const conceptoInput = document.getElementById("fin-concepto");
    const trigger = document.getElementById("fin-cat-trigger");
    const menu = document.getElementById("fin-cat-menu");
    const mpTrigger = document.getElementById("fin-metodo-pago-trigger");
    const mpMenu = document.getElementById("fin-metodo-pago-menu");
    const fechaInput = document.getElementById("fin-fecha");
    const fechaDisplay = document.getElementById("fin-fecha-display");
    const fechaWrapper = document.getElementById("fin-fecha-wrapper");
    const guardarBtn = document.getElementById("fin-guardar-btn");
    const toggleBtns = document.querySelectorAll(".fin-tipo-btn");
    const cafeFields = document.getElementById("fin-cafe-fields");
    const cantidadInput = document.getElementById("fin-cantidad-libras");
    const precioInput = document.getElementById("fin-precio-libra");
    const cortaFields = document.getElementById("fin-corta-fields");
    const latasInput = document.getElementById("fin-cantidad-latas");
    const fincaFields = document.getElementById("fin-finca-fields");
    const unidadesInput = document.getElementById("fin-unidades-vendidas");
    let tamanoSeleccionado = "";
    const tamTrigger = document.getElementById("fin-tamano-trigger");
    const tamMenu = document.getElementById("fin-tamano-menu");
    let presentacionSeleccionada = "";
    let tipoCafeSeleccionado = "";
    const presTrigger = document.getElementById("fin-presentacion-trigger");
    const presMenu = document.getElementById("fin-presentacion-menu");
    const tipoTrigger = document.getElementById("fin-tipo-cafe-trigger");
    const tipoMenu = document.getElementById("fin-tipo-cafe-menu");
    const variedadSection = document.getElementById("fin-variedad-section");
    const pagoVarWrapper = document.getElementById("fin-pago-variedad-wrapper");
    let variedadSeleccionada = "";
    const varTrigger = document.getElementById("fin-variedad-trigger");
    const varMenu = document.getElementById("fin-variedad-menu");

    // Default date
    if (fechaInput && fechaDisplay) {
      const hoy = new Date();
      const iso = `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, "0")}-${String(hoy.getDate()).padStart(2, "0")}`;
      fechaInput.value = iso;
      fechaDisplay.value = formatDateCompact(hoy);

      function abrirDatePicker() {
        if (window.initM3DatePicker) {
          window.initM3DatePicker({
            inputDisplay: fechaDisplay,
            inputHidden: fechaInput,
            onSelect: () => validarForm()
          });
        }
      }

      fechaWrapper?.addEventListener("click", abrirDatePicker);
    }

    // Load edit data
    const params = new URLSearchParams(window.location.search);
    const editId = params.get("id");

    // Cargar precios globales de servicios desde Supabase (products)
    (async () => {
      try {
        const ids = Object.keys(SERVICE_UUID_TO_LABEL);
        const { data, error } = await sb
          .from("products")
          .select("id, price")
          .in("id", ids);
        if (error || !Array.isArray(data)) return;
        data.forEach((row) => {
          const lbl = SERVICE_UUID_TO_LABEL[row.id];
          const num = Number(row.price);
          if (lbl && Number.isFinite(num) && num >= 0) {
            PRECIOS_CAFE[lbl] = num;
          }
        });
        if (!editId && categoriaSeleccionada && isCategoriaCafe(categoriaSeleccionada) && precioInput) {
          precioInput.value = Number(PRECIOS_CAFE[categoriaSeleccionada]).toFixed(2);
          recalcularMontoCafe();
        }
      } catch (err) {
        console.warn("No se pudieron cargar precios globales de servicios:", err);
      }
    })();

    if (editId) {
      (async () => {
        const { data, error } = await sb.from("finanzas_movimientos").select("*").eq("id", editId).single();
        if (error || !data) return;
        document.querySelector(".fin-title").textContent = "Editar Registro";
        tipo = data.tipo;
        updateTipo(data.tipo);
        montoInput.value = Number(data.monto).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
        montoValor = data.monto;
        conceptoInput.value = isCategoriaCorta(data.categoria) ? formatLatasEnTexto(data.concepto) : data.concepto;
        fechaInput.value = data.fecha;
        fechaDisplay.value = formatDateCompact(new Date(data.fecha + "T12:00:00"));
        guardarBtn.innerHTML = `<span class="material-symbols-outlined" style="font-size:18px;">save</span> Actualizar ${getTipoMeta(data.tipo).label}`;
        metodoPago = data.metodo_pago || "Efectivo";
        const mpLabel = mpTrigger?.querySelector(".fin-cat-trigger-label");
        if (mpLabel) mpLabel.textContent = metodoPago;
        setTimeout(() => {
          const cats = CATEGORIAS[data.tipo] || [];
          const match = cats.find(c => c.label === data.categoria);
          if (match) {
            categoriaSeleccionada = data.categoria;
            updateTrigger(data.categoria, match.icon || "category");
            mostrarAcciones(data.categoria);
            actualizarCamposEspeciales(data.categoria);
            if (isCategoriaCorta(data.categoria) && latasInput) {
              const extracted = extractLatasDisplay(`${data.concepto || ""} ${data.notas || ""}`);
              if (extracted) latasInput.value = extracted;
            }
            if (isCategoriaCafe(data.categoria)) {
              if (data.cantidad_libras != null) cantidadInput.value = Number(data.cantidad_libras).toFixed(2);
              if (data.precio_por_libra != null) precioInput.value = Number(data.precio_por_libra).toFixed(2);
              recalcularMontoCafe();
            }
            if (isCategoriaFinca(data.categoria)) {
              if (data.product_id) {
                (async () => {
                  const { data: prod } = await sb.from("products").select("presentation,grind_type,variedad").eq("id", data.product_id).single();
                  if (prod) {
                    presentacionSeleccionada = prod.presentation || "";
                    tipoCafeSeleccionado = prod.grind_type || "";
                    variedadSeleccionada = prod.variedad || "";
                    // Update dropdown UI labels
                    const presLabel = presTrigger?.querySelector(".fin-cat-trigger-label");
                    if (presLabel) {
                      const presOpt = PRESENTACION_OPTS.find(o => o.value === presentacionSeleccionada);
                      presLabel.textContent = presOpt ? presOpt.label : presentacionSeleccionada;
                      presLabel.classList.remove("fin-cat-trigger-placeholder");
                    }
                    const tipoLabel = tipoTrigger?.querySelector(".fin-cat-trigger-label");
                    if (tipoLabel) {
                      tipoLabel.textContent = tipoCafeSeleccionado;
                      tipoLabel.classList.remove("fin-cat-trigger-placeholder");
                    }
                    const varLabel = varTrigger?.querySelector(".fin-cat-trigger-label");
                    if (varLabel) {
                      varLabel.textContent = variedadSeleccionada;
                      varLabel.classList.remove("fin-cat-trigger-placeholder");
                    }
                  }
                })();
              }
              if (data.tamano) {
                tamanoSeleccionado = data.tamano;
                const tamLabel = tamTrigger?.querySelector(".fin-cat-trigger-label");
                if (tamLabel) {
                  tamLabel.textContent = data.tamano;
                  tamLabel.classList.remove("fin-cat-trigger-placeholder");
                }
              }
            }
            validarForm();
          }
        }, 50);
      })();
    }

    // Save
    if (guardarBtn) {
      guardarBtn.addEventListener("click", async () => {
        guardarBtn.disabled = true;
        console.log("🔵 Save clicked, editId:", editId, "tipo:", tipo, "categoria:", categoriaSeleccionada, "monto:", montoValor);

        try {
          const concepto = (conceptoInput?.value || "").trim();
          if (montoValor <= 0) {
            const heroCard = document.getElementById("amount-hero-card") || document.querySelector(".fin-hero-monto-card");
            if (heroCard) {
              heroCard.scrollIntoView({ behavior: "smooth", block: "center" });
              heroCard.classList.remove("shake-alert");
              void heroCard.offsetWidth;
              heroCard.classList.add("shake-alert");
            }
            showSnackbar("Ingresa un monto mayor a 0", "warn");
            montoInput?.focus();
            guardarBtn.disabled = false;
            return;
          }
          if (!concepto || !categoriaSeleccionada) {
            showSnackbar("Completa la categoría y la descripción", "warn");
            guardarBtn.disabled = false;
            return;
          }

          const ahora = new Date();
          const esFinca = isCategoriaFinca(categoriaSeleccionada);
          let product_id = null;

          if (esFinca) {
            const presentationVal = presentacionSeleccionada ? presentacionSeleccionada.split(" ")[0] : null;
            const tipoCafeVal = tipoCafeSeleccionado;
            const variedadVal = variedadSeleccionada;

            if (presentationVal && tipoCafeVal && variedadVal) {
              const { data, error } = await sb.from("products").select("id").eq("finca", "La Rosa")
                .eq("presentation", presentationVal)
                .eq("grind_type", tipoCafeVal)
                .eq("variedad", variedadVal)
                .limit(1).maybeSingle();
              
              if (!error && data) {
                product_id = data.id;
              }
            }
          }

          const latasParsed = isCategoriaCorta(categoriaSeleccionada)
            ? parseLatasInput(latasInput?.value || "")
            : null;
          let conceptoFinal = concepto;
          if (latasParsed && latasParsed.value > 0) {
            const unit = latasParsed.value === 1 ? "lata" : "latas";
            const newTag = `${latasParsed.display} ${unit}`;
            if (/\(\s*\d+(?:[.,]\d+)?(?:\s*(?:y|\+|\s)\s*\d+\s*\/\s*\d+)?\s*latas?\s*\)/i.test(conceptoFinal) ||
                /\(\s*\d+\s*\/\s*\d+\s*latas?\s*\)/i.test(conceptoFinal)) {
              conceptoFinal = conceptoFinal.replace(/\(\s*(?:\d+(?:[.,]\d+)?(?:\s*(?:y|\+|\s)\s*\d+\s*\/\s*\d+)?|\d+\s*\/\s*\d+)\s*latas?\s*\)/i, `(${newTag})`);
            } else if (/\d+(?:[.,]\d+)?\s*(?:latas?\s*)?(?:y|\+)\s*\d+\s*\/\s*\d+/i.test(conceptoFinal)) {
              conceptoFinal = conceptoFinal.replace(/\d+(?:[.,]\d+)?\s*(?:latas?\s*)?(?:y|\+)\s*\d+\s*\/\s*\d+(?:\s*latas?)?/i, newTag);
            } else if (/(?:\d+(?:[.,]\d+)?(?:\s+\d+\s*\/\s*\d+)?|\d+\s*\/\s*\d+)\s*latas?/i.test(conceptoFinal)) {
              conceptoFinal = conceptoFinal.replace(/(?:\d+(?:[.,]\d+)?(?:\s+\d+\s*\/\s*\d+)?|\d+\s*\/\s*\d+)\s*latas?/i, newTag);
            } else {
              conceptoFinal = `${conceptoFinal} (${newTag})`;
            }
          }

          const payloadBase = {
            tipo,
            concepto: conceptoFinal,
            categoria: categoriaSeleccionada,
            monto: montoValor,
            fecha: fechaInput?.value || ahora.toISOString().split("T")[0],
            metodo_pago: metodoPago,
            product_id: product_id,
            tamano: tamanoSeleccionado || null,
          };

          const payload = editId
            ? payloadBase
            : { ...payloadBase, hora: ahora.toTimeString().slice(0, 8) };
          
          console.log("📦 Payload:", payload, "editId:", editId);

          const { error } = editId
            ? await sb.from("finanzas_movimientos").update(payload).eq("id", editId)
            : await sb.from("finanzas_movimientos").insert(payload);

          if (error) {
            console.error("❌ Error al guardar:", error);
            const detail = error.code === "23514"
              ? "Falta habilitar 'prestamo' en la BD de Supabase (ejecuta la migración SQL)."
              : (error.message || "Intentalo de nuevo.");
            showSnackbar(`Error al guardar: ${detail}`, "error");
            guardarBtn.disabled = false;
            return;
          }

          showSnackbar(editId ? "✓ Movimiento actualizado" : "✓ Movimiento guardado");

          setTimeout(() => {
            if (window.parent && window.parent !== window) {
              window.parent.postMessage({ type: "fin:movement-saved", editId: Boolean(editId), tipo }, "*");
              return;
            }
            if (editId) {
              const destino = tipo === "ingreso" ? "ingresos" : tipo === "ahorro" ? "ahorros" : tipo === "prestamo" ? "prestamos" : "egresos";
              window.location.href = `/pages/admin/finanzas/${destino}.html?_=${Date.now()}`;
            } else if (tipo === "prestamo") {
              window.location.href = `/pages/admin/finanzas/prestamos.html?_=${Date.now()}`;
            } else {
              window.location.href = "/pages/admin/finanzas/index.html";
            }
          }, 800);
        } catch (err) {
          console.error("❌ Excepción al guardar:", err);
          showSnackbar("Error inesperado. Revisa la consola.");
          guardarBtn.disabled = false;
        }
      });
    }

    function openCategorySheet() {
      renderCategorias(tipo);
      const scrim = document.getElementById("cat-sheet-scrim");
      const panel = document.getElementById("cat-sheet-panel");
      if (scrim) scrim.classList.add("open");
      if (panel) panel.classList.add("open");
    }

    function closeCategorySheet() {
      const scrim = document.getElementById("cat-sheet-scrim");
      const panel = document.getElementById("cat-sheet-panel");
      if (scrim) scrim.classList.remove("open");
      if (panel) panel.classList.remove("open");
    }

    trigger?.addEventListener("click", openCategorySheet);
    document.getElementById("cat-sheet-scrim")?.addEventListener("click", closeCategorySheet);
    document.getElementById("cat-sheet-close-btn")?.addEventListener("click", closeCategorySheet);
    document.getElementById("cat-sheet-handle")?.addEventListener("click", closeCategorySheet);

    // --- Método de pago (Bottom Sheet en móvil / Dropdown en PC) ---
    const METODOS_PAGO = ["Efectivo", "Transferencia", "POS Tarjeta", "Por cobrar"];
    const METODOS_ICONOS = {
      "Efectivo": "payments",
      "Transferencia": "account_balance",
      "POS Tarjeta": "credit_card",
      "Por cobrar": "schedule"
    };
    const mpSheetScrim = document.getElementById("mp-sheet-scrim");
    const mpSheetPanel = document.getElementById("mp-sheet-panel");
    const mpSheetList = document.getElementById("mp-sheet-list");

    function isMobileMp() {
      return window.matchMedia("(max-width: 768px)").matches;
    }

    function applyMetodoPago(mp) {
      metodoPago = mp;
      const mpLabel = mpTrigger?.querySelector(".fin-cat-trigger-label");
      const mpIcon = mpTrigger?.querySelector(".fin-cat-trigger-icon");
      if (mpLabel) mpLabel.textContent = metodoPago;
      if (mpIcon) mpIcon.textContent = METODOS_ICONOS[metodoPago] || "payments";
    }

    function closeMpMenu() {
      mpTrigger?.classList.remove("open");
      mpMenu?.classList.remove("open");
      mpSheetScrim?.classList.remove("open");
      mpSheetPanel?.classList.remove("open");
    }

    function openMpMenu() {
      mpTrigger?.classList.add("open");
      mpMenu?.classList.add("open");
    }

    function openMpSheet() {
      if (!mpSheetScrim || !mpSheetPanel || !mpSheetList) {
        renderMpMenu();
        openMpMenu();
        return;
      }
      mpSheetList.innerHTML = METODOS_PAGO.map((mp) => {
        const selected = mp === metodoPago;
        const icon = METODOS_ICONOS[mp] || "payments";
        return `<button type="button" class="cat-sheet-item${selected ? " selected" : ""}" data-metodo="${mp}">
          <span class="material-symbols-outlined cat-sheet-item-icon">${icon}</span>
          <span class="cat-sheet-item-text">${mp}</span>
          ${selected ? `<span class="material-symbols-outlined" style="margin-left:auto;color:#377b4c;font-size:20px;">check</span>` : ""}
        </button>`;
      }).join("");
      mpSheetList.querySelectorAll(".cat-sheet-item").forEach((item) => {
        item.addEventListener("click", () => {
          applyMetodoPago(item.dataset.metodo);
          closeMpMenu();
        });
      });
      mpTrigger?.classList.add("open");
      mpSheetScrim.classList.add("open");
      mpSheetPanel.classList.add("open");
    }

    mpSheetScrim?.addEventListener("click", closeMpMenu);
    document.getElementById("mp-sheet-close-btn")?.addEventListener("click", closeMpMenu);
    document.getElementById("mp-sheet-handle")?.addEventListener("click", closeMpMenu);

    mpTrigger?.addEventListener("click", () => {
      if (isMobileMp()) {
        if (mpSheetPanel?.classList.contains("open")) {
          closeMpMenu();
        } else {
          openMpSheet();
        }
        return;
      }
      if (mpMenu?.classList.contains("open")) {
        closeMpMenu();
      } else {
        renderMpMenu();
        openMpMenu();
      }
    });

    document.addEventListener("click", (e) => {
      const dd = document.getElementById("fin-metodo-pago-chips");
      if (dd && !dd.contains(e.target) && !mpSheetPanel?.contains(e.target)) {
        closeMpMenu();
      }
    });

    function renderMpMenu() {
      if (!mpMenu) return;
      mpMenu.innerHTML = METODOS_PAGO.map(mp => {
        const selected = mp === metodoPago;
        return `<button class="fin-cat-menu-item${selected ? ' selected' : ''}" data-metodo="${mp}">
          <span class="fin-cat-menu-item-text">${mp}</span>
          <span class="material-symbols-outlined fin-cat-menu-item-check">check</span>
        </button>`;
      }).join("");
      mpMenu.querySelectorAll(".fin-cat-menu-item").forEach(item => {
        item.addEventListener("click", () => {
          applyMetodoPago(item.dataset.metodo);
          closeMpMenu();
        });
      });
    }
    // --- Fin método de pago ---

    const CATEGORIAS_OCULTAS = new Set(["Pedidos en Línea"]);

    function renderCategorias(t) {
      const grid = document.getElementById("cat-options-grid");
      const cats = CATEGORIAS[t].filter(c => !CATEGORIAS_OCULTAS.has(c.label));
      const themeColor = getTipoMeta(t).color;
      const tintBg = getTipoMeta(t).tintSheet;

      if (grid) {
        grid.innerHTML = cats.map((c) => {
          const isCurrent = c.label === categoriaSeleccionada;
          const iconHtml = c.label === CATEGORIA_FINCA
            ? `<img src="/imagenes/field.png" style="width:20px;height:20px;object-fit:contain;">`
            : c.label === CATEGORIA_CORTA
              ? `<span aria-hidden="true" style="display:inline-block;width:19px;height:19px;background-color:currentColor;-webkit-mask:url('/imagenes/corta-cafe.png') center/contain no-repeat;mask:url('/imagenes/corta-cafe.png') center/contain no-repeat;"></span>`
              : `<span class="material-symbols-outlined" style="font-size:18px;">${c.icon}</span>`;

          return `
            <button type="button" class="cat-sheet-item ${isCurrent ? 'selected' : ''}" data-categoria="${c.label}" style="${isCurrent ? `border-color:${themeColor} !important; background:${tintBg} !important;` : ''}">
              <span class="cat-sheet-item-icon" style="${isCurrent ? `background:${themeColor}; color:#FFFFFF; border-color:${themeColor};` : `color:${themeColor};`}">
                ${iconHtml}
              </span>
              <span class="cat-sheet-item-text" style="${isCurrent ? `color:${themeColor}; font-weight:700;` : ''}">
                ${c.label}
              </span>
            </button>
          `;
        }).join("");

        grid.querySelectorAll(".cat-sheet-item").forEach((item) => {
          item.addEventListener("click", () => {
            const label = item.dataset.categoria;
            categoriaSeleccionada = label;
            const found = cats.find(c => c.label === label);
            const icon = label === CATEGORIA_FINCA ? "img-finca" : (found?.icon || "category");
            updateTrigger(label, icon);
            mostrarAcciones(label);
            actualizarCamposEspeciales(label);
            validarForm();
            closeCategorySheet();
          });
        });
      }
    }

    function openCreateCategorySheet(editingLabel = null) {
      const scrim = document.getElementById("create-cat-scrim");
      const panel = document.getElementById("create-cat-panel");
      const titleEl = document.getElementById("create-cat-title");
      const inputEl = document.getElementById("create-cat-input");
      const saveBtn = document.getElementById("create-cat-save-btn");
      const iconEl = document.getElementById("create-cat-preview-icon");
      const labelEl = document.getElementById("create-cat-field-label");
      if (!panel || !inputEl) return;

      const themeColor = getTipoMeta(tipo).color;
      panel.dataset.editing = editingLabel || "";
      if (titleEl) titleEl.textContent = editingLabel ? "Editar categoría" : "Nueva categoría";
      if (saveBtn) {
        saveBtn.textContent = editingLabel ? "Actualizar categoría" : "Guardar categoría";
        saveBtn.style.background = themeColor;
      }
      if (iconEl) iconEl.style.color = themeColor;
      if (labelEl) labelEl.style.color = themeColor;

      inputEl.value = editingLabel || "";
      if (saveBtn) saveBtn.disabled = !inputEl.value.trim();

      scrim?.classList.add("open");
      panel.classList.add("open");
      setTimeout(() => inputEl.focus(), 140);
    }

    function closeCreateCategorySheet() {
      document.getElementById("create-cat-scrim")?.classList.remove("open");
      document.getElementById("create-cat-panel")?.classList.remove("open");
    }

    function confirmCreateCategorySheet() {
      const panel = document.getElementById("create-cat-panel");
      const inputEl = document.getElementById("create-cat-input");
      if (!panel || !inputEl) return;
      const label = inputEl.value.trim();
      if (!label) return;

      const editingLabel = panel.dataset.editing || "";
      if (editingLabel) {
        const cat = CATEGORIAS[tipo].find(c => c.label === editingLabel);
        if (cat) cat.label = label;
        const cItem = CATEGORIAS_CUSTOM.find(x => x.tipo === tipo && x.label === editingLabel);
        if (cItem) cItem.label = label;
        if (categoriaSeleccionada === editingLabel) {
          categoriaSeleccionada = label;
          updateTrigger(label, cat?.icon || "add_circle");
        }
      } else {
        const exists = CATEGORIAS[tipo].some(c => c.label.toLowerCase() === label.toLowerCase());
        if (!exists) {
          CATEGORIAS[tipo].push({ icon: "add_circle", label });
          CATEGORIAS_CUSTOM.push({ tipo, label });
        }
        categoriaSeleccionada = label;
        updateTrigger(label, "add_circle");
      }

      mostrarAcciones(categoriaSeleccionada);
      actualizarCamposEspeciales(categoriaSeleccionada);
      validarForm();
      closeCreateCategorySheet();
    }

    document.getElementById("btn-crear-categoria")?.addEventListener("click", () => {
      closeCategorySheet();
      openCreateCategorySheet(null);
    });

    (() => {
      const scrim = document.getElementById("create-cat-scrim");
      const panel = document.getElementById("create-cat-panel");
      const handle = document.getElementById("create-cat-handle");
      const closeBtn = document.getElementById("create-cat-close-btn");
      const cancelBtn = document.getElementById("create-cat-cancel-btn");
      const saveBtn = document.getElementById("create-cat-save-btn");
      const inputEl = document.getElementById("create-cat-input");

      scrim?.addEventListener("click", closeCreateCategorySheet);
      closeBtn?.addEventListener("click", closeCreateCategorySheet);
      cancelBtn?.addEventListener("click", closeCreateCategorySheet);
      handle?.addEventListener("click", closeCreateCategorySheet);
      saveBtn?.addEventListener("click", confirmCreateCategorySheet);

      inputEl?.addEventListener("input", () => {
        if (saveBtn) saveBtn.disabled = !inputEl.value.trim();
      });
      inputEl?.addEventListener("keydown", (e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          confirmCreateCategorySheet();
        } else if (e.key === "Escape") {
          closeCreateCategorySheet();
        }
      });

      document.addEventListener("keydown", (e) => {
        if (e.key === "Escape" && panel?.classList.contains("open")) {
          closeCreateCategorySheet();
        }
      });

      if (panel) {
        let startY = 0;
        let deltaY = 0;
        panel.addEventListener("touchstart", (e) => {
          if (e.target.closest("input")) return;
          startY = e.touches[0].clientY;
          deltaY = 0;
          panel.style.transition = "none";
        }, { passive: true });
        panel.addEventListener("touchmove", (e) => {
          if (!startY) return;
          const diff = e.touches[0].clientY - startY;
          if (diff > 0) {
            deltaY = diff;
            panel.style.transform = `translateY(${diff}px)`;
          }
        }, { passive: true });
        panel.addEventListener("touchend", () => {
          panel.style.transition = "";
          panel.style.transform = "";
          if (deltaY > 90) closeCreateCategorySheet();
          startY = 0;
          deltaY = 0;
        });
      }
    })();

    function updateTrigger(label, icon) {
      const triggerIcon = trigger?.querySelector(".fin-cat-trigger-icon");
      const triggerLabel = trigger?.querySelector(".fin-cat-trigger-label");
      if (triggerIcon) {
        if (label === CATEGORIA_FINCA) {
          if (triggerIcon.tagName !== "IMG") {
            const img = document.createElement("img");
            img.src = "/imagenes/field.png";
            img.alt = "Finca";
            img.className = "fin-cat-trigger-icon";
            img.style.cssText = "width:24px;height:24px;object-fit:contain;";
            triggerIcon.replaceWith(img);
          }
        } else if (label === CATEGORIA_CORTA) {
          const span = document.createElement("span");
          span.className = "fin-cat-trigger-icon";
          span.setAttribute("aria-hidden", "true");
          span.style.cssText = "display:inline-block;width:22px;height:22px;flex-shrink:0;background-color:#8D6E63;-webkit-mask:url('/imagenes/corta-cafe.png') center/contain no-repeat;mask:url('/imagenes/corta-cafe.png') center/contain no-repeat;";
          triggerIcon.replaceWith(span);
        } else {
          if (triggerIcon.tagName === "IMG" || !triggerIcon.classList.contains("material-symbols-outlined")) {
            const span = document.createElement("span");
            span.className = "material-symbols-outlined fin-cat-trigger-icon";
            span.textContent = icon || "category";
            triggerIcon.replaceWith(span);
          } else {
            triggerIcon.textContent = icon || "category";
          }
        }
      }
      if (triggerLabel) {
        triggerLabel.textContent = label;
        triggerLabel.classList.remove("fin-cat-trigger-placeholder");
      }
    }

    function mostrarAcciones(label) {
      const accionDiv = document.getElementById("acciones-categoria");
      if (!accionDiv) return;
      const esCustom = CATEGORIAS_CUSTOM.some(x => x.tipo === tipo && x.label === label);
      if (!esCustom) {
        accionDiv.innerHTML = "";
        return;
      }
      accionDiv.innerHTML = `
        <button type="button" class="fin-chip" id="btn-editar-categoria" style="display:flex;align-items:center;gap:4px;">
          <span class="material-symbols-outlined" style="font-size:16px;">edit</span> Editar
        </button>
        <button type="button" class="fin-chip" id="btn-eliminar-categoria" style="display:flex;align-items:center;gap:4px;color:var(--md-error);border-color:var(--md-error);">
          <span class="material-symbols-outlined" style="font-size:16px;">delete</span> Eliminar
        </button>
      `;

      document.getElementById("btn-eliminar-categoria")?.addEventListener("click", () => {
        const idx = CATEGORIAS[tipo].findIndex(c => c.label === label);
        if (idx !== -1) CATEGORIAS[tipo].splice(idx, 1);
        const cIdx = CATEGORIAS_CUSTOM.findIndex(x => x.tipo === tipo && x.label === label);
        if (cIdx !== -1) CATEGORIAS_CUSTOM.splice(cIdx, 1);
        if (categoriaSeleccionada === label) {
          categoriaSeleccionada = null;
          const triggerIcon = trigger?.querySelector(".fin-cat-trigger-icon");
          const triggerLabel = trigger?.querySelector(".fin-cat-trigger-label");
          if (triggerIcon) triggerIcon.textContent = "category";
          if (triggerLabel) {
            triggerLabel.textContent = "Seleccionar categoría";
            triggerLabel.classList.add("fin-cat-trigger-placeholder");
          }
          accionDiv.innerHTML = "";
        }
        validarForm();
      });

      document.getElementById("btn-editar-categoria")?.addEventListener("click", () => {
        openCreateCategorySheet(label);
      });
    }

    function actualizarCamposEspeciales(label) {
      const esCafe = isCategoriaCafe(label);
      const esFinca = isCategoriaFinca(label);
      const esCorta = isCategoriaCorta(label);
      cafeFields.style.display = esCafe ? "" : "none";
      fincaFields.style.display = esFinca ? "" : "none";
      if (cortaFields) cortaFields.style.display = esCorta ? "" : "none";
      if (!esCorta && latasInput) latasInput.value = "";

      if (esFinca) {
        if (pagoVarWrapper) {
          pagoVarWrapper.style.display = "grid";
          pagoVarWrapper.style.gridTemplateColumns = "1fr 1fr";
          pagoVarWrapper.style.gap = "12px";
        }
        if (variedadSection) variedadSection.style.display = "";
      } else {
        if (pagoVarWrapper) pagoVarWrapper.style.display = "";
        if (variedadSection) variedadSection.style.display = "none";
      }
      if (!esFinca) {
        variedadSeleccionada = "";
        const varLabel = varTrigger?.querySelector(".fin-cat-trigger-label");
        if (varLabel) {
          varLabel.textContent = "Seleccionar";
          varLabel.classList.add("fin-cat-trigger-placeholder");
        }
      }
      if (esCafe) {
        const precioDefault = PRECIOS_CAFE[label];
        precioInput.value = precioDefault.toFixed(2);
        cantidadInput.value = "";
        montoInput.readOnly = true;
        montoInput.style.opacity = "0.7";
        recalcularMontoCafe();
      } else if (esFinca) {
        unidadesInput.value = "";
        presentacionSeleccionada = "";
        tipoCafeSeleccionado = "";
        tamanoSeleccionado = "";
        const presLabel = presTrigger?.querySelector(".fin-cat-trigger-label");
        if (presLabel) {
          presLabel.textContent = "Seleccionar";
          presLabel.classList.add("fin-cat-trigger-placeholder");
        }
        const tipoLabel = tipoTrigger?.querySelector(".fin-cat-trigger-label");
        if (tipoLabel) {
          tipoLabel.textContent = "Seleccionar";
          tipoLabel.classList.add("fin-cat-trigger-placeholder");
        }
        const tamLabel = tamTrigger?.querySelector(".fin-cat-trigger-label");
        if (tamLabel) {
          tamLabel.textContent = "Seleccionar";
          tamLabel.classList.add("fin-cat-trigger-placeholder");
        }
        montoInput.readOnly = true;
        montoInput.style.opacity = "0.7";
        recalcularMontoFinca();
      } else {
        cantidadInput.value = "";
        precioInput.value = "";
        unidadesInput.value = "";
        presentacionSeleccionada = "";
        tipoCafeSeleccionado = "";
        tamanoSeleccionado = "";
        const presLabel = presTrigger?.querySelector(".fin-cat-trigger-label");
        if (presLabel) {
          presLabel.textContent = "Seleccionar";
          presLabel.classList.add("fin-cat-trigger-placeholder");
        }
        const tipoLabel = tipoTrigger?.querySelector(".fin-cat-trigger-label");
        if (tipoLabel) {
          tipoLabel.textContent = "Seleccionar";
          tipoLabel.classList.add("fin-cat-trigger-placeholder");
        }
        const tamLabel = tamTrigger?.querySelector(".fin-cat-trigger-label");
        if (tamLabel) {
          tamLabel.textContent = "Seleccionar";
          tamLabel.classList.add("fin-cat-trigger-placeholder");
        }
      montoInput.readOnly = false;
        montoInput.style.opacity = "";
      }
    }

    function recalcularMontoCafe() {
      const rawCant = cantidadInput.value.replace(/[^0-9.]/g, "");
      const rawPrec = precioInput.value.replace(/[^0-9.]/g, "");
      const cant = parseFloat(rawCant) || 0;
      const prec = parseFloat(rawPrec) || 0;
      const total = cant * prec;
      montoValor = total;
      montoInput.value = total.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
      validarForm();
    }

    function recalcularMontoFinca() {
      const rawUnidades = unidadesInput.value.replace(/[^0-9.]/g, "");
      const unidades = parseFloat(rawUnidades) || 0;
      const precioPresentacion = PRECIOS_FINCA[presentacionSeleccionada] || 0;
      const total = unidades * precioPresentacion;
      montoValor = total;
      montoInput.value = total.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
      validarForm();
    }

    function resetCategoria() {
      categoriaSeleccionada = null;
      const triggerIcon = trigger?.querySelector(".fin-cat-trigger-icon");
      const triggerLabel = trigger?.querySelector(".fin-cat-trigger-label");
      if (triggerIcon) {
        if (triggerIcon.tagName === "IMG") {
          const span = document.createElement("span");
          span.className = "material-symbols-outlined fin-cat-trigger-icon";
          span.textContent = "category";
          triggerIcon.replaceWith(span);
        } else {
          triggerIcon.textContent = "category";
        }
      }
      if (triggerLabel) {
        triggerLabel.textContent = "Seleccionar categoría";
        triggerLabel.classList.add("fin-cat-trigger-placeholder");
      }
      const accionDiv = document.getElementById("acciones-categoria");
      if (accionDiv) accionDiv.innerHTML = "";
      actualizarCamposEspeciales(null);
    }

    // --- Presentación dropdown ---
    const PRESENTACION_OPTS = [
      { value: "Premium", label: "Premium (150 HNL)" },
      { value: "Tradicional", label: "Tradicional (100 HNL)" },
    ];

    function closePresMenu() {
      presTrigger?.classList.remove("open");
      presMenu?.classList.remove("open");
    }

    function openPresMenu() {
      presTrigger?.classList.add("open");
      presMenu?.classList.add("open");
    }

    presTrigger?.addEventListener("click", () => {
      if (presMenu?.classList.contains("open")) {
        closePresMenu();
      } else {
        renderPresMenu();
        openPresMenu();
      }
    });

    document.addEventListener("click", (e) => {
      const dd = document.getElementById("fin-presentacion-dropdown");
      if (dd && !dd.contains(e.target)) closePresMenu();
    });

    function renderPresMenu() {
      if (!presMenu) return;
      presMenu.innerHTML = PRESENTACION_OPTS.map(o => {
        const selected = o.value === presentacionSeleccionada;
        return `<button class="fin-cat-menu-item${selected ? ' selected' : ''}" data-value="${o.value}">
          <span class="fin-cat-menu-item-text">${o.label}</span>
          <span class="material-symbols-outlined fin-cat-menu-item-check">check</span>
        </button>`;
      }).join("");
      presMenu.querySelectorAll(".fin-cat-menu-item").forEach(item => {
        item.addEventListener("click", () => {
          presentacionSeleccionada = item.dataset.value;
          const label = item.querySelector(".fin-cat-menu-item-text")?.textContent || presentacionSeleccionada;
          const presLabel = presTrigger?.querySelector(".fin-cat-trigger-label");
          if (presLabel) {
            presLabel.textContent = label;
            presLabel.classList.remove("fin-cat-trigger-placeholder");
          }
          closePresMenu();
          recalcularMontoFinca();
        });
      });
    }

    // --- Tipo de café dropdown ---
    const TIPO_CAFE_OPTS = [
      { value: "Molido", label: "Molido" },
      { value: "En grano", label: "En grano" },
    ];

    function closeTipoMenu() {
      tipoTrigger?.classList.remove("open");
      tipoMenu?.classList.remove("open");
    }

    function openTipoMenu() {
      tipoTrigger?.classList.add("open");
      tipoMenu?.classList.add("open");
    }

    tipoTrigger?.addEventListener("click", () => {
      if (tipoMenu?.classList.contains("open")) {
        closeTipoMenu();
      } else {
        renderTipoMenu();
        openTipoMenu();
      }
    });

    document.addEventListener("click", (e) => {
      const dd = document.getElementById("fin-tipo-cafe-dropdown");
      if (dd && !dd.contains(e.target)) closeTipoMenu();
    });

    function renderTipoMenu() {
      if (!tipoMenu) return;
      tipoMenu.innerHTML = TIPO_CAFE_OPTS.map(o => {
        const selected = o.value === tipoCafeSeleccionado;
        return `<button class="fin-cat-menu-item${selected ? ' selected' : ''}" data-value="${o.value}">
          <span class="fin-cat-menu-item-text">${o.label}</span>
          <span class="material-symbols-outlined fin-cat-menu-item-check">check</span>
        </button>`;
      }).join("");
      tipoMenu.querySelectorAll(".fin-cat-menu-item").forEach(item => {
        item.addEventListener("click", () => {
          tipoCafeSeleccionado = item.dataset.value;
          const label = item.querySelector(".fin-cat-menu-item-text")?.textContent || tipoCafeSeleccionado;
          const tipoLabel = tipoTrigger?.querySelector(".fin-cat-trigger-label");
          if (tipoLabel) {
            tipoLabel.textContent = label;
            tipoLabel.classList.remove("fin-cat-trigger-placeholder");
          }
          closeTipoMenu();
        });
      });
    }

    // --- Variedad dropdown (Parainema / Geisha) ---
    const VARIEDAD_OPTS = [
      { value: "Parainema", label: "Parainema" },
      { value: "Geisha", label: "Geisha" },
    ];

    function closeVarMenu() {
      varTrigger?.classList.remove("open");
      varMenu?.classList.remove("open");
    }

    function openVarMenu() {
      varTrigger?.classList.add("open");
      varMenu?.classList.add("open");
    }

    varTrigger?.addEventListener("click", () => {
      if (varMenu?.classList.contains("open")) {
        closeVarMenu();
      } else {
        renderVarMenu();
        openVarMenu();
      }
    });

    document.addEventListener("click", (e) => {
      const dd = document.getElementById("fin-variedad-dropdown");
      if (dd && !dd.contains(e.target)) closeVarMenu();
    });

    function renderVarMenu() {
      if (!varMenu) return;
      varMenu.innerHTML = VARIEDAD_OPTS.map(o => {
        const selected = o.value === variedadSeleccionada;
        return `<button class="fin-cat-menu-item${selected ? ' selected' : ''}" data-value="${o.value}">
          <span class="fin-cat-menu-item-text">${o.label}</span>
          <span class="material-symbols-outlined fin-cat-menu-item-check">check</span>
        </button>`;
      }).join("");
      varMenu.querySelectorAll(".fin-cat-menu-item").forEach(item => {
        item.addEventListener("click", () => {
          variedadSeleccionada = item.dataset.value;
          const label = item.querySelector(".fin-cat-menu-item-text")?.textContent || variedadSeleccionada;
          const varLabel = varTrigger?.querySelector(".fin-cat-trigger-label");
          if (varLabel) {
            varLabel.textContent = label;
            varLabel.classList.remove("fin-cat-trigger-placeholder");
          }
          closeVarMenu();
        });
      });
    }

    // --- Tamaño dropdown (Libra / Media Libra / Cuarto) ---
    const TAMANO_OPTS = [
      { value: "1 Libra", label: "1 Libra" },
      { value: "1/2 Libra", label: "1/2 Libra" },
    ];

    function closeTamMenu() {
      tamTrigger?.classList.remove("open");
      tamMenu?.classList.remove("open");
    }

    function openTamMenu() {
      tamTrigger?.classList.add("open");
      tamMenu?.classList.add("open");
    }

    tamTrigger?.addEventListener("click", () => {
      if (tamMenu?.classList.contains("open")) {
        closeTamMenu();
      } else {
        renderTamMenu();
        openTamMenu();
      }
    });

    document.addEventListener("click", (e) => {
      const dd = document.getElementById("fin-tamano-dropdown");
      if (dd && !dd.contains(e.target)) closeTamMenu();
    });

    function renderTamMenu() {
      if (!tamMenu) return;
      tamMenu.innerHTML = TAMANO_OPTS.map(o => {
        const selected = o.value === tamanoSeleccionado;
        return `<button class="fin-cat-menu-item${selected ? ' selected' : ''}" data-value="${o.value}">
          <span class="fin-cat-menu-item-text">${o.label}</span>
          <span class="material-symbols-outlined fin-cat-menu-item-check">check</span>
        </button>`;
      }).join("");
      tamMenu.querySelectorAll(".fin-cat-menu-item").forEach(item => {
        item.addEventListener("click", () => {
          tamanoSeleccionado = item.dataset.value;
          const label = item.querySelector(".fin-cat-menu-item-text")?.textContent || tamanoSeleccionado;
          const tamLabel = tamTrigger?.querySelector(".fin-cat-trigger-label");
          if (tamLabel) {
            tamLabel.textContent = label;
            tamLabel.classList.remove("fin-cat-trigger-placeholder");
          }
          closeTamMenu();
        });
      });
    }

    function updateTipo(t) {
      tipo = t;
      const meta = getTipoMeta(t);
      toggleBtns.forEach((btn) => {
        const isActive = btn.dataset.tipo === t;
        btn.classList.toggle("active", isActive);
        btn.classList.remove("primary", "secondary", "error", "info");
        if (isActive) {
          btn.classList.add(meta.cls);
          const span = btn.querySelector(".fin-tipo-label") || btn.querySelector("span:last-child");
          if (span) span.style.fontWeight = "700";
          if (window.matchMedia("(max-width: 768px)").matches) {
            const scrollSelectedCard = () => {
              const track = btn.closest(".fin-tipo-toggle-grid");
              if (!track || track.scrollWidth <= track.clientWidth) return;
              const trackRect = track.getBoundingClientRect();
              const btnRect = btn.getBoundingClientRect();
              const targetLeft =
                track.scrollLeft + (btnRect.left - trackRect.left) - (track.clientWidth - btnRect.width) / 2;
              const maxLeft = Math.max(0, track.scrollWidth - track.clientWidth);
              track.scrollTo({
                left: Math.max(0, Math.min(targetLeft, maxLeft)),
                behavior: "smooth",
              });
            };
            requestAnimationFrame(scrollSelectedCard);
            setTimeout(scrollSelectedCard, 120);
          }
        } else {
          const span = btn.querySelector(".fin-tipo-label") || btn.querySelector("span:last-child");
          if (span) span.style.fontWeight = "500";
        }
      });

      // Preseleccionar primera categoría por defecto para el tipo elegido (estilo Gemini)
      const catsForType = CATEGORIAS[t].filter(c => !CATEGORIAS_OCULTAS.has(c.label));
      const belongs = catsForType.some(c => c.label === categoriaSeleccionada);
      if (!belongs && catsForType.length > 0) {
        const firstCat = catsForType[0];
        categoriaSeleccionada = firstCat.label;
        const icon = firstCat.label === CATEGORIA_FINCA ? "img-finca" : firstCat.icon;
        updateTrigger(firstCat.label, icon);
        mostrarAcciones(firstCat.label);
        actualizarCamposEspeciales(firstCat.label);
      }
      renderCategorias(t);

      // Sincronizar colores oficiales:
      // Ingreso: #377b4c, Ahorro: #512615, Gasto: #C62828, Préstamo: #1976D2
      const themeColor = meta.color;
      const label = meta.label;
      const tintBg = meta.tint;

      // 1. Sincronizar Píldora superior de Modo y Botón Volver
      const modePill = document.getElementById("modeBadgePill");
      const modeText = document.getElementById("modeBadgeText");
      if (modePill && modeText) {
        modeText.textContent = `MODO ${label.toUpperCase()}`;
        modePill.className = `mode-badge-pill mode-${meta.pill}`;
      }

      const backBtn = document.getElementById("btn-back-circle");
      if (backBtn) {
        backBtn.style.color = themeColor;
      }

      // 2. Sincronizar Botón Guardar Inferior
      if (guardarBtn) {
        guardarBtn.className = `fin-btn-filled ${meta.cls}`;
        guardarBtn.style.setProperty("background", themeColor, "important");
        guardarBtn.innerHTML = `<span class="material-symbols-outlined" style="font-size:20px;">save</span> <span id="submit-btn-text">Guardar ${label}</span>`;
      }

      // 4. Sincronizar Labels flotantes
      document.querySelectorAll(".fin-cat-floating-label, .fin-field-label").forEach((lbl) => {
        lbl.style.color = themeColor;
      });

      // 5. Monto y Subrayado
      const montoInput = document.getElementById("fin-monto-input");
      if (montoInput) {
        montoInput.style.color = themeColor;
        adjustHeroInputWidth();
      }

      const heroWrap = document.querySelector(".fin-hero-input-wrap");
      if (heroWrap) {
        heroWrap.style.borderBottom = `2px dashed ${meta.dash}`;
      }

      const hnlLabel = document.getElementById("fin-hnl-label");
      if (hnlLabel) hnlLabel.style.color = "#512615";

      validarForm();
    }

    function adjustHeroInputWidth() {
      if (!montoInput) return;
      const text = montoInput.value || "0.00";
      const chCount = Math.max(4, text.length) + 0.6;
      montoInput.style.setProperty("width", `${chCount}ch`, "important");
    }

    function updateClearButton() {
      const clearBtn = document.getElementById("clear-amount-btn");
      if (!clearBtn) return;
      if (montoValor > 0) {
        clearBtn.style.display = "inline-flex";
      } else {
        clearBtn.style.display = "none";
      }
      adjustHeroInputWidth();
    }

    document.getElementById("clear-amount-btn")?.addEventListener("click", () => {
      montoValor = 0;
      if (montoInput) montoInput.value = "0.00";
      updateClearButton();
      adjustHeroInputWidth();
      validarForm();
    });

    // Chips Rápidos (+100, +500, +1,000, +1,900 POS, Limpiar)
    document.querySelectorAll(".fin-quick-chip").forEach((chip) => {
      chip.addEventListener("click", () => {
        if (chip.dataset.action === "clear") {
          montoValor = 0;
          if (montoInput) montoInput.value = "0.00";
        } else if (chip.dataset.add) {
          const addVal = parseFloat(chip.dataset.add) || 0;
          montoValor = Math.max(0, (montoValor || 0) + addVal);
          if (montoInput) {
            montoInput.value = montoValor.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
          }
        }
        updateClearButton();
        adjustHeroInputWidth();
        validarForm();
      });
    });

    // Monto
    if (montoInput) {
      montoInput.addEventListener("focus", () => {
        if (montoInput.value === "0.00") montoInput.value = "";
        adjustHeroInputWidth();
      });
      montoInput.addEventListener("blur", () => {
        const raw = montoInput.value.replace(/[^0-9.]/g, "");
        const num = parseFloat(raw) || 0;
        montoValor = num;
        montoInput.value = num.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
        updateClearButton();
        adjustHeroInputWidth();
      });
      montoInput.addEventListener("input", () => {
        const raw = montoInput.value.replace(/[^0-9.]/g, "");
        montoValor = parseFloat(raw) || 0;
        updateClearButton();
        adjustHeroInputWidth();
        validarForm();
      });
    }

    // Concepto
    if (conceptoInput) {
      conceptoInput.addEventListener("input", validarForm);
    }

    // Cantidad / Precio café
    if (cantidadInput) {
      cantidadInput.addEventListener("input", recalcularMontoCafe);
      cantidadInput.addEventListener("blur", () => {
        const raw = cantidadInput.value.replace(/[^0-9.]/g, "");
        const num = parseFloat(raw) || 0;
        cantidadInput.value = num ? num.toFixed(2) : "";
      });
    }
    if (precioInput) {
      precioInput.addEventListener("input", recalcularMontoCafe);
      precioInput.addEventListener("blur", () => {
        const raw = precioInput.value.replace(/[^0-9.]/g, "");
        const num = parseFloat(raw) || 0;
        precioInput.value = num.toFixed(2);
      });
    }

    // Finca La Rosa
    if (unidadesInput) {
      unidadesInput.addEventListener("input", recalcularMontoFinca);
      unidadesInput.addEventListener("blur", () => {
        const raw = unidadesInput.value.replace(/[^0-9.]/g, "");
        const num = parseFloat(raw) || 0;
        unidadesInput.value = num ? num.toFixed(2) : "";
      });
    }

    function validarForm() {
      if (!guardarBtn) return;
      const conceptoVal = (conceptoInput?.value || "").trim();
      const esCafe = isCategoriaCafe(categoriaSeleccionada);
      const esFinca = isCategoriaFinca(categoriaSeleccionada);
      let inputOk = montoValor > 0 && categoriaSeleccionada && conceptoVal.length > 0;

      if (esCafe) {
        const rawCant = cantidadInput.value.replace(/[^0-9.]/g, "");
        const rawPrec = precioInput.value.replace(/[^0-9.]/g, "");
        inputOk = inputOk && parseFloat(rawCant) > 0 && parseFloat(rawPrec) > 0;
      } else if (esFinca) {
        inputOk = inputOk && unidadesInput.value.replace(/[^0-9.]/g, "") !== "";
      }
      
      guardarBtn.disabled = !inputOk;
    }

    // Toggle
    toggleBtns.forEach((btn) => {
      btn.addEventListener("click", () => updateTipo(btn.dataset.tipo));
    });

    // Init default (o desde ?tipo= en la URL)
    const tipoParam = params.get("tipo");
    const tipoInicial = ["ingreso", "ahorro", "egreso", "prestamo"].includes(tipoParam) ? tipoParam : "ingreso";
    updateTipo(tipoInicial);
  }

  document.addEventListener("DOMContentLoaded", () => {
    if (document.body.classList.contains("page-fin-unified-registro")) {
      initUnifiedForm();
    }
  });
})();
