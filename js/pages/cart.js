/* ============================================================
   Carrito — Café Cortero 2025 (FINAL DEFINITIVO)
   ✔ Render del carrito SIEMPRE (logueado o no)
   ✔ Validaciones SOLO al "Proceder al pago"
   ✔ Bloquea admin (solo clientes compran)
   ✔ Valida que product_id exista en BD (products)
   ✔ Snackbar genérico #snackbar
   ✔ Contador del header controlado por header.js
   ✔ Título del header sincronizado (X cafés)
============================================================ */

const CART_KEY = "cafecortero_cart";
const CHECKOUT_KEY = "checkout_cart";
const BOLSA_EMPAQUE_ID = "00000000-0000-4000-8000-000000000004";
const BOLSA_EMPAQUE_PRICE = 2.00;
const BOLSA_EMPAQUE_IMG = "/imagenes/coffeeSHOP.png?v=2";

function isBolsaItem(item) {
  return String(item?.product_id || "") === BOLSA_EMPAQUE_ID;
}

function isServiceItem(item) {
  if (!item || isBolsaItem(item)) return false;
  return (
    item.type === "service" ||
    String(item.product_id || "").startsWith("service_") ||
    String(item.category || "").toLowerCase() === "servicios"
  );
}

function createBolsaCartItem(qty = 1) {
  return {
    product_id: BOLSA_EMPAQUE_ID,
    type: "service",
    name: "Bolsa de empaque",
    price: BOLSA_EMPAQUE_PRICE,
    price_original: BOLSA_EMPAQUE_PRICE,
    discount_percent: 0,
    img: BOLSA_EMPAQUE_IMG,
    image_url: BOLSA_EMPAQUE_IMG,
    qty,
    category: "Servicios",
    presentation: "1 unidad",
    grind: "Empaque"
  };
}

let cachedAdminAuthId = null;
let cachedIsAdmin = false;

async function isAdminUser() {
  const sb = getSupabaseClient();
  if (!sb) return false;
  try {
    const { data, error } = await sb.auth.getSession();
    const user = !error ? data?.session?.user : null;
    if (!user?.id) {
      cachedAdminAuthId = null;
      cachedIsAdmin = false;
      return false;
    }
    if (cachedAdminAuthId === user.id) return cachedIsAdmin;

    let rol = null;
    const { data: byId } = await sb
      .from("users")
      .select("rol")
      .eq("id", user.id)
      .maybeSingle();
    rol = byId?.rol || null;

    if (!rol && user.email) {
      const { data: byEmail } = await sb
        .from("users")
        .select("rol")
        .eq("email", user.email)
        .maybeSingle();
      rol = byEmail?.rol || null;
    }

    cachedAdminAuthId = user.id;
    cachedIsAdmin = String(rol || "").trim().toLowerCase() === "admin";
    return cachedIsAdmin;
  } catch {
    return false;
  }
}

/* ================= HELPERS ================= */
function getCart() {
  try {
    const raw = JSON.parse(localStorage.getItem(CART_KEY)) || [];
    let migrated = false;
    const clean = [];
    const catalog = {
      trillado: { id: "00000000-0000-4000-8000-000000000001", baseName: "Servicio de Trillado", img: "/imagenes/trillado.svg", price: 3.00, grind: "En grano" },
      tostado:  { id: "00000000-0000-4000-8000-000000000002", baseName: "Servicio de Tostado", img: "/imagenes/machine.png", price: 7.00, grind: "En grano" },
      molido:   { id: "00000000-0000-4000-8000-000000000003", baseName: "Servicio de Molido", img: "/imagenes/smart-factory.png", price: 3.00, grind: "Molido" }
    };
    raw.forEach((it) => {
      if (String(it.product_id || "").startsWith("service_maquila_")) {
        migrated = true;
        const stages = it.metadata?.stages || ["tostado"];
        const lbs = Number(it.metadata?.pounds || it.qty || 1);
        stages.forEach((st) => {
          const m = catalog[st];
          if (m) {
            const name = st === "tostado" ? `${m.baseName} (${it.metadata?.tueste || "Medio"})` : st === "molido" ? `${m.baseName} (${it.metadata?.molienda || "Filtro / V60"})` : m.baseName;
            clean.push({
              product_id: m.id,
              type: "service",
              name,
              price: m.price,
              price_original: m.price,
              discount_percent: 0,
              img: m.img,
              image_url: m.img,
              qty: lbs,
              category: "Servicios",
              presentation: `${lbs} lb`,
              grind: st === "molido" ? (it.metadata?.molienda || "Molido") : m.grind
            });
          }
        });
      } else {
        clean.push(it);
      }
    });
    if (migrated) {
      localStorage.setItem(CART_KEY, JSON.stringify(clean));
    }
    return clean;
  } catch {
    return [];
  }
}

function saveCart(cart) {
  localStorage.setItem(CART_KEY, JSON.stringify(cart));
}

function getSupabaseClient() {
  return window.supabaseClient || window.supabase || null;
}

/* ================= HEADER (BADGE) ================= */
function syncHeaderCounter() {
  if (typeof window.updateHeaderCartCount === "function") {
    window.updateHeaderCartCount();
  } else if (typeof window.syncHeaderCounter === "function") {
    window.syncHeaderCounter();
  } else {
    window.dispatchEvent(new Event("cartUpdated"));
  }
}

/* ================= SNACKBAR ================= */
function showSnackbar(message, type = "success", action) {
  const el = document.getElementById("snackbar");
  if (!el) return;
  el.innerHTML = "";
  const msgSpan = document.createElement("span");
  msgSpan.textContent = message;
  el.appendChild(msgSpan);

  const styleType = typeof type === "string" ? type : "warn";

  if (action && action.text) {
    const btn = document.createElement("button");
    btn.textContent = action.text;
    btn.className = "snackbar-action";
    btn.onclick = () => {
      el.classList.remove("show", "success", "error", "warn");
      if (action.callback) action.callback();
    };
    el.appendChild(btn);
    el.className = "snackbar show";
    if (styleType) el.classList.add(styleType);
  } else {
    el.className = "snackbar show";
    if (styleType) el.classList.add(styleType);
    const duration = typeof type === "number" ? type : 3500;
    setTimeout(() => el.classList.remove("show", "success", "error", "warn"), duration);
  }
}

/* ================= HEADER (TÍTULO) ================= */
function updateHeaderCartTitle(cart) {
  const label = document.getElementById("count-items");
  if (!label) return;

  const count = Array.isArray(cart) ? cart.length : 0;
  if (count > 0) {
    label.textContent = `${count} ${count === 1 ? "producto" : "productos"}`;
    label.classList.remove("hidden");
  } else {
    label.textContent = "";
    label.classList.add("hidden");
  }
}

/* ================= RENDER ================= */
let stocksCache = {};
let imagesCache = {};
let productsMetaCache = {};

async function fetchStocks(ids) {
  if (!ids.length) return;
  const sb = getSupabaseClient();
  if (!sb) return;

  const { data } = await sb
    .from("products")
    .select("id, stock, image_url, grind_type, presentation, category, finca")
    .in("id", ids);
  if (data) {
    data.forEach(p => {
      stocksCache[p.id] = p.stock;
      if (p.image_url) imagesCache[p.id] = p.image_url;
      productsMetaCache[p.id] = p;
    });
  }
}

/* ================= LÓGICA DE CUPONES ================= */
let appliedCoupon = null;

function calculateDiscount(subtotal, cart) {
  if (appliedCoupon) {
    return {
      percent: appliedCoupon.percent,
      amount: subtotal * (appliedCoupon.percent / 100),
      label: `Cupón ${appliedCoupon.code} (-${appliedCoupon.percent}%)`
    };
  }

  let discountTotal = 0;
  cart.forEach(item => {
    // Si el item tiene descuento por producto (ej: primera compra)
    if (item.discount_percent > 0) {
      const original = Number(item.price_original || 0);
      const current = Number(item.price || 0);
      const diff = original - current;
      if (diff > 0) {
        discountTotal += (diff * item.qty);
      }
    }
  });

  return {
    percent: 0,
    amount: discountTotal,
    label: "Descuento aplicado"
  };
}

async function renderCart() {
  const cart = getCart();
  const ids = [...new Set(cart.filter(i => i.type !== "service" && !String(i.product_id).startsWith("service_")).map(i => i.product_id))];

  await fetchStocks(ids);
  const isAdmin = await isAdminUser();
  updateHeaderCartTitle(cart);

  const container = document.getElementById("cart-container");
  const subtotalLabel = document.getElementById("subtotal-label");
  const totalLabel = document.getElementById("total-label");
  const discountRow = document.getElementById("discount-row");
  const discountLabel = document.getElementById("discount-amount");
  const discountDesc = document.getElementById("discount-description");
  const resumenBox = document.querySelector(".resumen-box");
  const main = document.querySelector("main");

  if (!container) return;

  // Preservar scroll antes de re-renderizar (evita salto hacia arriba en móvil)
  const slotEl = document.getElementById("resumen-items-slot");
  const savedWindowY = window.scrollY;
  const savedContainerScroll = container.scrollTop;
  const savedSlotScroll = slotEl ? slotEl.scrollTop : 0;
  const savedResumenScroll = resumenBox ? resumenBox.scrollTop : 0;

  if (!cart.length) {
    container.innerHTML = "";
    main?.classList.add("carrito-vacio-activo");
    document.body.classList.add("carrito-vacio");
    if (typeof window.syncAttendantHeader === "function") window.syncAttendantHeader();
    syncCartContainerPlacement();
    const headerNav = document.getElementById("cart-header-nav");
    if (headerNav) headerNav.style.display = "none";
    if (resumenBox) {
      resumenBox.style.display = "none";
      resumenBox.classList.remove("sheet-open");
    }
    document.getElementById("cart-sheet-backdrop")?.classList.remove("active");
    container.innerHTML = `
      <div class="empty-container">
        <div class="empty-icon-circle" aria-hidden="true">
          <span class="material-symbols-outlined">shopping_cart</span>
        </div>
        <h2 class="empty-title">Tu selección está vacía</h2>
        <p class="empty-sub">Agrega tu café favorito para continuar.</p>
        <button type="button" class="empty-btn" onclick="location.href='/pages/home/index.html#productos'">
          Seguir comprando
        </button>
      </div>
    `;
    return;
  }

  main?.classList.remove("carrito-vacio-activo");
  document.body.classList.remove("carrito-vacio");
  if (typeof window.syncAttendantHeader === "function") window.syncAttendantHeader();
  syncCartContainerPlacement();
  if (resumenBox) {
    resumenBox.style.display = "block";
    if (!resumenBox.dataset.userToggled) {
      resumenBox.classList.add("sheet-open");
      document.getElementById("resumen-sheet-handle")?.setAttribute("aria-expanded", "true");
    }
  }

  const template = document.getElementById("template-cart-item");
  const frag = document.createDocumentFragment();
  let subtotalOriginal = 0;
  let totalConDescuentoItems = 0;

  cart.forEach((item, index) => {
    const clone = template.content.cloneNode(true);
    const meta = productsMetaCache[item.product_id] || {};
    const qty = Number(item.qty || 1);
    const original = Number(item.price_original || item.price || 0);
    const current = Number(item.price || 0);

    const imgEl = clone.querySelector(".item-image");
    const pid = String(item.product_id || "");
    const resolvedImg = pid === "00000000-0000-4000-8000-000000000001"
      ? "/imagenes/trillado.svg"
      : pid === "00000000-0000-4000-8000-000000000002"
        ? "/imagenes/machine.png?v=2"
        : pid === "00000000-0000-4000-8000-000000000005"
          ? "/imagenes/servicio-completo.svg"
        : pid === "00000000-0000-4000-8000-000000000003"
          ? "/imagenes/smart-factory.png?v=3"
          : pid === BOLSA_EMPAQUE_ID
            ? BOLSA_EMPAQUE_IMG
            : (item.img || item.image_url || imagesCache[item.product_id] || "/imagenes/no-image.png");
    if (imgEl) {
      imgEl.src = resolvedImg;
      imgEl.alt = item.name || "Producto";
      imgEl.onerror = () => {
        imgEl.onerror = null;
        imgEl.src = "/imagenes/no-image.png";
      };
    }

    const grindText = item.grind || meta.grind_type || "";
    const presentationText = item.presentation || meta.presentation || "";
    const categoryText = item.category || meta.category || "";
    const eyebrowText = grindText || categoryText;
    const eyebrowEl = clone.querySelector(".item-eyebrow");
    if (eyebrowEl && eyebrowText) {
      eyebrowEl.textContent = eyebrowText;
      eyebrowEl.classList.remove("hidden");
    }

    clone.querySelector(".item-name").textContent = item.name || "Producto";

    // Desglose de precios por ítem
    const priceOldEl = clone.querySelector(".item-price-old");
    const discountBadgeEl = clone.querySelector(".item-discount-badge");
    const currentPriceEl = clone.querySelector(".item-price");
    const savingsPillEl = clone.querySelector(".item-savings-pill");

    if (item.discount_percent > 0) {
      if (priceOldEl) {
        priceOldEl.textContent = `L ${original.toFixed(2)}`;
        priceOldEl.classList.remove("hidden");
      }
      if (discountBadgeEl) {
        discountBadgeEl.textContent = `${item.discount_percent}% OFF`;
        discountBadgeEl.classList.remove("hidden");
      }
    }

    const lineSavings = Math.max(0, (original - current) * qty);
    if (savingsPillEl && lineSavings > 0) {
      savingsPillEl.textContent = `Ahorras L ${lineSavings.toFixed(2)}`;
      savingsPillEl.classList.remove("hidden");
    }

    currentPriceEl.innerHTML = `L ${current.toFixed(2)} <span class="unit-text">/ unidad</span>`;
    clone.querySelector(".qty-number").textContent = qty;

    const isService = item.type === "service" || String(item.product_id).startsWith("service_");
    const stock = isService ? 9999 : (stocksCache[item.product_id] ?? 999);

    const metaRowEl = clone.querySelector(".item-meta-row");
    if (metaRowEl) {
      const entries = [];
      const fincaRaw = String(item.finca || meta.finca || "").trim();
      if (!isService && fincaRaw) {
        const fincaLabel = /^finca\b/i.test(fincaRaw) ? fincaRaw : `Finca ${fincaRaw}`;
        entries.push({ type: "location", text: fincaLabel });
      }
      if (presentationText) entries.push({ text: presentationText, cls: "" });
      if (categoryText && categoryText !== eyebrowText) entries.push({ text: categoryText, cls: "" });
      if (isService) {
        entries.push({ text: "Disponible", cls: "item-meta-stock in-stock" });
      } else if (stock <= 0) {
        entries.push({ text: "Agotado", cls: "item-meta-stock out-stock" });
      } else if (qty > stock) {
        entries.push({ text: `Stock disponible: ${stock}`, cls: "item-meta-stock out-stock" });
      } else {
        entries.push({ text: "En existencia", cls: "item-meta-stock in-stock" });
      }

      entries.forEach((entry, idx) => {
        if (idx > 0) {
          const dot = document.createElement("span");
          dot.className = "item-meta-dot";
          dot.setAttribute("aria-hidden", "true");
          dot.textContent = "•";
          metaRowEl.appendChild(dot);
        }
        if (entry.type === "location") {
          const loc = document.createElement("span");
          loc.className = "item-meta-location";
          const pin = document.createElement("span");
          pin.className = "material-symbols-outlined item-meta-pin";
          pin.setAttribute("aria-hidden", "true");
          pin.textContent = "location_on";
          const txt = document.createElement("span");
          txt.textContent = entry.text;
          loc.appendChild(pin);
          loc.appendChild(txt);
          metaRowEl.appendChild(loc);
          return;
        }
        const span = document.createElement("span");
        if (entry.cls) span.className = entry.cls;
        span.textContent = entry.text;
        metaRowEl.appendChild(span);
      });
      metaRowEl.classList.remove("hidden");
    }

    const btnPlus = clone.querySelector('[data-action="plus"]');
    if (btnPlus && qty >= stock) btnPlus.disabled = true;

    if (!isService && qty >= stock) {
      const warning = document.createElement("div");
      warning.className = "stock-warning";
      warning.textContent = qty > stock ? "⚠ Cantidad supera el stock" : "No nos quedan más bolsas de café en inventario";
      const infoEl = clone.querySelector(".item-info");
      const dividerEl = clone.querySelector(".item-actions-divider");
      if (infoEl && dividerEl) infoEl.insertBefore(warning, dividerEl);
      else infoEl?.appendChild(warning);
    }

    clone.querySelectorAll("button").forEach(btn => btn.dataset.index = index);

    subtotalOriginal += original * qty;
    totalConDescuentoItems += current * qty;

    frag.appendChild(clone);
  });

  // Mostrar "Bolsa de empaque" en 0 solo para admin cuando hay servicios en el carrito
  const hasServiceInCart = cart.some(isServiceItem);
  const hasBolsaInCart = cart.some(isBolsaItem);
  if (isAdmin && hasServiceInCart && !hasBolsaInCart) {
    const clone = template.content.cloneNode(true);
    const itemEl = clone.querySelector(".item");
    if (itemEl) itemEl.classList.add("item-bolsa-empaque-placeholder");

    const imgEl = clone.querySelector(".item-image");
    if (imgEl) {
      imgEl.src = BOLSA_EMPAQUE_IMG;
      imgEl.alt = "Bolsa de empaque";
      imgEl.onerror = () => {
        imgEl.onerror = null;
        imgEl.src = "/imagenes/no-image.png";
      };
    }

    const eyebrowEl = clone.querySelector(".item-eyebrow");
    if (eyebrowEl) {
      eyebrowEl.textContent = "Empaque";
      eyebrowEl.classList.remove("hidden");
    }

    clone.querySelector(".item-name").textContent = "Bolsa de empaque";
    clone.querySelector(".item-price").innerHTML = `L ${BOLSA_EMPAQUE_PRICE.toFixed(2)} <span class="unit-text">/ unidad</span>`;
    clone.querySelector(".qty-number").textContent = "0";

    const metaRowEl = clone.querySelector(".item-meta-row");
    if (metaRowEl) {
      const s1 = document.createElement("span");
      s1.textContent = "Para servicios";
      const dot = document.createElement("span");
      dot.className = "item-meta-dot";
      dot.setAttribute("aria-hidden", "true");
      dot.textContent = "•";
      const s2 = document.createElement("span");
      s2.className = "item-meta-stock in-stock";
      s2.textContent = "Opcional";
      metaRowEl.appendChild(s1);
      metaRowEl.appendChild(dot);
      metaRowEl.appendChild(s2);
      metaRowEl.classList.remove("hidden");
    }

    const btnMinus = clone.querySelector('[data-action="minus"]');
    if (btnMinus) btnMinus.disabled = true;

    const btnPlus = clone.querySelector('[data-action="plus"]');
    if (btnPlus) btnPlus.dataset.action = "bolsa-plus";

    const btnDel = clone.querySelector('[data-action="del"]');
    if (btnDel) btnDel.style.visibility = "hidden";

    frag.appendChild(clone);
  }

  container.replaceChildren(frag);

  // Restaurar scroll exacto tras reemplazar nodos sin colapsar altura
  const restoreScroll = () => {
    if (slotEl) slotEl.scrollTop = savedSlotScroll;
    if (resumenBox) resumenBox.scrollTop = savedResumenScroll;
    container.scrollTop = savedContainerScroll;
    if (Math.abs(window.scrollY - savedWindowY) > 1) {
      window.scrollTo(0, savedWindowY);
    }
  };
  restoreScroll();
  requestAnimationFrame(restoreScroll);

  const discountFromItems = subtotalOriginal - totalConDescuentoItems;
  const subtotalParaCupon = totalConDescuentoItems;

  let discountFromCoupon = 0;

  if (appliedCoupon) {
    discountFromCoupon = subtotalParaCupon * (appliedCoupon.percent / 100);
  }

  const totalFinal = subtotalOriginal - discountFromItems - discountFromCoupon;

  if (subtotalLabel) subtotalLabel.textContent = `L ${subtotalOriginal.toFixed(2)}`;

  // Fila de Ahorro por productos
  const itemsRow = document.getElementById("items-discount-row");
  const itemsAmount = document.getElementById("items-discount-amount");
  if (discountFromItems > 0) {
    itemsRow?.classList.remove("hidden");
    if (itemsAmount) itemsAmount.textContent = `-L ${discountFromItems.toFixed(2)}`;
  } else {
    itemsRow?.classList.add("hidden");
  }

  // Fila de Cupón
  const couponRow = document.getElementById("coupon-discount-row");
  const couponAmount = document.getElementById("coupon-discount-amount");
  const couponDesc = document.getElementById("coupon-discount-description");
  if (discountFromCoupon > 0 && appliedCoupon) {
    couponRow?.classList.remove("hidden");
    if (couponDesc) couponDesc.textContent = `${appliedCoupon.code} (-${appliedCoupon.percent}%)`;
    if (couponAmount) couponAmount.textContent = `-L ${discountFromCoupon.toFixed(2)}`;
  } else {
    couponRow?.classList.add("hidden");
  }

  if (totalLabel) totalLabel.textContent = `L ${totalFinal.toFixed(2)}`;
  const checkoutBtnTotal = document.getElementById("checkout-btn-total");
  if (checkoutBtnTotal) checkoutBtnTotal.textContent = `L ${totalFinal.toFixed(2)}`;
  syncHeaderCounter();
}

// Lógica de aplicar cupón
document.getElementById("apply-coupon-btn")?.addEventListener("click", () => {
  const input = document.getElementById("coupon-input");
  const code = input.value.trim().toUpperCase();
  const msgBox = document.getElementById("coupon-message");
  const msgText = document.getElementById("coupon-text");

  if (!code) return;

  if (code === "CORTERO15") {
    appliedCoupon = { code: "CORTERO15", percent: 15 };
    msgBox.classList.remove("hidden");
    msgText.textContent = `Cupón ${code} aplicado (-15%)`;
    input.disabled = true;
    const btn = document.getElementById("apply-coupon-btn");
    if (btn) btn.disabled = true;
    renderCart();
    showSnackbar("¡Cupón aplicado con éxito!");
  } else {
    showSnackbar("El cupón ingresado no es válido.");
    input.value = "";
  }
});

/* ================= CONTROLES +/-/DELETE ================= */
document.getElementById("cart-container")?.addEventListener("click", async e => {
  const btn = e.target.closest("button");
  if (!btn) return;

  const action = btn.dataset.action;
  const cart = getCart();

  if (action === "bolsa-plus") {
    const existing = cart.find(isBolsaItem);
    if (existing) {
      existing.qty = Number(existing.qty || 0) + 1;
    } else {
      cart.push(createBolsaCartItem(1));
    }
    saveCart(cart);
    await renderCart();
    return;
  }

  const index = Number(btn.dataset.index);
  if (!cart[index]) return;

  if (action === "plus") {
    const isSvc = isServiceItem(cart[index]) || isBolsaItem(cart[index]);
    const stock = isSvc ? 9999 : (stocksCache[cart[index].product_id] ?? 999);
    if (cart[index].qty < stock) {
      cart[index].qty++;
    } else {
      showSnackbar("Stock máximo alcanzado para este producto");
    }
  }
  if (action === "minus") {
    cart[index].qty--;
    if (cart[index].qty <= 0) cart.splice(index, 1);
  }
  if (action === "del") cart.splice(index, 1);

  saveCart(cart);
  await renderCart();
});

/* ================= CHECKOUT ================= */
document.getElementById("proceder-btn")?.addEventListener("click", async () => {
  const cart = getCart();
  if (!cart.length) return;

  const sb = getSupabaseClient();
  if (!sb) {
    location.href = "/pages/auth/login.html?redirect=carrito";
    return;
  }

  const { data, error: sessionError } = await sb.auth.getSession();
  if (sessionError) {
    showSnackbar("No se pudo validar tu sesión. Intenta de nuevo.");
    return;
  }

  if (!data?.session) {
    showSnackbar("Debes iniciar sesión para procesar tu pedido. Serás redireccionado al login.", 5000, {
      text: "Aceptar",
      callback: () => {
        location.href = "/pages/auth/login.html?redirect=carrito";
      }
    });
    return;
  }

  const authUser = data.session.user;
  const authId = authUser.id;
  const authEmail = authUser.email;

  let userRow = null;

  const { data: byId, error: errById } = await sb
    .from("users")
    .select("rol")
    .eq("id", authId)
    .maybeSingle();

  if (errById) {
    showSnackbar("No se pudo validar tu cuenta.");
    return;
  }

  userRow = byId;

  if (!userRow && authEmail) {
    const { data: byEmail, error: errByEmail } = await sb
      .from("users")
      .select("rol")
      .eq("email", authEmail)
      .maybeSingle();

    if (errByEmail) {
      showSnackbar("No se pudo validar tu cuenta.");
      return;
    }

    userRow = byEmail;
  }

  if (!userRow) {
    showSnackbar("Tu usuario no está registrado.");
    return;
  }

  const invalid = cart.some(p => !p.product_id);
  if (invalid) {
    showSnackbar("Algunos productos necesitan actualizarse. Vuelve a agregarlos.");
    return;
  }

  const physicalItems = cart.filter(i => i.type !== "service" && !String(i.product_id).startsWith("service_"));
  const ids = [...new Set(physicalItems.map(i => String(i.product_id)))];

  if (ids.length) {
    const { data: products, error: productsError } = await sb
      .from("products")
      .select("id, stock, name")
      .in("id", ids);

    if (productsError) {
      showSnackbar("No se pudo validar el carrito. Intenta de nuevo.");
      return;
    }

    const stockMap = {};
    (products || []).forEach(p => stockMap[String(p.id)] = { stock: p.stock, name: p.name });

    const missing = ids.filter(id => !stockMap[id]);
    if (missing.length) {
      showSnackbar("Algunos productos ya no están disponibles. Vuelve a agregarlos.");
      return;
    }

    for (const item of physicalItems) {
      const meta = stockMap[String(item.product_id)];
      if (meta && item.qty > meta.stock) {
        showSnackbar(`Lo sentimos, solo quedan ${meta.stock} unidades de ${meta.name}.`);
        return;
      }
    }
  }

  localStorage.setItem(CHECKOUT_KEY, JSON.stringify(cart));
  try { sessionStorage.removeItem("pos_client"); } catch (_) {}
  location.href = "/pages/profile/datos_cliente.html";
});

/* ================= BOTTOM SHEET RESUMEN (MÓVIL) ================= */
function syncCartContainerPlacement() {
  const container = document.getElementById("cart-container");
  const colProductos = document.querySelector(".col-productos");
  const sheetSlot = document.getElementById("resumen-items-slot");
  if (!container || !colProductos || !sheetSlot) return;

  const isMobile = window.matchMedia("(max-width: 900px)").matches;
  const isEmpty = document.body.classList.contains("carrito-vacio");

  if (isMobile && !isEmpty) {
    if (container.parentElement !== sheetSlot) {
      sheetSlot.appendChild(container);
    }
  } else {
    if (container.parentElement !== colProductos) {
      colProductos.appendChild(container);
    }
  }
}

window.addEventListener("resize", syncCartContainerPlacement);

function initResumenBottomSheet() {
  // Vista plana activa en móvil (sin comportamiento colapsable de Bottom Sheet)
}

/* ================= INIT ================= */
try { sessionStorage.removeItem("pos_client"); } catch (_) {}
window.addEventListener("pageshow", () => {
  try { sessionStorage.removeItem("pos_client"); } catch (_) {}
});
initResumenBottomSheet();
renderCart();

document.addEventListener("header:ready", () => {
  syncHeaderCounter();
  updateHeaderCartTitle(getCart());
});
