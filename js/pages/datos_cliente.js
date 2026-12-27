console.log("datos_cliente.js — Checkout Iniciado");

function showSnack(msg, duration = 3000) {
  const el = document.getElementById("snackbar");
  if (!el) return;
  el.textContent = msg;
  el.classList.remove("hidden");
  el.classList.add("show");
  setTimeout(() => {
    el.classList.remove("show");
    el.classList.add("hidden");
  }, duration);
}

function esperarSupabase() {
  return new Promise(resolve => {
    if (window.supabaseClient) return resolve();
    const i = setInterval(() => {
      if (window.supabaseClient) {
        clearInterval(i);
        resolve();
      }
    }, 80);
  });
}

/* ============ CAMPOS COMUNES ============ */
const form = document.getElementById("cliente-form");
const nombreInput = document.getElementById("nombre");
const correoInput = document.getElementById("correo");
const telefonoInput = document.getElementById("telefono");
const ciudadInput = document.getElementById("ciudad");
const zonaSelect = document.getElementById("zona");
const direccionInput = document.getElementById("direccion");
const notaInput = document.getElementById("nota");
const btnSubmit = document.getElementById("btn-submit-desktop");

const summaryItemsContainer = document.getElementById("summary-items");
const sumSubtotalEl = document.getElementById("sum-subtotal");
const sumShippingEl = document.getElementById("sum-shipping");
const sumTotalEl = document.getElementById("sum-total");
const sumDiscountRow = document.getElementById("sum-discount-row");
const sumDiscountAmount = document.getElementById("sum-discount-amount");
const summaryCouponBox = document.getElementById("summary-coupon");
const couponCodeText = document.getElementById("coupon-code-text");

let userCache = null;
let userId = null;
let loadedAddressId = null;

/* ============ HELPERS ============ */
function getCheckoutCart() {
  try {
    return JSON.parse(localStorage.getItem("checkout_cart")) || [];
  } catch {
    return [];
  }
}

function renderResumen() {
  const cart = getCheckoutCart();
  if (!cart.length) {
    window.location.href = "/pages/shop/carrito.html";
    return;
  }
  summaryItemsContainer.innerHTML = "";
  let subtotalOriginal = 0;
  let totalConDescuentoItems = 0;

  cart.forEach(item => {
    const originalPrice = Number(item.price_original || item.price || 0);
    const currentPrice = Number(item.price || 0);
    const qty = Number(item.qty || 1);
    subtotalOriginal += originalPrice * qty;
    totalConDescuentoItems += currentPrice * qty;

    const pid = String(item.product_id || "");
    const resolvedImg = pid === "00000000-0000-4000-8000-000000000001"
      ? "/imagenes/trillado.svg"
      : pid === "00000000-0000-4000-8000-000000000002"
        ? "/imagenes/machine.png?v=2"
        : pid === "00000000-0000-4000-8000-000000000005"
          ? "/imagenes/servicio-completo.svg"
        : pid === "00000000-0000-4000-8000-000000000003"
          ? "/imagenes/smart-factory.png?v=3"
          : pid === "00000000-0000-4000-8000-000000000004"
            ? "/imagenes/coffeeSHOP.png?v=2"
            : (item.img || item.image_url || '/imagenes/no-image.png');

    const hasDiscount = Number(item.discount_percent || 0) > 0;
    const itemDiv = document.createElement("div");
    itemDiv.className = "summary-item";
    itemDiv.innerHTML = `
      <div class="item-img-box">
        <img src="${resolvedImg}" alt="${item.name}" class="item-img" style="object-fit:contain;">
      </div>
      <div class="item-info">
        <div class="item-name">${item.name}</div>
        <div class="item-price-wrapper">
          <div class="item-price-old ${hasDiscount ? '' : 'hidden'}" style="${hasDiscount ? '' : 'display:none;'}">L ${originalPrice.toFixed(2)}</div>
          <div class="item-discount-badge ${hasDiscount ? '' : 'hidden'}" style="${hasDiscount ? '' : 'display:none;'}">${item.discount_percent || 0}% OFF</div>
          <div class="item-price">L ${currentPrice.toFixed(2)} <span class="unit-text">/ unidad</span></div>
        </div>
        <div class="item-details">Cant: <span class="qty-number">${qty}</span></div>
      </div>
    `;
    summaryItemsContainer.appendChild(itemDiv);
  });

  const ahorroItems = subtotalOriginal - totalConDescuentoItems;
  let subtotalResumen = totalConDescuentoItems;
  const finalTotal = totalConDescuentoItems;

  sumSubtotalEl.textContent = `L ${subtotalOriginal.toFixed(2)}`;
  sumShippingEl.textContent = `GRATIS`;
  if (ahorroItems > 0) {
    sumDiscountRow.classList.remove("hidden");
    sumDiscountAmount.textContent = `-L ${ahorroItems.toFixed(2)}`;
  } else {
    sumDiscountRow.classList.add("hidden");
  }
  sumTotalEl.textContent = `L ${finalTotal.toFixed(2)}`;
  document.querySelectorAll(".sum-btn-total").forEach(el => {
    el.textContent = `L ${finalTotal.toFixed(2)}`;
  });
  summaryCouponBox.classList.add("hidden");

  const cfSubtotal = document.getElementById("cf-subtotal");
  const cfDiscountRow = document.getElementById("cf-discount-row");
  const cfDiscount = document.getElementById("cf-discount");
  const cfTotal = document.getElementById("cf-total");
  if (cfSubtotal) cfSubtotal.textContent = `L ${subtotalOriginal.toFixed(2)}`;
  if (cfDiscountRow && cfDiscount) {
    if (ahorroItems > 0) {
      cfDiscountRow.classList.remove("hidden");
      cfDiscount.textContent = `-L ${ahorroItems.toFixed(2)}`;
    } else {
      cfDiscountRow.classList.add("hidden");
    }
  }
  if (cfTotal) cfTotal.textContent = `L ${finalTotal.toFixed(2)}`;
  renderCustomerOrderItems(cart);
}

let customerDeliveryType = "delivery";
let customerPaymentMethod = "cash";

function renderCustomerOrderItems(cart) {
  const container = document.getElementById("customer-order-items");
  if (!container) return;
  container.innerHTML = "";
  cart.forEach((item, idx) => {
    const unitPrice = Number(item.price || 0);
    const qty = Number(item.qty || 1);
    const lineTotal = unitPrice * qty;
    const metaParts = [
      item.presentation,
      item.grind,
      `L ${unitPrice.toFixed(2)} c/u`
    ].filter(Boolean).join(" · ");

    const row = document.createElement("div");
    row.className = "cf-order-item";
    row.innerHTML = `
      <div class="cf-item-thumb">
        <img src="${item.img || '/imagenes/no-image.png'}" alt="${item.name || 'Café'}" onerror="this.src='/imagenes/no-image.png'">
      </div>
      <div class="cf-item-body">
        <div class="cf-item-title">${item.name || "Café"}</div>
        <div class="cf-item-meta">${metaParts}</div>
        <div class="cf-item-controls">
          <div class="cf-qty-capsule">
            <button type="button" class="cf-qty-btn cf-qty-minus" aria-label="Disminuir cantidad">−</button>
            <span class="cf-qty-val">${qty}</span>
            <button type="button" class="cf-qty-btn cf-qty-plus" aria-label="Aumentar cantidad">+</button>
          </div>
          <button type="button" class="cf-del-btn" aria-label="Eliminar producto">
            <span class="material-symbols-outlined">delete</span>
          </button>
        </div>
      </div>
      <div class="cf-item-total">L ${lineTotal.toFixed(2)}</div>
    `;

    row.querySelector(".cf-qty-minus")?.addEventListener("click", () => updateCustomerCartItemQty(idx, qty - 1));
    row.querySelector(".cf-qty-plus")?.addEventListener("click", () => updateCustomerCartItemQty(idx, qty + 1));
    row.querySelector(".cf-del-btn")?.addEventListener("click", () => updateCustomerCartItemQty(idx, 0));
    container.appendChild(row);
  });
}

function updateCustomerCartItemQty(index, newQty) {
  const checkoutCart = getCheckoutCart();
  if (!checkoutCart[index]) return;
  const targetId = checkoutCart[index].product_id;

  if (newQty <= 0) {
    checkoutCart.splice(index, 1);
  } else {
    checkoutCart[index].qty = newQty;
  }

  localStorage.setItem("checkout_cart", JSON.stringify(checkoutCart));
  try {
    const mainCart = JSON.parse(localStorage.getItem("cart") || "[]");
    const mIdx = mainCart.findIndex(p => p.product_id === targetId);
    if (mIdx >= 0) {
      if (newQty <= 0) mainCart.splice(mIdx, 1);
      else mainCart[mIdx].qty = newQty;
      localStorage.setItem("cart", JSON.stringify(mainCart));
    }
  } catch (_) {}
  window.dispatchEvent(new Event("cartUpdated"));
  renderResumen();
}

/* ============ FLUJO NORMAL (NO ADMIN) ============ */
function mostrarError(input, mensaje) {
  const field = input.closest(".m3-field");
  if (!field) return;
  field.classList.add("error");
  let helper = field.querySelector(".helper-text");
  if (!helper) {
    helper = document.createElement("div");
    helper.className = "helper-text";
    field.appendChild(helper);
  }
  helper.textContent = mensaje;
}

function limpiarError(input) {
  const field = input.closest(".m3-field");
  if (!field) return;
  field.classList.remove("error");
  const helper = field.querySelector(".helper-text");
  if (helper) helper.textContent = "";
}

function activarLabel(input) {
  input.dispatchEvent(new Event("input", { bubbles: true }));
}

function validarFormulario() {
  let ok = true;
  limpiarError(nombreInput);
  limpiarError(telefonoInput);
  limpiarError(ciudadInput);
  limpiarError(zonaSelect);
  limpiarError(direccionInput);
  if (!nombreInput.value.trim()) { mostrarError(nombreInput, "El nombre es obligatorio"); ok = false; }
  if (!telefonoInput.value.trim()) { mostrarError(telefonoInput, "El teléfono es obligatorio"); ok = false; }
  if (!ciudadInput.value.trim()) { mostrarError(ciudadInput, "La ciudad es obligatoria"); ok = false; }
  if (!zonaSelect.value) { mostrarError(zonaSelect, "Selecciona un departamento"); ok = false; }
  if (!direccionInput.value.trim()) { mostrarError(direccionInput, "La dirección es obligatoria"); ok = false; }
  return ok;
}

async function cargarDatosRealtime() {
  const { data } = await window.supabaseClient.from("users").select("*").eq("id", userId).single();
  if (!data) return;
  nombreInput.value = data.name || "";
  correoInput.value = data.email || "";
  telefonoInput.value = data.phone || "";
  activarLabel(nombreInput); activarLabel(correoInput); activarLabel(telefonoInput);
  localStorage.setItem("cortero_user", JSON.stringify(data));
  syncCustomerSummaryUI();
  await cargarDireccion();
}

function syncCustomerSummaryUI() {
  const nameEl = document.getElementById("summary-customer-name");
  const phoneEl = document.getElementById("summary-customer-phone");
  const emailEl = document.getElementById("summary-customer-email");
  if (nameEl) nameEl.textContent = nombreInput?.value.trim() || "Sin nombre";
  if (phoneEl) phoneEl.textContent = telefonoInput?.value.trim() || "Sin teléfono";
  if (emailEl) emailEl.textContent = correoInput?.value.trim() || "—";

  const cityStateEl = document.getElementById("customer-addr-city-state");
  const streetEl = document.getElementById("customer-addr-street");
  const city = ciudadInput?.value.trim() || "";
  const state = zonaSelect?.value.trim() || "";
  const street = direccionInput?.value.trim() || "";
  if (cityStateEl) {
    cityStateEl.textContent = [city, state].filter(Boolean).join(", ") || "Agrega tu dirección de entrega";
  }
  if (streetEl) {
    streetEl.textContent = street || "Toca Cambiar para elegir tu ubicación";
  }
}

async function cargarDireccion() {
  const { data } = await window.supabaseClient
    .from("addresses")
    .select("*")
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(1);
  if (!data || !data.length) {
    syncCustomerSummaryUI();
    return;
  }
  const addr = data[0];
  loadedAddressId = addr.id;
  ciudadInput.value = addr.city || "";
  zonaSelect.value = addr.state || "";
  direccionInput.value = addr.street || "";
  activarLabel(ciudadInput); activarLabel(direccionInput); activarLabel(zonaSelect);
  syncCustomerSummaryUI();
  window.dispatchEvent(new CustomEvent("cortero:direccionCargada", {
    detail: { ciudad: addr.city || "", direccion: addr.street || "" }
  }));
}

async function guardarTodo() {
  const userUpdate = window.supabaseClient.from("users").update({
    name: nombreInput.value.trim(),
    phone: telefonoInput.value.trim()
  }).eq("id", userId);
  const addressPayload = {
    user_id: userId,
    full_name: nombreInput.value.trim(),
    phone: telefonoInput.value.trim(),
    country: "Honduras",
    state: zonaSelect.value.trim(),
    city: ciudadInput.value.trim(),
    street: direccionInput.value.trim(),
    postal_code: "",
    is_default: true
  };
  const addressAction = loadedAddressId
    ? window.supabaseClient.from("addresses").update(addressPayload).eq("id", loadedAddressId)
    : window.supabaseClient.from("addresses").insert(addressPayload);
  const [resUser, resAddr] = await Promise.all([userUpdate, addressAction]);
  return !resUser.error && !resAddr.error;
}

form.addEventListener("submit", async e => {
  e.preventDefault();
  const confirmBtn = document.getElementById("btn-customer-confirm") || btnSubmit;

  if (!nombreInput.value.trim() || !telefonoInput.value.trim()) {
    showSnack("Completa tu nombre y teléfono");
    openCustomerSheet("customer-profile-sheet");
    validarFormulario();
    return;
  }

  if (customerDeliveryType === "delivery") {
    if (!ciudadInput.value.trim() || !zonaSelect.value || !direccionInput.value.trim()) {
      showSnack("Completa tu dirección de entrega");
      openCustomerSheet("customer-address-sheet");
      validarFormulario();
      return;
    }
  }

  if (confirmBtn) {
    confirmBtn.classList.add("loading");
    confirmBtn.disabled = true;
  }

  let success = false;
  if (customerDeliveryType === "delivery") {
    success = await guardarTodo();
  } else {
    const { error } = await window.supabaseClient.from("users").update({
      name: nombreInput.value.trim(),
      phone: telefonoInput.value.trim()
    }).eq("id", userId);
    success = !error;
  }

  if (!success) {
    if (confirmBtn) {
      confirmBtn.classList.remove("loading");
      confirmBtn.disabled = false;
    }
    showSnack("Error al guardar la información. Intenta de nuevo.");
    return;
  }
  sessionStorage.setItem("current_order_notes", notaInput?.value.trim() || "");
  sessionStorage.setItem("checkout_shipping_method", customerDeliveryType === "pickup" ? "recoger" : "gratis");
  sessionStorage.setItem("checkout_delivery_type", customerDeliveryType);
  try { sessionStorage.removeItem("checkout_payment_method"); } catch (_) {}
  setTimeout(() => window.location.href = "/pages/shop/recibo.html", 450);
});

function openCustomerSheet(sheetId) {
  const backdrop = document.getElementById("customer-sheet-backdrop");
  const sheet = document.getElementById(sheetId);
  if (!sheet) return;
  document.querySelectorAll(".cf-bottom-sheet.sheet-open").forEach(el => {
    el.classList.remove("sheet-open");
    el.classList.add("hidden");
  });
  if (sheetId === "customer-address-sheet") {
    const sheetNota = document.getElementById("sheet-nota");
    if (sheetNota && notaInput) {
      sheetNota.value = notaInput.value;
      activarLabel(sheetNota);
    }
    setTimeout(() => {
      if (window.__deliveryMap) window.__deliveryMap.invalidateSize();
    }, 260);
  }
  backdrop?.classList.add("active");
  sheet.classList.remove("hidden");
  requestAnimationFrame(() => sheet.classList.add("sheet-open"));
  document.body.style.overflow = "hidden";
}

function closeCustomerSheets() {
  const backdrop = document.getElementById("customer-sheet-backdrop");
  backdrop?.classList.remove("active");
  document.querySelectorAll(".cf-bottom-sheet.sheet-open").forEach(sheet => {
    sheet.classList.remove("sheet-open");
    setTimeout(() => {
      if (!sheet.classList.contains("sheet-open")) sheet.classList.add("hidden");
    }, 280);
  });
  document.body.style.overflow = "";
}

function initCustomerCheckoutUI() {
  document.body.classList.add("is-customer-checkout");
  const setTitle = () => {
    const t = document.getElementById("header-datos-title");
    if (t) t.textContent = "Finalizar compra";
  };
  setTitle();
  document.addEventListener("header:ready", setTitle);

  const btnDelivery = document.getElementById("cf-delivery-btn");
  const btnPickup = document.getElementById("cf-pickup-btn");
  const addrBlock = document.getElementById("customer-delivery-address-block");
  const pickupBlock = document.getElementById("customer-pickup-block");

  const setDeliveryMode = (mode) => {
    customerDeliveryType = mode;
    const isDelivery = mode === "delivery";
    btnDelivery?.classList.toggle("active", isDelivery);
    btnPickup?.classList.toggle("active", !isDelivery);
    btnDelivery?.setAttribute("aria-selected", String(isDelivery));
    btnPickup?.setAttribute("aria-selected", String(!isDelivery));
    addrBlock?.classList.toggle("hidden", !isDelivery);
    pickupBlock?.classList.toggle("hidden", isDelivery);
  };

  btnDelivery?.addEventListener("click", () => setDeliveryMode("delivery"));
  btnPickup?.addEventListener("click", () => setDeliveryMode("pickup"));

  const pagoEfectivoBox = document.getElementById("cf-pago-efectivo");
  const pagoDepositoBox = document.getElementById("cf-pago-deposito");
  document.querySelectorAll(".cf-pay-seg-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      customerPaymentMethod = btn.dataset.payment || "cash";
      document.querySelectorAll(".cf-pay-seg-btn").forEach(b => {
        b.classList.toggle("active", b === btn);
      });
      const isCash = customerPaymentMethod === "cash";
      pagoEfectivoBox?.classList.toggle("hidden", !isCash);
      pagoDepositoBox?.classList.toggle("hidden", isCash);
    });
  });

  document.getElementById("btn-open-address-sheet")?.addEventListener("click", () => openCustomerSheet("customer-address-sheet"));
  document.getElementById("btn-open-profile-sheet")?.addEventListener("click", () => openCustomerSheet("customer-profile-sheet"));
  document.getElementById("btn-close-address-sheet")?.addEventListener("click", closeCustomerSheets);
  document.getElementById("btn-close-profile-sheet")?.addEventListener("click", closeCustomerSheets);
  document.getElementById("customer-sheet-backdrop")?.addEventListener("click", closeCustomerSheets);

  document.getElementById("btn-save-address-sheet")?.addEventListener("click", async () => {
    limpiarError(ciudadInput);
    limpiarError(zonaSelect);
    limpiarError(direccionInput);
    let ok = true;
    if (!ciudadInput.value.trim()) { mostrarError(ciudadInput, "La ciudad es obligatoria"); ok = false; }
    if (!zonaSelect.value) { mostrarError(zonaSelect, "Selecciona un departamento"); ok = false; }
    if (!direccionInput.value.trim()) { mostrarError(direccionInput, "La dirección es obligatoria"); ok = false; }
    if (!ok) return;

    const sheetNota = document.getElementById("sheet-nota");
    if (sheetNota && notaInput) {
      notaInput.value = sheetNota.value;
      activarLabel(notaInput);
    }
    if (nombreInput.value.trim() && telefonoInput.value.trim()) {
      await guardarTodo();
    }
    syncCustomerSummaryUI();
    closeCustomerSheets();
    showSnack("Dirección actualizada");
  });

  document.getElementById("btn-save-profile-sheet")?.addEventListener("click", async () => {
    limpiarError(nombreInput);
    limpiarError(telefonoInput);
    let ok = true;
    if (!nombreInput.value.trim()) { mostrarError(nombreInput, "El nombre es obligatorio"); ok = false; }
    if (!telefonoInput.value.trim()) { mostrarError(telefonoInput, "El teléfono es obligatorio"); ok = false; }
    if (!ok) return;

    const { error } = await window.supabaseClient.from("users").update({
      name: nombreInput.value.trim(),
      phone: telefonoInput.value.trim()
    }).eq("id", userId);
    if (error) {
      showSnack("No se pudieron guardar tus datos");
      return;
    }
    syncCustomerSummaryUI();
    closeCustomerSheets();
    showSnack("Datos actualizados");
  });
}

/* ============ FLUJO POS ADMIN ============ */
let selectedClient = null;
let posSelectedPayment = null;

function getPrimerNombreYApellido(fullName) {
  if (!fullName) return "";
  const parts = fullName.trim().split(/\s+/);
  if (parts.length <= 2) return fullName.trim();
  if (parts.length >= 4) {
    return `${parts[0]} ${parts[2]}`;
  }
  return `${parts[0]} ${parts[1]}`;
}

let posModeIndicatorState = {
  icon: "person_search",
  label: "Elegir cliente",
  active: false
};

function applyHeaderPosModeIndicator() {
  const headerModeBtn = document.getElementById("header-pos-mode-btn");
  if (!headerModeBtn) return;
  const iconEl = headerModeBtn.querySelector(".material-symbols-outlined");
  const labelEl = headerModeBtn.querySelector(".header-pos-mode-label");
  if (iconEl) iconEl.textContent = posModeIndicatorState.icon;
  if (labelEl) labelEl.textContent = posModeIndicatorState.label;
  headerModeBtn.classList.toggle("has-selection", Boolean(posModeIndicatorState.active));
  headerModeBtn.title = posModeIndicatorState.label;
}

function setHeaderPosModeIndicator({ icon = "person_search", label = "Elegir cliente", active = false } = {}) {
  posModeIndicatorState = { icon, label, active };
  applyHeaderPosModeIndicator();
}

function movePosElementsToHeader() {
  const header = document.getElementById("main-header") || document.querySelector("header.header-fixed");

  // Título "Pedido POS" -> fila izquierda, junto a la flecha.
  const posHeader = document.querySelector("#admin-pos-section .pos-header") || document.querySelector(".pos-header");
  const posHeaderSlot = document.getElementById("header-pos-header-slot");
  if (posHeader && posHeaderSlot && !posHeaderSlot.contains(posHeader)) {
    posHeaderSlot.appendChild(posHeader);
  }

  const posClientSlot = document.getElementById("header-pos-client-slot");
  if (posClientSlot) {
    posClientSlot.innerHTML = "";
    posClientSlot.style.display = "none";
  }

  const headerModeBtn = document.getElementById("header-pos-mode-btn");
  if (headerModeBtn && !headerModeBtn.dataset.bound) {
    headerModeBtn.dataset.bound = "1";
    headerModeBtn.addEventListener("click", () => {
      if (typeof window.__openPosModeSheet === "function") {
        window.__openPosModeSheet();
      }
    });
  }
  applyHeaderPosModeIndicator();
}

function initAdminPOS() {
  document.body.classList.add("is-pos");
  document.getElementById("customer-form-section").classList.add("hidden");
  document.getElementById("map-section")?.classList.add("hidden");
  document.getElementById("admin-pos-section").classList.remove("hidden");
  const submitBtn = document.getElementById("btn-submit-desktop");
  if (submitBtn) { submitBtn.classList.add("hidden"); submitBtn.style.setProperty("display", "none", "important"); }

  movePosElementsToHeader();
  document.addEventListener("header:ready", movePosElementsToHeader);
  setTimeout(movePosElementsToHeader, 50);
  setTimeout(movePosElementsToHeader, 150);
  setTimeout(movePosElementsToHeader, 350);
  setTimeout(movePosElementsToHeader, 700);
  setTimeout(movePosElementsToHeader, 1200);

  const searchInput = document.getElementById("pos-search-input");
  const resultsEl = document.getElementById("pos-search-results");
  const selectedEl = document.getElementById("pos-selected-client");
  const newForm = document.getElementById("pos-new-client-form");
  const searchSection = document.getElementById("pos-search-section");
  const continuarBtn = document.getElementById("pos-continuar-btn");
  const stepConfirmar = document.getElementById("pos-step-confirmar");
  const btnNuevo = document.getElementById("pos-btn-nuevo");
  const btnExistente = document.getElementById("pos-btn-existente");
  const btnRapida = document.getElementById("pos-btn-rapida");
  const modeSheet = document.getElementById("pos-client-mode-sheet");
  const sheetBtnRapida = document.getElementById("pos-sheet-btn-rapida");
  const sheetBtnNuevo = document.getElementById("pos-sheet-btn-nuevo");
  const sheetBtnExistente = document.getElementById("pos-sheet-btn-existente");
  const modeSheetCloseBtn = document.getElementById("pos-mode-sheet-close-btn");
  const createBtn = document.getElementById("pos-create-client-btn");
  const createBtnOriginal = document.getElementById("pos-create-client-btn-original");

  let searchTimer = null;
  try { localStorage.removeItem("pos_local_clients"); } catch (_) {}

  const isMobile = () => window.innerWidth <= 768;

  const isClientRapida = (client) => Boolean(
    client && (
      client.mode === "rapida" ||
      (!client.mode && String(client.name || "").toLowerCase().includes("(venta"))
    )
  );

  function openNewClientBottomSheet() {
    closeExistingClientBottomSheet(false);
    const backdrop = document.getElementById("pos-sheet-backdrop");
    if (backdrop) backdrop.classList.add("active");
    newForm.classList.remove("hidden");
    requestAnimationFrame(() => {
      newForm.classList.add("sheet-open");
    });
    document.body.style.overflow = "hidden";
    setTimeout(() => {
      document.getElementById("pos-new-name")?.focus();
    }, 280);
  }

  function closeNewClientBottomSheet(restorePrevious = true) {
    const backdrop = document.getElementById("pos-sheet-backdrop");
    if (backdrop && !searchSection.classList.contains("sheet-open")) {
      backdrop.classList.remove("active");
    }
    newForm.classList.remove("sheet-open");
    if (!searchSection.classList.contains("sheet-open")) {
      document.body.style.overflow = "";
    }

    setTimeout(() => {
      if (isMobile() && !newForm.classList.contains("sheet-open")) {
        newForm.classList.add("hidden");
      }
    }, 300);

    if (restorePrevious && isMobile()) {
      const isRapida = isClientRapida(selectedClient);
      if (selectedClient && !isRapida) {
        activarModoExistente({ openSheet: false });
      } else if (isRapida) {
        activarModoRapida();
      } else {
        clearPosSelection();
      }
    }
  }

  function openExistingClientBottomSheet() {
    if (!searchSection) return;
    closeNewClientBottomSheet(false);
    const backdrop = document.getElementById("pos-sheet-backdrop");
    if (backdrop) backdrop.classList.add("active");
    searchSection.classList.remove("hidden");
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        searchSection.classList.add("sheet-open");
      });
    });
    document.body.style.overflow = "hidden";
    if (searchInput) searchInput.value = "";
    buscarClientes("");
    setTimeout(() => {
      searchInput?.focus();
    }, 280);
  }

  function closeExistingClientBottomSheet(restoreIfEmpty = true) {
    if (!searchSection) return;
    searchSection.classList.remove("sheet-open");
    searchSection.style.transform = "";
    const backdrop = document.getElementById("pos-sheet-backdrop");
    if (backdrop && !newForm.classList.contains("sheet-open")) {
      backdrop.classList.remove("active");
    }
    if (!newForm.classList.contains("sheet-open")) {
      document.body.style.overflow = "";
    }
    setTimeout(() => {
      if (!searchSection.classList.contains("sheet-open")) {
        searchSection.classList.add("hidden");
      }
    }, 280);

    const isRapida = isClientRapida(selectedClient);
    const hasRealClient = Boolean(
      selectedClient &&
      selectedClient.name &&
      !isRapida
    );
    if (restoreIfEmpty && !hasRealClient) {
      if (isRapida) {
        activarModoRapida();
      } else {
        clearPosSelection();
      }
    }
  }

  function openPosModeSheet() {
    if (!modeSheet) return;
    closeNewClientBottomSheet(false);
    closeExistingClientBottomSheet(false);
    const backdrop = document.getElementById("pos-sheet-backdrop");
    if (backdrop) backdrop.classList.add("active");
    modeSheet.classList.remove("hidden");
    requestAnimationFrame(() => {
      modeSheet.classList.add("sheet-open");
    });
    document.body.style.overflow = "hidden";
  }

  function closePosModeSheet() {
    if (!modeSheet) return;
    modeSheet.classList.remove("sheet-open");
    const backdrop = document.getElementById("pos-sheet-backdrop");
    if (backdrop && !newForm.classList.contains("sheet-open") && !searchSection.classList.contains("sheet-open")) {
      backdrop.classList.remove("active");
    }
    if (!newForm.classList.contains("sheet-open") && !searchSection.classList.contains("sheet-open")) {
      document.body.style.overflow = "";
    }
    setTimeout(() => {
      if (!modeSheet.classList.contains("sheet-open")) {
        modeSheet.classList.add("hidden");
      }
    }, 280);
  }

  window.__openPosModeSheet = openPosModeSheet;

  function syncModeSheetActive(mode) {
    if (sheetBtnRapida) sheetBtnRapida.classList.toggle("active", mode === "rapida");
    if (sheetBtnNuevo) sheetBtnNuevo.classList.toggle("active", mode === "nuevo");
    if (sheetBtnExistente) sheetBtnExistente.classList.toggle("active", mode === "existente");
  }

  function updateBtnExistenteLabel(clientName) {
    const targets = [btnExistente, sheetBtnExistente].filter(Boolean);
    targets.forEach((el) => {
      const icon = el.querySelector(".material-symbols-outlined");
      const labelSpan = el.querySelector("span:last-child");
      if (clientName) {
        if (icon) icon.textContent = "person";
        if (labelSpan) labelSpan.textContent = clientName;
        el.title = clientName;
      } else {
        if (icon) icon.textContent = "person_search";
        if (labelSpan) labelSpan.textContent = "Cliente existente";
        el.title = "Cliente existente";
      }
    });
  }

  function clearPosSelection() {
    selectedClient = null;
    try { sessionStorage.removeItem("pos_client"); } catch (_) {}
    btnRapida.classList.remove("active");
    btnNuevo.classList.remove("active");
    btnExistente.classList.remove("active");
    syncModeSheetActive(null);
    updateBtnExistenteLabel(null);
    setHeaderPosModeIndicator({ icon: "person_search", label: "Elegir cliente", active: false });
    newForm.classList.add("hidden");
    if (selectedEl) selectedEl.classList.add("hidden");
    createBtn.classList.add("hidden");
    if (createBtnOriginal) createBtnOriginal.classList.add("hidden");
    continuarBtn.classList.remove("hidden");
    continuarBtn.disabled = true;
    stepConfirmar.classList.add("hidden");
  }

  function activarModoNuevo() {
    closePosModeSheet();
    closeExistingClientBottomSheet(false);
    btnNuevo.classList.add("active");
    btnExistente.classList.remove("active");
    btnRapida.classList.remove("active");
    syncModeSheetActive("nuevo");
    updateBtnExistenteLabel(null);
    searchSection.classList.add("hidden");
    newForm.classList.remove("hidden");
    createBtn.classList.remove("hidden");
    if (createBtnOriginal) createBtnOriginal.classList.remove("hidden");
    if (selectedEl) selectedEl.classList.add("hidden");
    if (!isMobile()) {
      selectedClient = null;
      try { sessionStorage.removeItem("pos_client"); } catch (_) {}
      setHeaderPosModeIndicator({ icon: "person_add", label: "Cliente nuevo", active: false });
      continuarBtn.classList.remove("hidden");
      continuarBtn.disabled = true;
    }
    stepConfirmar.classList.add("hidden");

    if (isMobile()) {
      openNewClientBottomSheet();
    }
  }

  function activarModoExistente({ openSheet = true } = {}) {
    closePosModeSheet();
    closeNewClientBottomSheet(false);
    btnExistente.classList.add("active");
    btnNuevo.classList.remove("active");
    btnRapida.classList.remove("active");
    syncModeSheetActive("existente");
    newForm.classList.add("hidden");
    createBtn.classList.add("hidden");
    if (createBtnOriginal) createBtnOriginal.classList.add("hidden");

    const hasRealClient = Boolean(selectedClient && !isClientRapida(selectedClient));
    if (hasRealClient) {
      if (selectedEl) selectedEl.classList.remove("hidden");
      continuarBtn.classList.remove("hidden");
      continuarBtn.disabled = false;
      updateBtnExistenteLabel(selectedClient.name);
      setHeaderPosModeIndicator({
        icon: "person_search",
        label: getPrimerNombreYApellido(selectedClient.name),
        active: true
      });
    } else {
      if (selectedEl) selectedEl.classList.add("hidden");
      continuarBtn.classList.remove("hidden");
      continuarBtn.disabled = true;
      updateBtnExistenteLabel(null);
    }

    if (openSheet) {
      openExistingClientBottomSheet();
    }
  }

  function activarModoRapida() {
    closePosModeSheet();
    closeNewClientBottomSheet(false);
    closeExistingClientBottomSheet(false);
    btnRapida.classList.add("active");
    btnNuevo.classList.remove("active");
    btnExistente.classList.remove("active");
    syncModeSheetActive("rapida");
    updateBtnExistenteLabel(null);
    newForm.classList.add("hidden");
    if (selectedEl) selectedEl.classList.add("hidden");
    createBtn.classList.add("hidden");
    if (createBtnOriginal) createBtnOriginal.classList.add("hidden");
    const admin = JSON.parse(localStorage.getItem("cortero_user") || "{}");
    const adminFullName = admin.name || "Mostrador";
    selectedClient = { id: admin.id, name: `${adminFullName} (Venta rápida)`, phone: null, email: null, mode: "rapida" };
    try { sessionStorage.setItem("pos_client", JSON.stringify(selectedClient)); } catch (_) {}
    setHeaderPosModeIndicator({
      icon: "bolt",
      label: getPrimerNombreYApellido(adminFullName),
      active: true
    });
    continuarBtn.classList.remove("hidden");
    continuarBtn.disabled = false;
    stepConfirmar.classList.add("hidden");
  }

  btnRapida.onclick = activarModoRapida;
  btnNuevo.onclick = activarModoNuevo;
  btnExistente.onclick = () => activarModoExistente({ openSheet: true });

  if (sheetBtnRapida) sheetBtnRapida.addEventListener("click", activarModoRapida);
  if (sheetBtnNuevo) sheetBtnNuevo.addEventListener("click", activarModoNuevo);
  if (sheetBtnExistente) sheetBtnExistente.addEventListener("click", () => activarModoExistente({ openSheet: true }));
  if (modeSheetCloseBtn) modeSheetCloseBtn.addEventListener("click", closePosModeSheet);

  // Listeners para Bottom Sheets en POS
  const closeBtn = document.getElementById("pos-sheet-close-btn");
  if (closeBtn) {
    closeBtn.addEventListener("click", () => closeNewClientBottomSheet(true));
  }

  const closeSearchBtn = document.getElementById("pos-search-sheet-close-btn");
  if (closeSearchBtn) {
    closeSearchBtn.addEventListener("click", () => closeExistingClientBottomSheet(true));
  }

  const sheetBackdrop = document.getElementById("pos-sheet-backdrop");
  if (sheetBackdrop) {
    sheetBackdrop.addEventListener("click", () => {
      if (modeSheet && modeSheet.classList.contains("sheet-open")) closePosModeSheet();
      if (newForm.classList.contains("sheet-open")) closeNewClientBottomSheet(true);
      if (searchSection.classList.contains("sheet-open")) closeExistingClientBottomSheet(true);
    });
  }

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      if (modeSheet && modeSheet.classList.contains("sheet-open")) closePosModeSheet();
      if (newForm.classList.contains("sheet-open")) closeNewClientBottomSheet(true);
      if (searchSection.classList.contains("sheet-open")) closeExistingClientBottomSheet(true);
    }
  });

  // Swipe táctil para cerrar Bottom Sheet "Cliente existente"
  const searchHandle = document.getElementById("pos-search-sheet-handle");
  if (searchHandle && searchSection) {
    let searchStartY = 0;
    let searchDeltaY = 0;
    searchHandle.addEventListener("touchstart", (e) => {
      if (e.touches.length !== 1) return;
      searchStartY = e.touches[0].clientY;
      searchDeltaY = 0;
    }, { passive: true });
    searchHandle.addEventListener("touchmove", (e) => {
      if (e.touches.length !== 1) return;
      const dy = e.touches[0].clientY - searchStartY;
      if (dy > 0) {
        searchDeltaY = dy;
        searchSection.style.transform = `translateY(${dy}px)`;
      }
    }, { passive: true });
    searchHandle.addEventListener("touchend", () => {
      if (searchDeltaY > 80) {
        closeExistingClientBottomSheet(true);
      } else {
        searchSection.style.transform = "";
      }
      searchDeltaY = 0;
    }, { passive: true });
  }

  // Soporte de arrastre táctil para el bottom sheet
  let startY = 0;
  let currentTranslate = 0;

  newForm.addEventListener("touchstart", (e) => {
    if (!isMobile() || newForm.scrollTop > 0) return;
    startY = e.touches[0].clientY;
  }, { passive: true });

  newForm.addEventListener("touchmove", (e) => {
    if (!isMobile() || newForm.scrollTop > 0) return;
    const touchY = e.touches[0].clientY;
    const deltaY = touchY - startY;
    if (deltaY > 0) {
      currentTranslate = deltaY;
      newForm.style.transform = `translateY(${deltaY}px)`;
    }
  }, { passive: true });

  newForm.addEventListener("touchend", () => {
    if (!isMobile()) return;
    if (currentTranslate > 90) {
      closeNewClientBottomSheet(true);
    }
    newForm.style.transform = "";
    currentTranslate = 0;
  });

  window.addEventListener("resize", () => {
    if (!isMobile()) {
      const existingOpen = searchSection?.classList.contains("sheet-open");
      if (!existingOpen) {
        document.body.style.overflow = "";
        const backdrop = document.getElementById("pos-sheet-backdrop");
        if (backdrop) backdrop.classList.remove("active");
      }
      newForm.classList.remove("sheet-open");
      newForm.style.transform = "";
      if (btnNuevo.classList.contains("active")) {
        newForm.classList.remove("hidden");
      }
    }
  });

  const urlParams = new URLSearchParams(window.location.search);
  const isFromRecibo = urlParams.get("from") === "recibo" || (document.referrer && (document.referrer.includes("recibo.html") || document.referrer.includes("recibo")));

  let preselectedClient = null;
  try {
    const rawPre = sessionStorage.getItem("pos_preselected_client");
    if (rawPre) {
      preselectedClient = JSON.parse(rawPre);
      sessionStorage.removeItem("pos_preselected_client");
    }
  } catch (_) {}

  let savedPosClient = null;
  if (preselectedClient && preselectedClient.name) {
    savedPosClient = preselectedClient;
  } else if (isFromRecibo) {
    try {
      const rawPos = sessionStorage.getItem("pos_client");
      if (rawPos) savedPosClient = JSON.parse(rawPos);
    } catch (_) {}
  } else {
    try {
      sessionStorage.removeItem("pos_client");
    } catch (_) {}
  }

  let hadPreselectedClient = Boolean(preselectedClient && preselectedClient.name);

  if (savedPosClient && savedPosClient.name && !isClientRapida(savedPosClient)) {
    seleccionarCliente(savedPosClient);
  } else if (savedPosClient && savedPosClient.name && isClientRapida(savedPosClient)) {
    activarModoRapida();
  } else {
    clearPosSelection();
  }

  window.addEventListener("pageshow", (event) => {
    const p = new URLSearchParams(window.location.search);
    const fromRec = p.get("from") === "recibo" || p.get("from") === "clientes" || (document.referrer && (document.referrer.includes("recibo.html") || document.referrer.includes("recibo")));
    if (event.persisted && !fromRec && !hadPreselectedClient && !sessionStorage.getItem("pos_preselected_client")) {
      clearPosSelection();
    }
  });

  let latestSearchSeq = 0;

  searchInput.addEventListener("input", () => {
    clearTimeout(searchTimer);
    const q = searchInput.value.trim();
    searchTimer = setTimeout(() => buscarClientes(q), 220);
  });

  function isSyntheticPosEmail(email) {
    const e = String(email || "").trim().toLowerCase();
    return !e || e.startsWith("pos_") || e.includes("@pos.cafecortero.com");
  }

  function escapeClientHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  async function buscarClientes(query) {
    const sb = window.supabaseClient;
    const q = (query || "").trim();
    const seq = ++latestSearchSeq;

    if (resultsEl) {
      resultsEl.innerHTML = `<div class="pos-no-results">Cargando clientes...</div>`;
      resultsEl.classList.remove("hidden");
    }

    try {
      let req = sb
        .from("users")
        .select("id, name, email, phone, rol")
        .neq("rol", "admin");

      if (q) {
        const cleanQ = q.replace(/,/g, " ");
        req = req.or(`name.ilike.%${cleanQ}%,phone.ilike.%${cleanQ}%`).limit(40);
      } else {
        req = req.order("created_at", { ascending: false }).limit(40);
      }

      const { data, error } = await req;
      if (seq !== latestSearchSeq) return;

      if (!error && Array.isArray(data)) {
        renderResults(data);
      } else {
        renderResults([]);
      }
    } catch (err) {
      if (seq !== latestSearchSeq) return;
      console.warn("Aviso al consultar clientes en BD:", err);
      renderResults([]);
    }
  }

  function renderResults(users) {
    resultsEl.innerHTML = "";
    if (users.length === 0) {
      resultsEl.innerHTML = `<div class="pos-no-results">
        <span class="material-symbols-outlined">person_off</span>
        No se encontraron clientes.
      </div>`;
      resultsEl.classList.remove("hidden");
      return;
    }
    users.forEach(u => {
      const div = document.createElement("div");
      div.className = "pos-search-result-item";
      const safeName = escapeClientHtml(u.name || "Sin nombre");
      const initial = (u.name || "C").trim().charAt(0).toUpperCase().replace(/[^A-Z0-9ÁÉÍÓÚÑ]/g, "") || "C";
      const isPos = isSyntheticPosEmail(u.email);
      const subtitle = u.phone || (!isPos ? u.email : "Sin teléfono");
      div.innerHTML = `
        <div class="pos-result-avatar">${escapeClientHtml(initial)}</div>
        <div class="pos-result-texts">
          <div class="result-name">${safeName}</div>
          <div class="result-detail">${escapeClientHtml(subtitle)}</div>
        </div>
        <span class="pos-result-badge ${isPos ? "badge-mostrador" : "badge-web"}">${isPos ? "MOSTRADOR" : "WEB"}</span>
      `;
      div.onclick = () => seleccionarCliente(u);
      resultsEl.appendChild(div);
    });
    resultsEl.classList.remove("hidden");
  }

  function seleccionarCliente(user) {
    selectedClient = { ...user, mode: user.mode || "existente" };
    try {
      sessionStorage.setItem("pos_client", JSON.stringify({
        id: user.id,
        name: user.name,
        phone: user.phone,
        email: user.email,
        mode: user.mode || "existente"
      }));
    } catch (_) {}
    closeExistingClientBottomSheet(false);
    newForm.classList.add("hidden");
    searchInput.value = "";
    createBtn.classList.add("hidden");
    if (createBtnOriginal) createBtnOriginal.classList.add("hidden");

    updateBtnExistenteLabel(user.name || "Cliente");
    btnExistente.classList.add("active");
    btnNuevo.classList.remove("active");
    btnRapida.classList.remove("active");
    syncModeSheetActive("existente");

    const clientShortName = getPrimerNombreYApellido(user.name || "Cliente");
    setHeaderPosModeIndicator({
      icon: "person_search",
      label: clientShortName,
      active: true
    });
    if (selectedEl) selectedEl.classList.remove("hidden");
    const headerEl = document.getElementById("pos-selected-header");
    if (headerEl) {
      headerEl.innerHTML = `
        <div class="pos-client-avatar-badge"><span class="material-symbols-outlined">person</span></div>
        <div class="pos-attendant-info">
          <span class="pos-attendant-label">Cliente</span>
          <span class="pos-attendant-name">${clientShortName}</span>
        </div>
      `;
    }
    const infoEl = document.getElementById("pos-client-info");
    if (infoEl) infoEl.innerHTML = "";
    const changeBtn = document.getElementById("pos-change-client-btn");
    if (changeBtn) changeBtn.classList.remove("hidden");
    continuarBtn.classList.remove("hidden");
    continuarBtn.disabled = false;
  }

  const posChangeBtn = document.getElementById("pos-change-client-btn");
  if (posChangeBtn) posChangeBtn.onclick = () => {
    clearPosSelection();
    activarModoExistente();
  };

  // Crear nuevo cliente (manejador unificado)
  const handleCrearCliente = async () => {
    const nameInput = document.getElementById("pos-new-name");
    const name = nameInput ? nameInput.value.trim() : "";
    if (!name) {
      showSnack("El nombre es obligatorio");
      nameInput?.focus();
      return;
    }
    const phone = document.getElementById("pos-new-phone")?.value.trim() || "";
    const email = document.getElementById("pos-new-email")?.value.trim() || "";

    const btns = [createBtn, createBtnOriginal].filter(Boolean);
    btns.forEach(b => {
      b.disabled = true;
      b.style.opacity = "0.7";
    });

    const sb = window.supabaseClient;
    let clienteGuardado = null;

    try {
      const { data, error } = await sb.rpc("create_pos_client", {
        p_name: name,
        p_phone: phone || null,
        p_email: email || null
      });

      if (error || !data) {
        console.error("Error al registrar cliente POS:", error);
        showSnack("Error al crear cliente: " + (error?.message || "intenta de nuevo"));
        return;
      }
      clienteGuardado = data;
    } catch (err) {
      console.error("Error al crear cliente:", err);
      showSnack("Error de conexión al crear cliente");
      return;
    } finally {
      btns.forEach(b => {
        b.disabled = false;
        b.style.opacity = "";
      });
    }

    // Preparar sesión para el recibo
    selectedClient = {
      id: clienteGuardado.id,
      name: clienteGuardado.name,
      phone: clienteGuardado.phone,
      email: clienteGuardado.email,
      mode: "nuevo"
    };
    sessionStorage.setItem("pos_client", JSON.stringify(selectedClient));
    setHeaderPosModeIndicator({
      icon: "person_add",
      label: getPrimerNombreYApellido(clienteGuardado.name || "Cliente"),
      active: true
    });
    continuarBtn.classList.remove("hidden");
    continuarBtn.disabled = false;

    showSnack("Cliente creado correctamente", "success");
    setTimeout(() => {
      window.location.href = "/pages/shop/recibo.html";
    }, 300);
  };

  createBtn.onclick = handleCrearCliente;
  if (createBtnOriginal) createBtnOriginal.onclick = handleCrearCliente;

  // Continuar → guardar cliente y redirigir a recibo.html
  continuarBtn.onclick = () => {
    if (!selectedClient) {
      showSnack("Selecciona un cliente o Venta rápida primero");
      if (isMobile()) openPosModeSheet();
      return;
    }
    sessionStorage.setItem("pos_client", JSON.stringify({
      id: selectedClient.id,
      name: selectedClient.name,
      phone: selectedClient.phone,
      email: selectedClient.email,
      mode: selectedClient.mode || (String(selectedClient.name || "").toLowerCase().includes("venta") ? "rapida" : "existente")
    }));
    window.location.href = "/pages/shop/recibo.html";
  };
}

/* ============ INIT PRINCIPAL ============ */
(async function init() {
  await esperarSupabase();
  userCache = JSON.parse(localStorage.getItem("cortero_user"));
  if (!userCache) return window.location.href = "/pages/auth/login.html";
  userId = userCache.id;
  renderResumen();

  const isAdmin = String(userCache.rol || "").toLowerCase() === "admin";

  if (isAdmin) {
    initAdminPOS();
  } else {
    initCustomerCheckoutUI();
    await cargarDatosRealtime();
    [nombreInput, telefonoInput, ciudadInput, direccionInput, zonaSelect].forEach(el => {
      el?.addEventListener("input", () => limpiarError(el));
    });
  }
})();

/* ============ MAPA (solo para no-admin) ============ */
(function initMap() {
  if (typeof L === "undefined") {
    window.addEventListener("load", initMap);
    return;
  }
  const HONDURAS_CENTER = [14.0, -86.58];
  const INITIAL_ZOOM = 7;
  const map = L.map("delivery-map", {
    center: HONDURAS_CENTER,
    zoom: INITIAL_ZOOM,
    zoomControl: true,
    scrollWheelZoom: false
  });
  window.__deliveryMap = map;
  L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
    attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    maxZoom: 19
  }).addTo(map);

  const greenIcon = L.divIcon({
    className: "",
    html: `<div style="width:32px;height:32px;background:#2e7d32;border:3px solid #fff;border-radius:50% 50% 50% 0;transform:rotate(-45deg);box-shadow:0 3px 12px rgba(46,125,50,0.4);"></div>`,
    iconSize: [32, 32],
    iconAnchor: [16, 32],
    popupAnchor: [0, -36]
  });

  let marker = null;
  const statusEl = document.getElementById("map-status");
  function setStatus(msg, type = "") {
    if (!statusEl) return;
    statusEl.textContent = msg;
    statusEl.className = "map-status" + (type ? ` ${type}` : "");
    if (!msg) statusEl.classList.add("hidden");
  }
  function setMarker(lat, lng, popupText) {
    if (marker) { marker.setLatLng([lat, lng]); }
    else { marker = L.marker([lat, lng], { icon: greenIcon, draggable: true }).addTo(map); }
    if (popupText) marker.bindPopup(`<b> Punto de entrega</b><br>${popupText}`).openPopup();
    sessionStorage.setItem("delivery_lat", lat);
    sessionStorage.setItem("delivery_lng", lng);
  }

  async function reverseGeocode(lat, lng) {
    setStatus("Obteniendo dirección...", "searching");
    try {
      const res = await fetch(`https://nominatim.openstreetmap.org/reverse?lat=${lat}&lon=${lng}&format=json`,
        { headers: { "Accept-Language": "es" } });
      const data = await res.json();
      if (data && data.display_name) {
        const addr = data.address;
        const parts = [addr.road || addr.pedestrian || addr.footway, addr.house_number, addr.neighbourhood || addr.suburb, addr.city || addr.town || addr.village].filter(Boolean);
        const shortAddr = parts.length > 0 ? parts.join(", ") : data.display_name;
        direccionInput.value = shortAddr;
        direccionInput.dispatchEvent(new Event("input", { bubbles: true }));
        setMarker(lat, lng, shortAddr);
        setStatus("Dirección actualizada");
        setTimeout(() => setStatus(""), 3000);
      }
    } catch { setStatus("No se pudo obtener la dirección.", "error"); setTimeout(() => setStatus(""), 4000); }
  }

  map.on("click", async (e) => {
    const { lat, lng } = e.latlng;
    setMarker(lat, lng, null);
    map.flyTo([lat, lng], Math.max(map.getZoom(), 15));
    await reverseGeocode(lat, lng);
  });

  let debounceTimer = null;
  function buildQuery() {
    const ciudad = ciudadInput.value.trim();
    const dir = direccionInput.value.trim();
    if (dir.length >= 4 && ciudad.length >= 2) return { query: `${dir}, ${ciudad}, Honduras`, zoom: 16 };
    if (ciudad.length >= 3) return { query: `${ciudad}, Honduras`, zoom: 13 };
    return null;
  }
  async function geocodeQuery(query, zoom) {
    if (!query) return;
    setStatus("Buscando en el mapa...", "searching");
    try {
      const q = encodeURIComponent(query);
      const res = await fetch(`https://nominatim.openstreetmap.org/search?q=${q}&format=json&limit=1&countrycodes=hn`,
        { headers: { "Accept-Language": "es" } });
      const data = await res.json();
      if (data && data.length > 0) {
        map.flyTo([parseFloat(data[0].lat), parseFloat(data[0].lon)], zoom, { animate: true, duration: 1.2 });
        setMarker(parseFloat(data[0].lat), parseFloat(data[0].lon), data[0].display_name);
        setStatus("Ubicación encontrada");
        setTimeout(() => setStatus(""), 3000);
      } else { setStatus("No se encontró.", "error"); setTimeout(() => setStatus(""), 4000); }
    } catch { setStatus("Error al buscar.", "error"); setTimeout(() => setStatus(""), 4000); }
  }

  if (ciudadInput) {
    ciudadInput.addEventListener("input", () => {
      clearTimeout(debounceTimer);
      const result = buildQuery();
      if (result) debounceTimer = setTimeout(() => geocodeQuery(result.query, result.zoom), 900);
    });
  }

  const direccionEl = document.getElementById("direccion");
  const suggestionsList = document.getElementById("direccion-suggestions");
  let isSelecting = false;

  function hideSuggestions() { if (suggestionsList) suggestionsList.classList.add("hidden"); }

  function showSuggestions(results) {
    if (!suggestionsList) return;
    suggestionsList.innerHTML = "";
    if (!results || results.length === 0) { hideSuggestions(); return; }
    results.forEach(item => {
      const addr = item.address || {};
      const mainParts = [item.name || addr.road || addr.pedestrian || addr.amenity || addr.building, addr.house_number].filter(Boolean);
      const main = mainParts.join(" ") || item.display_name.split(",")[0];
      const subParts = [addr.neighbourhood || addr.suburb || addr.quarter, addr.city || addr.town || addr.village || addr.municipality].filter(Boolean);
      const sub = subParts.join(", ") || "";
      const li = document.createElement("li");
      li.innerHTML = `<span class="material-symbols-outlined sug-icon">location_on</span><div class="sug-text"><div class="sug-main">${main}</div>${sub ? `<div class="sug-sub">${sub}</div>` : ""}</div>`;
      li.addEventListener("mousedown", (e) => {
        e.preventDefault();
        isSelecting = true;
        direccionEl.value = [main, sub].filter(Boolean).join(", ");
        map.flyTo([parseFloat(item.lat), parseFloat(item.lon)], 17, { animate: true, duration: 1.2 });
        setMarker(parseFloat(item.lat), parseFloat(item.lon), [main, sub].filter(Boolean).join(", "));
        setStatus("Dirección seleccionada");
        setTimeout(() => setStatus(""), 3000);
        hideSuggestions();
        setTimeout(() => { isSelecting = false; }, 300);
      });
      suggestionsList.appendChild(li);
    });
    suggestionsList.classList.remove("hidden");
  }

  async function fetchSuggestions(query) {
    if (!query || query.length < 4) { hideSuggestions(); return; }
    const ciudadVal = ciudadInput.value.trim();
    const q = encodeURIComponent(query + (ciudadVal ? `, ${ciudadVal}` : "") + ", Honduras");
    try {
      const res = await fetch(`https://nominatim.openstreetmap.org/search?q=${q}&format=json&limit=5&countrycodes=hn&addressdetails=1`,
        { headers: { "Accept-Language": "es" } });
      const data = await res.json();
      if (direccionEl === document.activeElement && direccionEl.value.trim().length >= 4) showSuggestions(data);
    } catch { hideSuggestions(); }
  }

  if (direccionEl) {
    direccionEl.addEventListener("input", () => {
      if (isSelecting) return;
      clearTimeout(debounceTimer);
      const val = direccionEl.value.trim();
      if (val.length >= 4) debounceTimer = setTimeout(() => fetchSuggestions(val), 600);
      else hideSuggestions();
    });
    direccionEl.addEventListener("focus", () => {
      const val = direccionEl.value.trim();
      if (val.length >= 4 && !isSelecting) {
        clearTimeout(debounceTimer);
        debounceTimer = setTimeout(() => fetchSuggestions(val), 400);
      }
    });
    direccionEl.addEventListener("blur", () => { setTimeout(() => { if (!isSelecting) hideSuggestions(); }, 250); });
    direccionEl.addEventListener("keydown", (e) => { if (e.key === "Escape") hideSuggestions(); });
  }
  document.addEventListener("click", (e) => { if (!e.target.closest(".m3-field")) hideSuggestions(); });

  const btnGps = document.getElementById("btn-gps");
  if (btnGps) {
    btnGps.addEventListener("click", () => {
      if (!navigator.geolocation) { setStatus("Tu navegador no soporta geolocalización.", "error"); return; }
      btnGps.classList.add("loading-gps");
      btnGps.querySelector(".material-symbols-outlined").textContent = "sync";
      setStatus("Obteniendo tu ubicación...", "searching");
      navigator.geolocation.getCurrentPosition(
        async (pos) => {
          map.flyTo([pos.coords.latitude, pos.coords.longitude], 16, { animate: true, duration: 1.5 });
          setMarker(pos.coords.latitude, pos.coords.longitude, null);
          await reverseGeocode(pos.coords.latitude, pos.coords.longitude);
          btnGps.classList.remove("loading-gps");
          btnGps.querySelector(".material-symbols-outlined").textContent = "my_location";
        },
        () => {
          setStatus("No se pudo obtener tu ubicación.", "error");
          setTimeout(() => setStatus(""), 4000);
          btnGps.classList.remove("loading-gps");
          btnGps.querySelector(".material-symbols-outlined").textContent = "my_location";
        },
        { timeout: 10000, enableHighAccuracy: true }
      );
    });
  }
})();
