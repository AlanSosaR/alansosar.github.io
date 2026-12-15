/* ============================================================
   MAIN.JS — Café Cortero 2025 (FINAL DEFINITIVO)
   UI + CARRITO + CARRUSELES + SUPABASE
============================================================ */
let currentProduct = null;
let lastOrderDate = null; // 🔑 Fecha del último pedido
/* ========================= SAFE ========================= */
function safe(id) {
  return document.getElementById(id);
}

/* ========================= NOTIFICACIONES ========================= */
function showSnack(msg, duration = 3000) {
  const snack = safe("snackbar");
  if (!snack) return;
  snack.textContent = msg;
  snack.classList.add("show");
  setTimeout(() => snack.classList.remove("show"), duration);
}

/* ========================= EMPTY CATALOG ========================= */
function showEmptyCatalog() {
  safe("empty-catalog")?.classList.remove("hidden");
  document.querySelector(".product-main")?.classList.add("hidden");
  document.querySelector(".related")?.classList.add("hidden");
}

function hideEmptyCatalog() {
  safe("empty-catalog")?.classList.add("hidden");
  document.querySelector(".product-main")?.classList.remove("hidden");
  document.querySelector(".related")?.classList.remove("hidden");
}

/* ========================= CARRITO = :root ========================= */
const CART_KEY = "cafecortero_cart";
const FAV_KEY = "cafecortero_favs";

function getFavorites() {
  try {
    return JSON.parse(localStorage.getItem(FAV_KEY)) || [];
  } catch {
    return [];
  }
}

function saveFavorites(favs) {
  localStorage.setItem(FAV_KEY, JSON.stringify(favs));
}

function isFavorite(productId) {
  return getFavorites().includes(productId);
}

function toggleFavorite(productId) {
  let favs = getFavorites();

  // Si ya es favorito, lo quitamos.
  // Si no lo es, reemplazamos lo que haya por este nuevo (Single Favorite)
  if (favs.includes(productId)) {
    favs = [];
  } else {
    favs = [productId];
  }

  saveFavorites(favs);
  loadSimilarProducts(); // Recargar para reordenar
}

function getCart() {
  try {
    return JSON.parse(localStorage.getItem(CART_KEY)) || [];
  } catch {
    return [];
  }
}

function saveCart(cart) {
  localStorage.setItem(CART_KEY, JSON.stringify(cart));
}

/* 🔑 cantidad del producto en carrito */
function getQtyInCart(productId) {
  const cart = getCart();
  const item = cart.find(p => p.product_id === productId);
  return item ? Number(item.qty) : 0;
}

/* 🔑 estado visual de stock */
function getStockStatus(stockBD, qtyInCart) {
  const available = stockBD - qtyInCart;
  console.log(`📦 Stock BD: ${stockBD}, En Carrito: ${qtyInCart}, Disponible: ${available}`);

  if (available <= 0) {
    return { label: "No disponible", className: "out" };
  }
  if (available <= 5) {
    return { label: `Últimas ${available} bolsas`, className: "low" };
  }
  // Si hay más de 5, no mostrar texto de estado para diseño más limpio
  return { label: "", className: "available" };
}

/* 🔑 Lógica de Descuento (Primera Compra / Nueva Promoción) */
async function checkUserLastOrder() {
  const sb = window.supabaseClient;
  const user = window.supabaseAuth.getCurrentUser();
  if (!sb || !user) {
    lastOrderDate = null;
    return;
  }

  try {
    const { data, error } = await sb
      .from("orders")
      .select("created_at")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(1);

    if (data && data.length > 0) {
      lastOrderDate = new Date(data[0].created_at);
    } else {
      lastOrderDate = null; // Primerizo
    }

    // Ya no mostramos el mensaje de "descuentos aplicados" para reducir ruido visual,
    // simplemente las píldoras dejarán de aparecer automáticamente.
    console.log("📅 Fecha último pedido establecida:", lastOrderDate);
  } catch (e) {
    console.warn("⚠️ No se pudo obtener el historial de pedidos:", e);
  }
}

function getActiveDiscount(product) {
  if (!product.discount || product.discount <= 0) return 0;

  // Si no está logueado o es primerizo -> Mostrar descuento
  if (!lastOrderDate) return product.discount;

  // Si tiene pedidos, solo mostrar si el producto se actualizó DESPUÉS del pedido
  const productUpdate = product.updated_at ? new Date(product.updated_at) : new Date(product.created_at || 0);
  if (productUpdate > lastOrderDate) {
    return product.discount;
  }

  // 🔑 ADMIN EXCLUSION: Los administradores siempre ven descuentos para previsualizar
  const user = window.supabaseAuth.getCurrentUser();
  if (user && user.rol === "admin") return product.discount;

  return 0; // Descuento agotado para este usuario
}

/* 🔑 CONTROL DE BOTONES + / − / ADD */
function updateQtyControls(productId, stockBD) {
  const qtyEl = safe("qty-number");
  const btnPlus = safe("qty-plus");
  const btnMinus = safe("qty-minus");
  const addBtn = safe("product-add");

  if (!qtyEl || !btnPlus || !btnMinus || !addBtn) return;

  const qty = Number(qtyEl.textContent);
  const qtyInCart = getQtyInCart(productId);
  const available = stockBD - qtyInCart;

  // Bloqueo total si no hay nada
  if (available <= 0) {
    btnPlus.disabled = true;
    btnMinus.disabled = true;
    addBtn.disabled = true;
  } else {
    btnMinus.disabled = qty <= 1;
    btnPlus.disabled = qty >= available;
    addBtn.disabled = qty > available;
  }

  const pcQtyEl = safe("pc-sticky-qty-number");
  const pcPlus = safe("pc-sticky-qty-plus");
  const pcMinus = safe("pc-sticky-qty-minus");
  const pcAdd = safe("pc-sticky-add");
  if (pcQtyEl) pcQtyEl.textContent = String(qty);
  if (pcPlus) pcPlus.disabled = btnPlus.disabled;
  if (pcMinus) pcMinus.disabled = btnMinus.disabled;
  if (pcAdd) pcAdd.disabled = addBtn.disabled;
}



function animateCartBadge() {
  const badge = safe("cart-count");
  if (!badge) return;
  badge.classList.remove("animate");
  void badge.offsetWidth;
  badge.classList.add("animate");
}

let cartAddedTimer = null;

function closeCartAddedPopover() {
  const pop = safe("cart-added-popover");
  if (!pop) return;
  pop.classList.remove("open");
  pop.setAttribute("aria-hidden", "true");
  clearTimeout(cartAddedTimer);
}

function showCartAddedPopover(product, totalCartCount) {
  const pop = safe("cart-added-popover");
  if (!pop || !product) return;

  const imgEl = safe("cart-added-img");
  if (imgEl) {
    imgEl.src = product.img || "/imagenes/no-image.png";
    imgEl.onerror = () => { imgEl.src = "/imagenes/no-image.png"; };
  }
  const nameEl = safe("cart-added-name");
  if (nameEl) nameEl.textContent = product.name || "Café";

  const metaEl = safe("cart-added-meta");
  if (metaEl) {
    metaEl.textContent = [
      product.presentation,
      product.grind,
      `× ${Number(product.qty || 1)}`
    ].filter(Boolean).join(" · ");
  }

  const priceEl = safe("cart-added-price");
  if (priceEl) {
    const subtotal = Number(product.price || 0) * Number(product.qty || 1);
    priceEl.textContent = `L ${subtotal.toFixed(2)}`;
  }

  const viewBtn = safe("cart-added-view-btn");
  if (viewBtn) {
    viewBtn.textContent = `Ver carrito (${totalCartCount})`;
  }

  if (!pop.dataset.bound) {
    pop.dataset.bound = "1";
    safe("cart-added-continue-btn")?.addEventListener("click", closeCartAddedPopover);
    pop.addEventListener("mouseenter", () => clearTimeout(cartAddedTimer));
    pop.addEventListener("mouseleave", () => {
      clearTimeout(cartAddedTimer);
      cartAddedTimer = setTimeout(closeCartAddedPopover, 4500);
    });
    document.addEventListener("click", (e) => {
      if (!pop.classList.contains("open")) return;
      if (pop.contains(e.target) || e.target.closest("#product-add, #pc-sticky-add")) return;
      closeCartAddedPopover();
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && pop.classList.contains("open")) closeCartAddedPopover();
    });
  }

  pop.classList.add("open");
  pop.setAttribute("aria-hidden", "false");
  clearTimeout(cartAddedTimer);
  cartAddedTimer = setTimeout(closeCartAddedPopover, 5000);
}

function addToCart(product) {
  const cart = getCart();
  const index = cart.findIndex(p => p.product_id === product.product_id);

  if (index >= 0) {
    cart[index].qty += product.qty;
  } else {
    cart.push(product);
  }

  saveCart(cart);

  // 🔑 NOTIFICA AL HEADER EN TIEMPO REAL
  window.dispatchEvent(new Event("cartUpdated"));

  animateCartBadge();

  const totalCount = cart.reduce((sum, item) => sum + Number(item.qty || 0), 0);
  showCartAddedPopover(product, totalCount);
}

/* =========================
   FORMATO TELÉFONO
========================= */
function formatPhoneLink(raw) {
  const digits = raw.replace(/\D/g, "");
  if (digits.length === 11) {
    const pretty = `+${digits.slice(0,3)} ${digits.slice(3,7)}-${digits.slice(7)}`;
    return `<a href="https://wa.me/${digits}" target="_blank" class="contact-link">${pretty}</a>`;
  }
  const pretty = `+${digits.slice(0,3)} ${digits.slice(3,7)}-${digits.slice(7)}`;
  return `<a href="https://wa.me/${digits}" target="_blank" class="contact-link">${digits}</a>`;
}

/* =========================
   RENDER PRODUCTO PRINCIPAL
========================= */
function renderMainProduct(product) {
  currentProduct = product; // 🔑 CLAVE (NO QUITAR)

  safe("product-name").textContent = product.name || "";
  safe("product-description").textContent = product.description || "";

  const badge = [
    product.presentation,
    product.grind_type,
    product.category
  ].filter(Boolean).join(" · ");

  // FICHA TÉCNICA DINÁMICA
  const specsContainer = safe("product-specs");
  if (specsContainer) {
    const leftSpecs = [
      { label: "Finca", value: product.finca, icon: "/imagenes/field.png" },
      { label: "Variedad", value: product.variedad, icon: "/imagenes/sprouts.png" },
      { label: "Proceso", value: product.proceso, icon: "/imagenes/smart-factory.png" },
      { label: "Perfil", value: product.perfil, icon: "palette" }
    ];

    const rightSpecs = [
      { label: "Productor", value: product.productor, icon: "/imagenes/farmer.png" },
      { label: "Altitud", value: product.altitud, icon: "/imagenes/mountain.png" },
      { label: "Fecha de tueste", value: product.fecha_tueste, icon: "/imagenes/calendar.png" },
      { label: "Tueste", value: product.tueste, icon: "/imagenes/tueste.png" }
    ];

    const bottomSpecs = [
      { label: "Origen", value: product.origen, icon: "/imagenes/map.png" }
    ];

    const prepIcons = {
      "Filtro": "coffee_maker",
      "Prensa francesa": "air",
      "V60": "science",
      "Espresso": "local_cafe"
    };

    const renderSpec = s => {
      if (!s.value || s.value.trim() === "") return "";
      if (s.label === "Tueste") {
        return `
          <div class="spec-item spec-item-tueste">
            <div class="spec-info">
              <div class="spec-tueste-head">
                <span class="spec-label">${s.label}</span>
                <span class="spec-value">${s.value}</span>
              </div>
              <img src="/imagenes/tueste.png?v=1797372500" class="spec-tueste-beans" alt="${s.label} ${s.value}">
            </div>
          </div>
        `;
      }
      const isPng = s.icon.includes(".png");
      return `
        <div class="spec-item">
          ${isPng ? `<img src="${s.icon}" class="spec-icon-png" alt="${s.label}">` : `<span class="material-symbols-outlined">${s.icon}</span>`}
          <div class="spec-info">
            <span class="spec-label">${s.label}</span>
            <span class="spec-value">${s.value}</span>
          </div>
        </div>
      `;
    };

    const prepHtml = (() => {
      if (!product.preparation) return "";
      const items = product.preparation.split(",").map(v => v.trim()).filter(Boolean);
      if (!items.length) return "";
      const chips = items.map(v => `
        <span class="prep-chip">
          <span class="material-symbols-outlined">${prepIcons[v] || "local_cafe"}</span>
          ${v}
        </span>
      `).join("");
      return `
        <div class="spec-row-full">
          <div class="spec-info">
            <span class="spec-label">Recomendado para</span>
            <div class="prep-chips-wrap">${chips}</div>
          </div>
        </div>
      `;
    })();

    specsContainer.classList.remove("expanded");
    specsContainer.innerHTML = `
      <button type="button" class="specs-mobile-toggle" aria-expanded="false">
        <span class="specs-toggle-left">
          <span class="material-symbols-outlined specs-toggle-icon">receipt_long</span>
          <span class="specs-toggle-text">Perfil y trazabilidad</span>
        </span>
        <span class="material-symbols-outlined specs-toggle-chevron">expand_more</span>
      </button>
      <div class="specs-body">
        <div class="specs-col">
          ${leftSpecs.filter(s => s.value).map(renderSpec).join("")}
        </div>
        <div class="specs-col">
          ${rightSpecs.filter(s => s.value).map(renderSpec).join("")}
        </div>
        ${bottomSpecs.filter(s => s.value).map(s => `
          <div class="spec-row-full">
            ${renderSpec(s)}
          </div>
        `).join("")}
        ${prepHtml}
        <div class="spec-contact">
          <div class="contact-info-wrap">
            <img src="/imagenes/contact-mail.png" class="spec-icon-png" alt="Contacto">
            <div class="spec-info">
              <span class="spec-label">Contacto:</span>
              <span class="spec-value">
                ${formatPhoneLink(window.siteSettings?.whatsapp_numero || "50496670613")} / 
                ${formatPhoneLink(window.siteSettings?.whatsapp_numero2 || "50498675101")}
              </span>
            </div>
          </div>
          <img src="/imagenes/arabica.svg" class="arabica-seal" alt="100% Arábica">
        </div>
        <div class="product-footer-sheet">
          <div class="footer-text">
            <p class="enjoy-msg">¡Disfrútalo y Compártelo!</p>
          </div>
        </div>
      </div>
    `;

    specsContainer.onclick = (e) => {
      if (!window.matchMedia("(max-width: 768px)").matches) return;
      if (e.target.closest("a")) return;
      const isExpanded = specsContainer.classList.toggle("expanded");
      const toggleBtn = specsContainer.querySelector(".specs-mobile-toggle");
      if (toggleBtn) {
        toggleBtn.setAttribute("aria-expanded", isExpanded ? "true" : "false");
      }
    };
  }

  const subtitleEl = safe("product-subtitle") || safe("product-badge");
  if (subtitleEl) subtitleEl.textContent = badge;

  const activeDiscount = getActiveDiscount(product);
  const finalPrice = activeDiscount > 0 ? Math.floor(product.price * (1 - activeDiscount / 100)) : product.price;

  // Precio destacado debajo del título (estilo nuevo: precio + tachado + chip descuento)
  const heroPriceEl = safe("product-hero-price");
  if (heroPriceEl) {
    if (activeDiscount > 0) {
      heroPriceEl.innerHTML = `
        <span class="hero-price-val">L ${Number(finalPrice).toFixed(2)}</span>
        <span class="hero-price-original">L ${Number(product.price).toFixed(2)}</span>
        <div class="hero-discount-wrap">
          <span class="hero-price-discount">-${activeDiscount}%</span>
          <span class="hero-discount-note">en tu primer pedido</span>
        </div>
      `;
    } else {
      heroPriceEl.innerHTML = `
        <span class="hero-price-val">L ${Number(finalPrice).toFixed(2)}</span>
      `;
    }
  }

  const priceEl = safe("product-price");
  if (priceEl) {
    if (activeDiscount > 0) {
      priceEl.innerHTML = `L ${Number(finalPrice).toFixed(2)} <span class="hero-price-striked">L ${Number(product.price).toFixed(2)}</span>`;
    } else {
      priceEl.innerHTML = `L ${Number(finalPrice).toFixed(2)}`;
    }
  }

  const img = safe("product-image");
  img.classList.remove("swap");
  void img.offsetWidth;
  img.classList.add("swap");

  img.src = product.image_url || "/imagenes/no-image.png";
  img.onerror = () => img.src = "/imagenes/no-image.png";

  const pcImg = safe("pc-sticky-img");
  if (pcImg) {
    pcImg.src = product.image_url || "/imagenes/no-image.png";
    pcImg.onerror = () => { pcImg.src = "/imagenes/no-image.png"; };
  }
  const pcName = safe("pc-sticky-name");
  if (pcName) pcName.textContent = product.name || "";
  const pcSub = safe("pc-sticky-sub");
  if (pcSub) pcSub.textContent = badge;

  const addBtn = safe("product-add");
  addBtn.dataset.id = product.id;
  addBtn.dataset.stock = product.stock ?? 0;

  const stockBD = Number(product.stock ?? 0);
  const qtyInCart = getQtyInCart(product.id);

  const statusEl = safe("product-status");
  if (statusEl) {
    statusEl.classList.remove("available", "low", "out");
    const status = getStockStatus(stockBD, qtyInCart);
    console.log(`🔍 Cargando producto: ${product.name}, Stock: ${stockBD}, Status detectado: ${status.label}`);
    statusEl.textContent = status.label;
    statusEl.classList.add(status.className);
  }

  safe("qty-number").textContent = "1";
  updateQtyControls(product.id, stockBD);
  syncProductPrice();
}

/**
 * 🔑 Sincroniza el precio mostrado con la cantidad seleccionada
 */
function syncProductPrice() {
  if (!currentProduct) return;
  const qty = parseInt(safe("qty-number")?.textContent || "1", 10);
  const activeDiscount = getActiveDiscount(currentProduct);
  const unitPrice = activeDiscount > 0
    ? Math.floor(currentProduct.price * (1 - activeDiscount / 100))
    : currentProduct.price;

  const totalPrice = unitPrice * qty;
  const totalOriginal = currentProduct.price * qty;

  const priceEl = safe("product-price");
  const priceHtml = activeDiscount > 0
    ? `L ${Number(totalPrice).toFixed(2)} <span class="hero-price-striked">L ${Number(totalOriginal).toFixed(2)}</span>`
    : `L ${Number(totalPrice).toFixed(2)}`;
  if (priceEl) priceEl.innerHTML = priceHtml;
  const pcPriceEl = safe("pc-sticky-price");
  if (pcPriceEl) pcPriceEl.innerHTML = priceHtml;
  const pcQtyEl = safe("pc-sticky-qty-number");
  if (pcQtyEl) pcQtyEl.textContent = String(qty);
}

/* =========================
   CARRUSEL — ESTADO
========================= */
let similarIndex = 0;

/* =========================
   DOTS DINÁMICOS
========================= */
function renderCarouselDots(count) {
  const dotsContainer = document.querySelector(".carousel-dots");
  if (!dotsContainer) return;

  dotsContainer.innerHTML = "";

  for (let i = 0; i < count; i++) {
    const dot = document.createElement("span");
    dot.className = "dot";
    if (i === 0) dot.classList.add("active");

    dot.onclick = () => {
      similarIndex = i;
      updateSimilarUI();
    };

    dotsContainer.appendChild(dot);
  }
}

/* =========================
   SIMILARES (DESDE BD)
========================= */
async function loadSimilarProducts() {
  const cont = safe("lista-similares");
  if (!cont) return;

  const { data, error } = await window.supabaseClient
    .from("products")
    .select("*")
    .eq("featured", true)
    .eq("status", "activo")
    .neq("category", "Servicios")
    .gt("stock", 0)
    .order("created_at", { ascending: false });

  if (error || !data || !data.length) {
    cont.innerHTML = "";
    showEmptyCatalog();
    return;
  }

  hideEmptyCatalog();

  const favs = getFavorites();
  // Ordenar: Favoritos primero
  data.sort((a, b) => {
    const isA = favs.includes(a.id);
    const isB = favs.includes(b.id);
    if (isA && !isB) return -1;
    if (!isA && isB) return 1;
    return 0;
  });

  cont.innerHTML = data.map(p => {
    const activeFav = isFavorite(p.id) ? 'active' : '';
    const heartIcon = isFavorite(p.id) ? 'fa-solid fa-heart' : 'fa-regular fa-heart';
    const activeDiscount = getActiveDiscount(p);
    const finalPrice = activeDiscount > 0
      ? Math.floor(p.price * (1 - activeDiscount / 100))
      : p.price;

    return `
    <div class="similar-card"
      data-id="${p.id}"
      data-name="${p.name}"
      data-price="${p.price}"
      data-img="${p.image_url || "/imagenes/no-image.png"}"
      data-description="${p.description || ""}"
      data-category="${p.category || ""}"
      data-grind="${p.grind_type || ""}"
      data-presentation="${p.presentation || ""}"
      data-stock="${p.stock ?? 0}"
      data-finca="${p.finca || ""}"
      data-altitud="${p.altitud || ""}"
      data-productor="${p.productor || ""}"
      data-origen="${p.origen || ""}"
      data-proceso="${p.proceso || ""}"
      data-perfil="${p.perfil || ""}"
      data-variedad="${p.variedad || ""}"
      data-nivel-tueste="${p.tueste || ""}"
      data-tueste="${p.fecha_tueste || ""}"
      data-preparation="${p.preparation || ""}"
      data-discount="${activeDiscount}"
    >
      <div class="similar-img-cont">
        <img src="${p.image_url || "/imagenes/no-image.png"}"
             onerror="this.src='/imagenes/no-image.png'">
        ${activeDiscount > 0 ? `<div class="discount-badge">${activeDiscount}% <span>OFF</span></div>` : ""}
      </div>
      <div class="similar-info">
        <h4>${p.name}</h4>
        
        <div class="card-footer-3col">
          <span class="weight-label">${[p.presentation, p.grind_type].filter(Boolean).join(" · ")}</span>
          
          <button class="fav-btn ${activeFav}" onclick="event.stopPropagation(); toggleFavorite('${p.id}')">
            <i class="${heartIcon}"></i>
          </button>

          <div class="price-pill-wrap">
            <div class="price-pill">L ${Number(finalPrice).toFixed(2)}</div>
            ${activeDiscount > 0 ? `<span class="price-original-striked">L ${Number(p.price).toFixed(2)}</span>` : ""}
          </div>
        </div>
      </div>
    </div>
  `;
  }).join("");

  renderCarouselDots(data.length);
  bindSimilarCardEvents();
  initDefaultProduct();
  initSimilarCarousel();
}

/* =========================
   PRODUCTO POR DEFECTO
========================= */
function initDefaultProduct() {
  const firstCard = document.querySelector(".similar-card");
  if (!firstCard) return;

  renderMainProduct({
    id: firstCard.dataset.id,
    name: firstCard.dataset.name,
    description: firstCard.dataset.description,
    category: firstCard.dataset.category,
    grind_type: firstCard.dataset.grind,
    presentation: firstCard.dataset.presentation,
    price: Number(firstCard.dataset.price),
    stock: Number(firstCard.dataset.stock || 0),
    image_url: firstCard.dataset.img,
    finca: firstCard.dataset.finca,
    altitud: firstCard.dataset.altitud,
    productor: firstCard.dataset.productor,
    origen: firstCard.dataset.origen,
    proceso: firstCard.dataset.proceso,
    perfil: firstCard.dataset.perfil,
    variedad: firstCard.dataset.variedad,
    tueste: firstCard.dataset.nivelTueste,
    fecha_tueste: firstCard.dataset.tueste,
    preparation: firstCard.dataset.preparation,
    discount: Number(firstCard.dataset.discount || 0)
  });

  document.querySelectorAll(".similar-card")
    .forEach(c => c.classList.remove("active-card"));

  firstCard.classList.add("active-card");
  similarIndex = 0;
}

/* =========================
   EVENTOS DE CARDS
========================= */
function bindSimilarCardEvents() {
  const cards = document.querySelectorAll(".similar-card");
  const productSection = document.querySelector(".product-main");

  cards.forEach((card, idx) => {
    card.addEventListener("mousedown", e => e.preventDefault());

    card.onclick = () => {
      similarIndex = idx;

      cards.forEach(c => c.classList.remove("active-card"));
      card.classList.add("active-card");

      renderMainProduct({
        id: card.dataset.id,
        name: card.dataset.name,
        description: card.dataset.description,
        category: card.dataset.category,
        grind_type: card.dataset.grind,
        presentation: card.dataset.presentation,
        price: Number(card.dataset.price),
        stock: Number(card.dataset.stock || 0),
        image_url: card.dataset.img,
        finca: card.dataset.finca,
        altitud: card.dataset.altitud,
        productor: card.dataset.productor,
        origen: card.dataset.origen,
        proceso: card.dataset.proceso,
        perfil: card.dataset.perfil,
        variedad: card.dataset.variedad,
        tueste: card.dataset.nivelTueste,
        fecha_tueste: card.dataset.tueste,
        preparation: card.dataset.preparation,
        discount: Number(card.dataset.discount || 0)
      });

      if (productSection) {
        const topOffset = window.innerWidth <= 768 ? 80 : 88;
        const targetY = Math.max(0, productSection.getBoundingClientRect().top + window.scrollY - topOffset);
        window.scrollTo({ top: targetY, behavior: "smooth" });
      }
      updateSimilarUI();
    };
  });
}

/* =========================
   CARRUSEL UI
========================= */
function initSimilarCarousel() {
  const prev = safe("similar-prev");
  const next = safe("similar-next");

  prev && (prev.onclick = () => {
    if (similarIndex > 0) {
      similarIndex--;
      updateSimilarUI();
    }
  });

  next && (next.onclick = () => {
    const cards = document.querySelectorAll(".similar-card");
    if (similarIndex < cards.length - 1) {
      similarIndex++;
      updateSimilarUI();
    }
  });

  requestAnimationFrame(() => {
    requestAnimationFrame(updateSimilarUI);
  });
}

function updateSimilarUI() {
  const list = safe("lista-similares");
  if (!list) return;

  const cards = list.querySelectorAll(".similar-card");
  const dots = document.querySelectorAll(".carousel-dots .dot");
  if (!cards.length) return;

  const rect = cards[0].getBoundingClientRect();
  if (rect.width === 0) return;

  const gap = parseInt(getComputedStyle(list).gap || 16, 10);
  const CARD_WIDTH = rect.width + gap;

  list.scrollTo({
    left: CARD_WIDTH * similarIndex,
    behavior: "smooth"
  });

  cards.forEach((c, i) =>
    c.classList.toggle("active-card", i === similarIndex)
  );

  dots.forEach((d, i) =>
    d.classList.toggle("active", i === similarIndex)
  );

  // 🔑 VISIBILIDAD DE FLECHAS
  const prev = safe("similar-prev");
  const next = safe("similar-next");
  if (prev) prev.classList.toggle("hidden", similarIndex === 0);
  if (next) next.classList.toggle("hidden", similarIndex === cards.length - 1);
}



/* =========================
   FAB — BOTÓN FLOTANTE DE CONTACTO
========================= */
function initContactFAB() {
  const fab = document.getElementById("fab");
  const fabBtn = document.getElementById("fab-main");
  let scrim = document.getElementById("fab-scrim");

  if (!fab || !fabBtn) return;

  // Si el elemento scrim no existe en el DOM, crearlo automáticamente
  if (!scrim) {
    scrim = document.createElement("div");
    scrim.id = "fab-scrim";
    scrim.className = "fab-scrim";
    scrim.setAttribute("aria-hidden", "true");
    document.body.appendChild(scrim);
  }

  const setFABOpen = (isOpen) => {
    fab.classList.toggle("open", isOpen);
    if (scrim) scrim.classList.toggle("open", isOpen);
    fabBtn.setAttribute("aria-expanded", isOpen ? "true" : "false");
  };

  // Click en botón principal (toggle)
  fabBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    const isCurrentlyOpen = fab.classList.contains("open");
    setFABOpen(!isCurrentlyOpen);
  });

  // Click en el scrim backdrop → cerrar
  if (scrim) {
    scrim.addEventListener("click", () => {
      setFABOpen(false);
    });
  }

  // Evita cerrar al interactuar dentro del menú FAB
  fab.addEventListener("click", (e) => {
    e.stopPropagation();
  });

  // Click fuera → cerrar
  document.addEventListener("click", () => {
    if (fab.classList.contains("open")) {
      setFABOpen(false);
    }
  });

  // Tecla Escape → cerrar
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && fab.classList.contains("open")) {
      setFABOpen(false);
    }
  });
}

/* =========================
   CARGAR CONFIGURACIÓN DEL SITIO
======================== */
async function cargarSiteSettings() {
  await window.loadSiteSettings();
  const s = window.siteSettings;
  if (!s) return;

  // Nuestra historia
  const aboutTitle = document.querySelector(".about-title");
  const aboutSubtitle = document.querySelector(".about-subtitle");
  const aboutLead = document.querySelector(".about-lead");
  const aboutBody = document.querySelector(".about-body");
  const aboutImg = document.querySelector(".about-img img");

  if (aboutTitle && s.historia_titulo) aboutTitle.textContent = s.historia_titulo;
  if (aboutSubtitle && s.historia_subtitulo) aboutSubtitle.textContent = s.historia_subtitulo;
  if (aboutLead && s.historia_lead) aboutLead.textContent = s.historia_lead;
  if (aboutBody && s.historia_body) aboutBody.textContent = s.historia_body;
  if (aboutImg && s.historia_imagen_url) aboutImg.src = s.historia_imagen_url;

  // Enlaces de contacto (redes sociales y WhatsApp)
  const num1 = s.whatsapp_numero || "50496670613";
  const num2 = s.whatsapp_numero2 || "50498675101";
  const fbUrl = s.facebook_url || null;
  const igUrl = s.instagram_url || null;

  const opt1 = safe("wa-opt-1");
  const opt2 = safe("wa-opt-2");
  const numEl1 = safe("wa-num-1");
  const numEl2 = safe("wa-num-2");

  const clean1 = num1.replace(/\D/g, "");
  const clean2 = num2.replace(/\D/g, "");

  if (opt1) opt1.href = `https://wa.me/${clean1}?text=${encodeURIComponent("Hola Café Cortero, deseo hacer un pedido.")}`;
  if (opt2) opt2.href = `https://wa.me/${clean2}?text=${encodeURIComponent("Hola Café Cortero, deseo hacer una consulta.")}`;

  const formatDigits = (digits) => {
    if (digits.length === 11) {
      return `+${digits.slice(0, 3)} ${digits.slice(3, 7)}-${digits.slice(7)}`;
    }
    return `+${digits}`;
  };

  if (numEl1) numEl1.textContent = formatDigits(clean1);
  if (numEl2) numEl2.textContent = formatDigits(clean2);

  if (fbUrl) {
    document.querySelectorAll("#contact-facebook").forEach(el => el.href = fbUrl);
  }
  if (igUrl) {
    document.querySelectorAll("#contact-instagram").forEach(el => el.href = igUrl);
  }
}

/* =========================
   BOTTOM SHEET DE WHATSAPP
========================= */
function initWhatsAppBottomSheet() {
  const openBtn = safe("contact-whatsapp-btn");
  const sheet = safe("wa-sheet");
  const backdrop = safe("wa-sheet-backdrop");
  const closeBtn = safe("wa-sheet-close");

  if (!openBtn || !sheet || !backdrop) return;

  const openSheet = () => {
    sheet.classList.add("open");
    backdrop.classList.add("open");
    sheet.setAttribute("aria-hidden", "false");
    backdrop.setAttribute("aria-hidden", "false");
    document.body.classList.add("no-scroll");
  };

  const closeSheet = () => {
    sheet.classList.remove("open");
    backdrop.classList.remove("open");
    sheet.setAttribute("aria-hidden", "true");
    backdrop.setAttribute("aria-hidden", "true");
    document.body.classList.remove("no-scroll");
  };

  openBtn.addEventListener("click", (e) => {
    e.preventDefault();
    openSheet();
  });

  closeBtn?.addEventListener("click", closeSheet);
  backdrop.addEventListener("click", closeSheet);

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && sheet.classList.contains("open")) {
      closeSheet();
    }
  });

  // Cerrar al pulsar un enlace
  sheet.querySelectorAll(".wa-sheet-item").forEach(item => {
    item.addEventListener("click", () => {
      setTimeout(closeSheet, 300);
    });
  });
}

/* =========================
   STICKY BAR MÓVIL (DESDE PRODUCTO HASTA NUESTRA HISTORIA)
======================== */
function initMobileStickyBar() {
  const updateStickyState = () => {
    const productSec = safe("productos") || document.querySelector(".product-main");
    const aboutSec = safe("nosotros") || document.querySelector(".about");
    const heroCarousel = document.getElementById("heroCarousel");

    if (window.innerWidth > 768) {
      document.body.classList.remove("sticky-bar-visible");
      if (!productSec || productSec.classList.contains("hidden") || !currentProduct) {
        document.body.classList.remove("pc-sticky-bar-visible");
        safe("pc-sticky-buy-bar")?.setAttribute("aria-hidden", "true");
        return;
      }
      const passedCarousel = heroCarousel
        ? heroCarousel.getBoundingClientRect().bottom <= 74
        : window.scrollY > 300;
      document.body.classList.toggle("pc-sticky-bar-visible", passedCarousel);
      safe("pc-sticky-buy-bar")?.setAttribute("aria-hidden", passedCarousel ? "false" : "true");
      return;
    }

    document.body.classList.remove("pc-sticky-bar-visible");
    safe("pc-sticky-buy-bar")?.setAttribute("aria-hidden", "true");

    if (!productSec || productSec.classList.contains("hidden")) {
      document.body.classList.remove("sticky-bar-visible");
      return;
    }

    const prodRect = productSec.getBoundingClientRect();
    // La barra aparece desde que el usuario llega a esta sección de producto (Café Convencional)
    const reachedProduct = prodRect.top <= 220;

    // Se oculta al llegar a donde empieza "Nuestra historia"
    let reachedAbout = false;
    if (aboutSec) {
      const aboutRect = aboutSec.getBoundingClientRect();
      reachedAbout = aboutRect.top <= (window.innerHeight - 50);
    }

    const shouldShow = reachedProduct && !reachedAbout;

    if (shouldShow) {
      document.body.classList.add("sticky-bar-visible");
    } else {
      document.body.classList.remove("sticky-bar-visible");
    }
  };

  safe("pc-sticky-qty-minus")?.addEventListener("click", () => safe("qty-minus")?.click());
  safe("pc-sticky-qty-plus")?.addEventListener("click", () => safe("qty-plus")?.click());
  safe("pc-sticky-add")?.addEventListener("click", () => safe("product-add")?.click());

  window.addEventListener("scroll", updateStickyState, { passive: true });
  window.addEventListener("resize", updateStickyState, { passive: true });
  window.addEventListener("catalogTabChanged", updateStickyState);
  updateStickyState();
}

/* =========================
   DOM READY (ÚNICO Y CORRECTO)
======================== */
document.addEventListener("DOMContentLoaded", () => {

  if (typeof window.syncHeaderCounter === "function") {
    window.syncHeaderCounter();
  } else if (typeof syncHeaderCounter === "function") {
    syncHeaderCounter();
  } else {
    window.dispatchEvent(new Event("cartUpdated"));
  }
  cargarSiteSettings();
  initContactFAB();
  initMobileStickyBar();
  initWhatsAppBottomSheet();

  const qtyNumber = safe("qty-number");

  /* ===== BOTÓN MENOS ===== */
  safe("qty-minus")?.addEventListener("click", () => {
    const n = parseInt(qtyNumber.textContent, 10);
    if (n > 1) qtyNumber.textContent = n - 1;

    updateQtyControls(
      safe("product-add").dataset.id,
      Number(safe("product-add").dataset.stock)
    );
    syncProductPrice();
  });

  /* ===== BOTÓN MÁS ===== */
  safe("qty-plus")?.addEventListener("click", () => {
    qtyNumber.textContent = parseInt(qtyNumber.textContent, 10) + 1;

    updateQtyControls(
      safe("product-add").dataset.id,
      Number(safe("product-add").dataset.stock)
    );
    syncProductPrice();
  });

  /* ===== ADD TO CART (VALIDADO) ===== */
  safe("product-add")?.addEventListener("click", () => {
    const qty = parseInt(qtyNumber.textContent, 10) || 1;

    const productId = safe("product-add").dataset.id;
    const stockBD = Number(safe("product-add").dataset.stock ?? 0);
    const qtyInCart = getQtyInCart(productId);
    const available = stockBD - qtyInCart;

    if (available <= 0 || qty > available) {
      showSnack(
        available <= 0
          ? "Este café no tiene disponibilidad actualmente."
          : `Solo quedan ${available} bolsas disponibles.`
      );
      return;
    }

    const activeDiscount = getActiveDiscount(currentProduct);
    const finalPrice = activeDiscount > 0
      ? currentProduct.price * (1 - (activeDiscount / 100))
      : currentProduct.price;

    addToCart({
      product_id: productId,
      name: currentProduct.name,
      price: finalPrice,
      price_original: currentProduct.price,
      discount_percent: activeDiscount,
      img: currentProduct.image_url,
      qty,
      category: currentProduct.category || '',
      presentation: currentProduct.presentation || '',
      grind: currentProduct.grind_type || ''
    });

    qtyNumber.textContent = "1";
    updateQtyControls(productId, stockBD);
    syncProductPrice();

    const statusEl = safe("product-status");
    if (statusEl) {
      const newQtyInCart = getQtyInCart(productId);
      const status = getStockStatus(stockBD, newQtyInCart);
      statusEl.classList.remove("available", "low", "out");
      statusEl.textContent = status.label;
      statusEl.classList.add(status.className);
    }
  });

  /* ===== CARGA INICIAL ===== */
  (async () => {
    await checkUserLastOrder();
    loadSimilarProducts();
  })();

  /* ===== SCROLL SUAVE A PRODUCTOS (SI HAY HASH) ===== */
  if (window.location.hash === "#productos") {
    setTimeout(() => {
      document.getElementById("productos")?.scrollIntoView({
        behavior: "smooth",
        block: "start"
      });
    }, 800);
  }

  /* ===== RESEÑAS ===== */
  cargarResenas();
});

let reviewIndex = 0;
let reviewChannel = null;

function updateReviewsUI() {
  const list = document.getElementById("lista-resenas");
  if (!list) return;
  const cards = list.querySelectorAll(".review-card");
  const dots = document.querySelectorAll("#reviews-dots .dot");
  if (!cards.length) return;
  const rect = cards[0].getBoundingClientRect();
  if (rect.width === 0) return;
  const gap = parseInt(getComputedStyle(list).gap || "24", 10);
  const CARD_WIDTH = rect.width + gap;
  list.scrollTo({ left: CARD_WIDTH * reviewIndex, behavior: "smooth" });
  cards.forEach((c, i) => c.classList.toggle("active", i === reviewIndex));
  dots.forEach((d, i) => d.classList.toggle("active", i === reviewIndex));
  const prev = document.getElementById("reviews-prev");
  const next = document.getElementById("reviews-next");
  if (prev) prev.style.display = reviewIndex === 0 ? "none" : "flex";
  if (next) next.style.display = reviewIndex === cards.length - 1 ? "none" : "flex";
}

function initReviewCarousel() {
  const prev = document.getElementById("reviews-prev");
  const next = document.getElementById("reviews-next");
  if (prev) prev.onclick = () => { if (reviewIndex > 0) { reviewIndex--; updateReviewsUI(); } };
  if (next) next.onclick = () => {
    const cards = document.querySelectorAll("#lista-resenas .review-card");
    if (reviewIndex < cards.length - 1) { reviewIndex++; updateReviewsUI(); }
  };
  requestAnimationFrame(() => { requestAnimationFrame(updateReviewsUI); });
}

function getRelativeTimeSpan(dateStr) {
  if (!dateStr) return "Hace 2 semanas";
  const date = new Date(dateStr);
  const now = new Date();
  const diffSecs = Math.floor((now - date) / 1000);
  if (isNaN(diffSecs) || diffSecs < 0) return "Hace 2 semanas";
  if (diffSecs < 60) return "Hace un momento";
  const diffMins = Math.floor(diffSecs / 60);
  if (diffMins < 60) return `Hace ${diffMins} min`;
  const diffHours = Math.floor(diffMins / 60);
  if (diffHours < 24) return `Hace ${diffHours} h`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 7) return `Hace ${diffDays} día${diffDays > 1 ? 's' : ''}`;
  const diffWeeks = Math.floor(diffDays / 7);
  if (diffWeeks < 4) return `Hace ${diffWeeks} semana${diffWeeks > 1 ? 's' : ''}`;
  const diffMonths = Math.floor(diffDays / 30);
  if (diffMonths < 12) return `Hace ${diffMonths} mes${diffMonths > 1 ? 'es' : ''}`;
  const diffYears = Math.floor(diffDays / 365);
  return `Hace ${diffYears} año${diffYears > 1 ? 's' : ''}`;
}

async function cargarResenas() {
  const container = document.getElementById("reviews-container");
  if (!container) return;

  try {
    const { data: reviews, error } = await window.supabaseClient
      .from("reviews")
      .select("id, rating, comment, order_id, user_id, created_at")
      .or("hidden.is.null,hidden.eq.false")
      .order("created_at", { ascending: false })
      .limit(9);

    if (error || !reviews?.length) {
      container.innerHTML = `
        <div class="reviews-empty">
          <span class="material-symbols-outlined" style="font-size:40px;color:#E0E0E0;">rate_review</span>
          <p>Aún no hay reseñas. ¡Sé el primero en compartir tu opinión!</p>
        </div>`;
      return;
    }

    const userIds = [...new Set(reviews.map(r => r.user_id))];

    const { data: users } = await window.supabaseClient
      .rpc("get_review_authors", { user_ids: userIds });

    const userMap = Object.fromEntries((users || []).map(u => [u.id, u.name]));
    const userPhotoMap = Object.fromEntries((users || []).map(u => [u.id, u.photo_url]));

    // Build cards with DOM API to avoid HTML/template escaping issues
    const cardsFragment = document.createDocumentFragment();
    reviews.forEach((r, idx) => {
      const card = document.createElement("div");
      card.className = `review-card${idx === 0 ? ' active' : ''}`;
      card.dataset.index = idx;

      const info = document.createElement("div");
      info.className = "review-card-info";

      const comment = document.createElement("p");
      comment.className = "review-card-comment";
      const clean = (r.comment || 'Sin comentario').replace(/^[\u201C\u201D""]+|[\u201C\u201D""]+$/g, '');      comment.textContent = `“${clean}”`;
      info.appendChild(comment);

      const stars = document.createElement("div");
      stars.className = "review-card-stars";
      for (let i = 0; i < 5; i++) {
        const s = document.createElement("span");
        s.className = `star${i < r.rating ? ' active' : ''}`;
        s.textContent = "★";
        stars.appendChild(s);
      }
      info.appendChild(stars);

      const row = document.createElement("div");
      row.className = "review-card-author-row";

      const photo = userPhotoMap[r.user_id];
      const nameText = userMap[r.user_id] || "Cliente";

      if (photo) {
        const img = document.createElement("img");
        img.src = photo;
        img.alt = nameText;
        img.className = "review-card-avatar";
        row.appendChild(img);
      } else {
        const fallback = document.createElement("div");
        fallback.className = "review-card-avatar-fallback";
        fallback.textContent = nameText.charAt(0).toUpperCase();
        row.appendChild(fallback);
      }

      const meta = document.createElement("div");
      meta.className = "review-card-author-meta";

      const authorName = document.createElement("span");
      authorName.className = "review-card-author-name";
      authorName.textContent = nameText;
      meta.appendChild(authorName);

      const timeSpan = document.createElement("span");
      timeSpan.className = "review-card-time";
      timeSpan.textContent = getRelativeTimeSpan(r.created_at);
      meta.appendChild(timeSpan);

      row.appendChild(meta);
      info.appendChild(row);

      card.appendChild(info);
      cardsFragment.appendChild(card);
    });

    // Convert fragment to HTML string for innerHTML
    const tempDiv = document.createElement("div");
    tempDiv.appendChild(cardsFragment);
    const cardsHtml = tempDiv.innerHTML;

    const dotsHtml = reviews.map((_, i) =>
      `<span class="dot${i === 0 ? ' active' : ''}"></span>`
    ).join("");

    container.innerHTML = `
      <div class="carousel-container with-arrows">
        <button id="reviews-prev" class="carousel-prev-circle inside" aria-label="Anterior" style="display:none">
          <i class="fa-solid fa-chevron-left"></i>
        </button>

        <div class="reviews-list" id="lista-resenas">
          ${cardsHtml}
        </div>

        <button id="reviews-next" class="carousel-next-circle inside" aria-label="Siguiente">
          <i class="fa-solid fa-chevron-right"></i>
        </button>
      </div>

      <div class="carousel-nav desktop-only">
        <div class="carousel-dots" id="reviews-dots">
          ${dotsHtml}
        </div>
      </div>
    `;

    reviewIndex = 0;

    // Click en card para activarla
    document.querySelectorAll("#lista-resenas .review-card").forEach(card => {
      card.addEventListener("click", () => {
        const idx = Number(card.dataset.index);
        if (!isNaN(idx)) { reviewIndex = idx; updateReviewsUI(); }
      });
    });

    initReviewCarousel();

    // Realtime: re-cargar cuando cambie visibilidad de reseñas
    if (!reviewChannel) {
      reviewChannel = window.supabaseClient
        .channel("reviews-changes")
        .on("postgres_changes",
          { event: "UPDATE", schema: "public", table: "reviews", filter: "hidden=eq.true" },
          () => { cargarResenas(); }
        )
        .on("postgres_changes",
          { event: "UPDATE", schema: "public", table: "reviews", filter: "hidden=eq.false" },
          () => { cargarResenas(); }
        )
        .subscribe();
    }
  } catch (e) {
    console.error("⚠️ Error al cargar reseñas:", e);
    const section = document.getElementById("resenas");
    if (section) section.style.display = "none";
  }
}

