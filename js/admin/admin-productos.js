console.log("🧩 admin-productos.js — LISTA + DETALLE");

/* ============================================================
   ESPERAR SUPABASE
============================================================ */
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

const emptyState = document.getElementById("admin-empty-state");
const EMPTY_BASE = window.location.origin + "/imagenes/empty/";

const productsList = document.getElementById("products-list");
const detailPanel = document.getElementById("product-detail-panel");
const detailEmpty = document.getElementById("detailEmpty");
const productDetailScrim = document.getElementById("product-detail-scrim");
const editorSheet = document.getElementById("product-editor-sheet");
const editorFrame = editorSheet.querySelector("iframe");
let editorOverflow;

function openProductEditor(product) {
  const params = new URLSearchParams({ sheet: "1" });
  if (product) params.set("id", product.id);
  if (product ? isServiceProduct(product) : activeFilter === "services") params.set("service", "1");
  editorSheet.querySelector("h2").textContent = product
    ? "Editar producto"
    : params.has("service") ? "Nuevo servicio" : "Nuevo producto";
  editorFrame.src = '/pages/admin/admin-agregar-producto.html?' + params;
  editorOverflow = document.body.style.overflow;
  document.body.style.overflow = "hidden";
  editorSheet.showModal();
}

function closeProductEditor() {
  editorSheet.close();
  editorFrame.removeAttribute("src");
  document.body.style.overflow = editorOverflow;
}

function requestEditorClose() {
  const editor = editorFrame.contentWindow;
  if (editor?.__isProductFormSaving?.()) return;
  if (editor?.__isProductFormDirty?.()) {
    editor.__showUnsavedDialog(closeProductEditor);
    return;
  }
  closeProductEditor();
}

editorSheet.querySelector(".product-sheet-close").addEventListener("click", requestEditorClose);
editorSheet.addEventListener("cancel", event => {
  event.preventDefault();
  requestEditorClose();
});
editorFrame.addEventListener("load", () => {
  if (!editorSheet.open || editorFrame.contentDocument?.location.href === "about:blank") return;
  editorFrame.contentDocument?.addEventListener("keydown", event => {
    if (event.key !== "Escape" || event.defaultPrevented) return;
    event.preventDefault();
    requestEditorClose();
  });
});

window.onProductEditorSaved = async id => {
  closeProductEditor();
  await cargarProductos(id);
  safeSnackbar("Cambios guardados", "success");
};

const detailColumn = document.querySelector(".detail-panel-column");

/* SNACKBAR ELIMINAR */
const snackbarDelete = document.getElementById("snackbar-delete");
const btnCancelDelete = document.getElementById("btnCancelDelete");
const btnConfirmDelete = document.getElementById("btnConfirmDelete");

/* ============================================================
   ESTADO
============================================================ */
let products = [];
let filteredProducts = [];
let selectedProductId = null;
let productToDelete = null;
let searchActive = "";
let activeFilter = "all";
let displayCount = 0;
const ITEMS_PER_PAGE = 8;

/* ============================================================
   HELPERS
============================================================ */
function isServiceProduct(product) {
  return (product?.category || "").toLowerCase() === "servicios" || Number(product?.stock ?? 0) >= 900000;
}

function isProductActive(product) {
  return product?.status ? product.status !== "inactivo" : product?.active !== false;
}

function formatPrice(value, currency = "HNL") {
  if (value == null) return "—";
  if (!currency || currency === "HNL") {
    return `L ${Number(value || 0).toLocaleString("es-HN", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    })}`;
  }
  return new Intl.NumberFormat("es-HN", {
    style: "currency",
    currency
  }).format(value);
}

function getImageUrl(product) {
  if (!product?.image_url) return "/imagenes/no-image.png";
  if (product.image_url.startsWith("http") || product.image_url.startsWith("/")) return product.image_url;
  return `https://eaipcuvvddyrqkbmjmvw.supabase.co/storage/v1/object/public/product-images/${product.image_url}`;
}

/* ============================================================
   ESTADO VACÍO
============================================================ */
function mostrarEstadoVacio() {
  closeDetailSheet();
  selectedProductId = null;
  window.__currentDetailProduct = null;
  productsList.innerHTML = "";
  detailPanel.innerHTML = `
    <div class="detail-empty">
      <span class="material-symbols-outlined detail-empty-icon">coffee</span>
      <p class="detail-empty-text">Selecciona un producto para ver el detalle</p>
    </div>`;

  if (!emptyState) return;
  emptyState.classList.remove("hidden");

  const title = emptyState.querySelector(".empty-title");
  const text = emptyState.querySelector(".empty-text");
  const img = emptyState.querySelector(".empty-illustration");

  const isSearch = searchActive && filteredProducts.length === 0;
  const serviceView = activeFilter === "services";

  if (isSearch) {
    title.textContent = "Sin resultados";
    text.textContent = "No encontramos coincidencias para «" + searchActive + "».";
    if (img) {
      img.src = EMPTY_BASE + "pending.svg";
      img.classList.remove("hidden");
    }
  } else {
    title.textContent = serviceView ? "No hay servicios registrados" : "No hay cafés para mostrar";
    text.textContent = serviceView
      ? "Usa el botón + para agregar un servicio."
      : "Los cafés aparecerán aquí cuando coincidan con el filtro.";
    if (img) {
      img.src = EMPTY_BASE + "processing.svg";
      img.classList.remove("hidden");
    }
  }
}

function ocultarEstadoVacio() {
  emptyState?.classList.add("hidden");
}

/* =========================================================
   SNACKBAR — CONFIRMACIÓN DE ELIMINACIÓN
========================================================= */
function showDeleteConfirm(product) {
  if (!product) return;
  productToDelete = product;
  snackbarDelete.classList.add("show");
  snackbarDelete.setAttribute("aria-hidden", "false");
  btnCancelDelete.focus();
}

function closeDeleteConfirm() {
  snackbarDelete.classList.remove("show");
  snackbarDelete.setAttribute("aria-hidden", "true");
  productToDelete = null;
}

btnConfirmDelete.addEventListener("click", async () => {
  if (!productToDelete) return;
  const product = productToDelete;
  closeDeleteConfirm();
  await eliminarProducto(product);
});

btnCancelDelete.addEventListener("click", closeDeleteConfirm);

document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && snackbarDelete.classList.contains("show")) {
    closeDeleteConfirm();
  }
});

/* ============================================================
   RENDERIZAR LISTA DE PRODUCTOS
============================================================ */
function getServiceIconUrl(product) {
  if (product?.image_url) return getImageUrl(product);
  const name = String(product?.name || "").toLowerCase();
  if (product?.id === "00000000-0000-4000-8000-000000000001" || name.includes("trillado")) {
    return "/imagenes/clasificacion.png";
  }
  if (product?.id === "00000000-0000-4000-8000-000000000002" || name.includes("tostado")) {
    return "/imagenes/machine.png";
  }
  if (product?.id === "00000000-0000-4000-8000-000000000003" || name.includes("molido")) {
    return "/imagenes/smart-factory.png";
  }
  return "/imagenes/smart-factory.png";
}

function renderList(list) {
  productsList.innerHTML = "";

  if (!list.length) {
    mostrarEstadoVacio();
    return;
  }

  ocultarEstadoVacio();

  list.forEach(product => {
    const row = document.createElement("div");
    row.className = "product-row";
    row.dataset.id = product.id;

    const stock = Number(product.stock ?? 0);
    const isService = isServiceProduct(product);
    const isActive = isProductActive(product);

    let badgeClass = "badge-inactive";
    let badgeText = "INACTIVO";
    if (isActive) {
      if (!isService && stock <= 0) {
        badgeClass = "badge-out-stock";
        badgeText = "AGOTADO";
      } else if (!isService && stock <= 15) {
        badgeClass = "badge-low-stock";
        badgeText = "STOCK BAJO";
      } else {
        badgeClass = "badge-active";
        badgeText = "ACTIVO";
      }
    }

    const metaText = [product.category, product.grind_type].filter(Boolean).join(" · ") || "Catálogo";
    const subText = isService ? "Servicio" : `${stock} en almacén`;
    const hasRealPhoto = isService || Boolean(product.image_url);
    const imgUrl = isService ? getServiceIconUrl(product) : (hasRealPhoto ? getImageUrl(product) : "");
    const thumbHtml = hasRealPhoto
      ? `<img class="product-row-thumb" src="${imgUrl}" alt="${product.name || ""}" loading="lazy">`
      : `<span class="material-symbols-outlined">shopping_bag</span>`;

    row.innerHTML = `
      <div class="product-row-icon-box" aria-hidden="true">
        ${thumbHtml}
      </div>
      <div class="product-row-info">
        <p class="product-row-name">${product.name || "—"}</p>
        <p class="product-row-meta">${metaText}</p>
        <p class="product-row-stock">${subText}</p>
      </div>
      <div class="product-row-right">
        <p class="product-row-price">${formatPrice(product.price, product.currency)}</p>
        <span class="product-row-badge ${badgeClass}">${badgeText}</span>
      </div>
    `;

    const thumbImg = row.querySelector(".product-row-thumb");
    if (thumbImg) {
      thumbImg.addEventListener("error", () => {
        const box = thumbImg.parentElement;
        if (box) box.innerHTML = `<span class="material-symbols-outlined">shopping_bag</span>`;
      });
    }

    row.addEventListener("click", () => selectProduct(product.id, { fromUserClick: true }));
    productsList.appendChild(row);
  });

  if (selectedProductId) {
    const match = list.find(p => p.id === selectedProductId);
    if (match) {
      const prevRow = productsList.querySelector(".product-row.selected");
      if (prevRow) prevRow.classList.remove("selected");
      const row = productsList.querySelector(`[data-id="${selectedProductId}"]`);
      if (row) row.classList.add("selected");
    } else if (list.length > 0 && window.innerWidth > 1024) {
      selectProduct(list[0].id);
    }
  } else if (list.length > 0 && window.innerWidth > 1024) {
    selectProduct(list[0].id);
  }
}

function closeDetailSheet() {
  document.body.classList.remove("detail-view-active");
  document.body.style.overflow = "";
  if (productDetailScrim) {
    productDetailScrim.classList.remove("sheet-open");
    setTimeout(() => {
      if (!document.body.classList.contains("detail-view-active")) {
        productDetailScrim.classList.add("hidden");
      }
    }, 260);
  }
}

/* ============================================================
   RENDERIZAR PANEL DE DETALLE
============================================================ */
function renderDetail(product) {
  if (!product) {
    detailPanel.innerHTML = `
      <div class="detail-empty">
        <span class="material-symbols-outlined detail-empty-icon">coffee</span>
        <p class="detail-empty-text">Selecciona un producto para ver el detalle</p>
      </div>`;
    return;
  }

  const isServiceItem = isServiceProduct(product);
  const imgUrl = isServiceItem ? getServiceIconUrl(product) : getImageUrl(product);
  const stock = product.stock ?? 0;

  const tags = [];
  if (product.category) tags.push(product.category);
  if (product.grind_type) tags.push(product.grind_type);
  if (product.presentation) {
    tags.push(product.presentation === "1lb" ? "1 lb" : product.presentation);
  }

  const featuredActive = !isServiceItem && product.featured === true;

  // Ficha técnica & trazabilidad idéntica a la vista de inicio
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

  const renderSpecItem = s => {
    if (!s.value || !String(s.value).trim()) return "";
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
        ${isPng ? `<img src="${s.icon}" class="spec-icon-png" alt="${s.label}">` : `<span class="material-symbols-outlined spec-icon-mat">${s.icon}</span>`}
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

  detailPanel.innerHTML = `
    <div class="sheet-drag-handle" aria-hidden="true"></div>
    <header class="product-sheet-header">
      <div class="product-sheet-title-wrap">
        <h3 class="detail-name">${product.name || "—"}</h3>
        <span class="product-sheet-sub">${tags.join(" · ") || "Catálogo"}</span>
      </div>
      <div class="product-sheet-header-actions">
        <!-- BOTÓN 3 PUNTOS M3 (MÁS OPCIONES: EDITAR / ELIMINAR) -->
        <div class="m3-menu-wrap" id="productMenuWrap">
          <button type="button" class="btn-icon-m3" id="btnProductMoreActions" aria-label="Más opciones" aria-haspopup="true">
            <span class="material-symbols-outlined">more_vert</span>
          </button>
          <div class="m3-menu-backdrop hidden" id="productMoreBackdrop" aria-hidden="true"></div>
          <div class="m3-menu-dropdown hidden" id="productMoreMenu" role="menu">
            <div class="m3-menu-sheet-handle" aria-hidden="true"></div>
            <button type="button" class="m3-menu-item" id="menuActionEdit" role="menuitem">
              <span class="material-symbols-outlined">edit</span>
              <span>Editar</span>
            </button>
            <button type="button" class="m3-menu-item text-danger" id="menuActionDelete" role="menuitem">
              <span class="material-symbols-outlined">delete</span>
              <span>Eliminar</span>
            </button>
          </div>
        </div>
        <button type="button" id="btnCloseProductSheet" class="product-sheet-close" aria-label="Cerrar detalle">
          <span class="material-symbols-outlined">close</span>
        </button>
      </div>
    </header>
    <div class="detail-content">
      <div class="detail-main">
        <div class="detail-image-wrap">
          <img src="${imgUrl}" alt="${product.name}" loading="eager" fetchpriority="high" decoding="async"
            onerror="this.onerror=null;this.src='/imagenes/no-image.png'">
        </div>
        <div class="detail-info">
          <p class="detail-desc">${product.description || "Sin descripción"}</p>
          <div class="detail-tags">
            ${tags.map(t => `<span class="detail-tag">${t}</span>`).join("")}
          </div>
        </div>
      </div>
      <div class="detail-stats">
        <div class="stat-card">
          <p class="stat-label">PRECIO</p>
          <p class="stat-value price">${formatPrice(product.price, product.currency)}</p>
        </div>
        <div class="stat-card">
          <p class="stat-label">${isServiceItem ? "TIPO" : "EN ALMACÉN"}</p>
          <p class="stat-value">${isServiceItem ? "Servicio" : stock}</p>
        </div>
      </div>
      ${isServiceItem ? "" : `
      <div class="detail-carousel-row">
        <div class="detail-carousel-left">
          <p class="detail-carousel-label">Mostrar en carrusel</p>
          <p class="detail-carousel-note ${featuredActive ? "visible-note" : ""}">
            ${featuredActive ? "Visible en la tienda" : "No visible en tienda"}
          </p>
        </div>
        <label class="switch">
          <input type="checkbox" id="d-carousel-toggle" ${featuredActive ? "checked" : ""}>
          <span class="slider"></span>
        </label>
      </div>
      <div class="product-specs admin-specs-card">
        <div class="specs-body">
          <div class="specs-col">
            ${leftSpecs.filter(s => s.value).map(renderSpecItem).join("")}
          </div>
          <div class="specs-col">
            ${rightSpecs.filter(s => s.value).map(renderSpecItem).join("")}
          </div>
          ${bottomSpecs.filter(s => s.value).map(s => `
            <div class="spec-row-full">
              ${renderSpecItem(s)}
            </div>
          `).join("")}
          ${prepHtml}
          <div class="spec-contact">
            <div class="contact-info-wrap">
              <span class="material-symbols-outlined spec-icon-mat">call</span>
              <div class="spec-info">
                <span class="spec-label">Contacto:</span>
                <span class="spec-value">+504 9667-0613 / +504 9867-5101</span>
              </div>
            </div>
            <img src="/imagenes/arabica.svg" class="arabica-seal" alt="100% Arábica" onerror="this.style.display='none'">
          </div>
        </div>
      </div>`}
    </div>
    <footer class="detail-sheet-footer">
      <button type="button" class="detail-action-btn delete-btn" id="btnDeleteProductDetail">
        <span class="material-symbols-outlined">delete</span>
        <span>Eliminar</span>
      </button>
      <button type="button" class="detail-action-btn edit-btn" id="btnEditProductDetail">
        <span class="material-symbols-outlined">edit</span>
        <span>Editar</span>
      </button>
    </footer>
  `;

  document.getElementById("btnCloseProductSheet")?.addEventListener("click", closeDetailSheet);
  const dragHandle = detailPanel.querySelector(".sheet-drag-handle");
  if (dragHandle) {
    let startY = 0;
    let tracking = false;
    dragHandle.addEventListener("click", closeDetailSheet);
    dragHandle.addEventListener("touchstart", (e) => {
      if (e.touches.length !== 1) return;
      startY = e.touches[0].clientY;
      tracking = true;
    }, { passive: true });
    dragHandle.addEventListener("touchmove", (e) => {
      if (!tracking || e.touches.length !== 1) return;
      if (e.touches[0].clientY - startY > 64) {
        tracking = false;
        closeDetailSheet();
      }
    }, { passive: true });
  }
  document.getElementById("btnEditProductDetail")?.addEventListener("click", () => {
    openProductEditor(product);
  });
  document.getElementById("btnDeleteProductDetail")?.addEventListener("click", () => {
    showDeleteConfirm(product);
  });

  // Menú 3 puntos Material 3 (Editar / Eliminar)
  const btnMore = document.getElementById("btnProductMoreActions");
  const moreMenu = document.getElementById("productMoreMenu");
  const moreBackdrop = document.getElementById("productMoreBackdrop");
  const closeMoreMenu = () => {
    moreMenu?.classList.add("hidden");
    moreBackdrop?.classList.add("hidden");
  };
  btnMore?.addEventListener("click", (e) => {
    e.stopPropagation();
    const isHidden = moreMenu?.classList.contains("hidden");
    if (isHidden) {
      moreMenu?.classList.remove("hidden");
      moreBackdrop?.classList.remove("hidden");
    } else {
      closeMoreMenu();
    }
  });
  moreBackdrop?.addEventListener("click", (e) => {
    e.stopPropagation();
    closeMoreMenu();
  });
  document.getElementById("menuActionEdit")?.addEventListener("click", () => {
    closeMoreMenu();
    openProductEditor(product);
  });
  document.getElementById("menuActionDelete")?.addEventListener("click", () => {
    closeMoreMenu();
    showDeleteConfirm(product);
  });
  if (!window.__productMenuGlobalBound) {
    window.__productMenuGlobalBound = true;
    document.addEventListener("click", (e) => {
      if (!e.target.closest("#productMenuWrap")) {
        document.getElementById("productMoreMenu")?.classList.add("hidden");
        document.getElementById("productMoreBackdrop")?.classList.add("hidden");
      }
    });
  }

  /* =====================
     CARRUSEL TOGGLE
  ===================== */
  const toggle = document.getElementById("d-carousel-toggle");
  if (toggle) {
    toggle.onchange = async () => {
    const nuevoEstado = toggle.checked;
    const note = detailPanel.querySelector(".detail-carousel-note");
    note.textContent = nuevoEstado ? "Visible en la tienda" : "No visible en tienda";
    note.className = `detail-carousel-note ${nuevoEstado ? "visible-note" : ""}`;

    const { error } = await window.supabaseClient
      .from("products")
      .update({ featured: nuevoEstado })
      .eq("id", product.id);

    if (error) {
      console.error("❌ Error actualizando featured:", error);
      toggle.checked = !nuevoEstado;
      note.textContent = !nuevoEstado ? "Visible en la tienda" : "No visible en tienda";
      note.className = `detail-carousel-note ${!nuevoEstado ? "visible-note" : ""}`;
      return;
    }

    product.featured = nuevoEstado;
    const p = products.find(p => p.id === product.id);
    if (p) p.featured = nuevoEstado;
    const fp = filteredProducts.find(p => p.id === product.id);
    if (fp) fp.featured = nuevoEstado;
    };
  }

  /* =====================
     EVENTOS DE ACCIÓN EN HEADER / DETALLE
  ===================== */
  window.__currentDetailProduct = product;
}

/* ============================================================
   SELECCIÓN DE PRODUCTO
============================================================ */
function selectProduct(id, { fromUserClick = false } = {}) {
  const product = filteredProducts.find(p => p.id === id);
  if (!product) return;

  selectedProductId = product.id;

  const prevRow = productsList.querySelector(".product-row.selected");
  if (prevRow) prevRow.classList.remove("selected");

  const row = productsList.querySelector(`[data-id="${id}"]`);
  if (row) row.classList.add("selected");

  renderDetail(product);

  if (window.innerWidth <= 1024 && fromUserClick) {
    if (productDetailScrim) {
      productDetailScrim.classList.remove("hidden");
      requestAnimationFrame(() => productDetailScrim.classList.add("sheet-open"));
    }
    document.body.style.overflow = "hidden";
    document.body.classList.add("detail-view-active");
  }
}

/* ============================================================
   FILTRO
============================================================ */
function normalizarBusquedaProducto(value) {
  return String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
}
window.__searchAdminProducts = query => {
  const tokens = normalizarBusquedaProducto(query).split(/\s+/).filter(Boolean);
  return products.filter(product => {
    const text = normalizarBusquedaProducto([product.name, product.category, product.description, product.grind_type].join(" "));
    return tokens.every(token => text.includes(token));
  }).map(product => ({ ...product, searchImageUrl: getImageUrl(product) }));
};
function syncFilterNav(filterVal) {
  document.querySelectorAll("#filterPills .pill").forEach(pill => {
    pill.classList.toggle("active", pill.dataset.filter === filterVal);
  });
  document.querySelectorAll("#products-bottom-nav .m3-nav-item").forEach(item => {
    const on = item.dataset.filter === filterVal;
    item.classList.toggle("active", on);
    item.setAttribute("aria-current", on ? "page" : "false");
  });
}

document.addEventListener("product:search-select", event => {
  const product = products.find(item => item.id === event.detail);
  if (!product) return;
  activeFilter = isServiceProduct(product) ? "services" : "all";
  syncFilterNav(activeFilter);
  aplicarFiltro(normalizarBusquedaProducto(product.name));
  selectProduct(product.id, { fromUserClick: true });
});
// Delegación: funciona aunque el header vuelva a crear el campo de búsqueda.
document.addEventListener("input", event => {
  if (event.target.matches("#header-search-input")) aplicarFiltro(event.target.value);
}, true);
document.addEventListener("search", event => {
  if (event.target.matches("#header-search-input")) aplicarFiltro(event.target.value);
}, true);

function aplicarFiltro(query = searchActive) {
  searchActive = normalizarBusquedaProducto(query);

  let base = !searchActive
    ? [...products]
    : products.filter(p => {
        const nameMatch = normalizarBusquedaProducto(p.name).includes(searchActive);
        const descMatch = normalizarBusquedaProducto(p.description).includes(searchActive);
        const catMatch = normalizarBusquedaProducto(p.category).includes(searchActive);
        const grindMatch = normalizarBusquedaProducto(p.grind_type).includes(searchActive);
        return nameMatch || descMatch || catMatch || grindMatch;
      });

  if (activeFilter === "services") {
    base = base.filter(product => isServiceProduct(product));
  } else if (activeFilter !== "all") {
    base = base.filter(product => !isServiceProduct(product));
  }

  switch (activeFilter) {
    case "active":
      base = base.filter(p => isProductActive(p));
      break;
    case "carousel":
      base = base.filter(p => p.featured === true && (p.stock ?? 0) > 0);
      break;
  }

  filteredProducts = base;

  if (!filteredProducts.length) {
    mostrarEstadoVacio();
    return;
  }

  ocultarEstadoVacio();
  renderList(filteredProducts);
}

/* ============================================================
   ELIMINAR CAFÉ (BD + IMAGEN REAL)
============================================================ */
async function eliminarProducto(product) {
  if (!product?.id) {
    console.warn("⚠️ Producto inválido para eliminar:", product);
    safeSnackbar("⚠️ Producto inválido", "error");
    return;
  }

  try {
    if (product.image_url) {
      let path = product.image_url;
      if (path.startsWith("http")) {
        try {
          const url = new URL(path);
          path = url.pathname.split("/product-images/")[1];
        } catch {
          console.warn("⚠️ No se pudo parsear image_url:", product.image_url);
          path = null;
        }
      }

      if (path) {
        const { error: imgError } = await window.supabaseClient
          .storage
          .from("product-images")
          .remove([path]);

        if (imgError) {
          console.warn("⚠️ Error eliminando imagen:", imgError.message);
        }
      }
    }

    const { error } = await window.supabaseClient
      .from("products")
      .delete()
      .eq("id", product.id);

    if (error) throw error;

    products = products.filter(p => p.id !== product.id);
    filteredProducts = filteredProducts.filter(p => p.id !== product.id);

    if (selectedProductId === product.id) {
      selectedProductId = null;
      closeDetailSheet();
    }

    aplicarFiltro();

    safeSnackbar("☕ Café eliminado correctamente", "success");
  } catch (err) {
    console.error("❌ Error eliminando café:", err);
    safeSnackbar("❌ No se pudo eliminar el café", "error");
  }
}

/* ============================================================
   CARGA
============================================================ */
async function cargarProductos(detailId) {
  const { data } = await window.supabaseClient
    .from("products")
    .select("*")
    .order("created_at", { ascending: false });

  products = data || [];
  const requestedProduct = products.find(product => String(product.id) === String(detailId));
  aplicarFiltro(document.getElementById("header-search-input")?.value || searchActive);
  if (requestedProduct && filteredProducts.includes(requestedProduct)) {
    selectProduct(requestedProduct.id, { fromUserClick: true });
  }
}

/* ============================================================
   INIT
============================================================ */
(function init() {
  esperarSupabase().then(() => {

    if (localStorage.getItem("cortero_logged") !== "1") {
      location.href = "/pages/auth/login.html";
      return;
    }

    /* =====================
       FILTROS PILL + BOTTOM NAV M3
    ===================== */
    const pills = document.querySelectorAll("#filterPills .pill");
    pills.forEach(pill => {
      pill.addEventListener("click", () => {
        activeFilter = pill.dataset.filter;
        syncFilterNav(activeFilter);
        aplicarFiltro();
      });
    });

    document.querySelectorAll("#products-bottom-nav .m3-nav-item[data-filter]").forEach(btn => {
      btn.addEventListener("click", () => {
        activeFilter = btn.dataset.filter || "all";
        syncFilterNav(activeFilter);
        aplicarFiltro();
      });
    });

    document.getElementById("btnNavNewProduct")?.addEventListener("click", () => {
      openProductEditor();
    });

    productDetailScrim?.addEventListener("click", closeDetailSheet);

    /* =====================
       BOTÓN NUEVO PRODUCTO
    ===================== */
    document.getElementById("btnAddProduct").addEventListener("click", () => {
      openProductEditor();
    });

    /* =====================
       SEARCH
    ===================== */
    document.addEventListener("header:search", (e) => {
      aplicarFiltro(e.detail);
    });

    /* =====================
       BOTÓN NUEVO DESDE HEADER (add-btn)
    ===================== */
    document.addEventListener("header:add-click", () => {
      openProductEditor();
    });

    document.addEventListener("product:action-delete", () => {
      if (window.__currentDetailProduct) {
        showDeleteConfirm(window.__currentDetailProduct);
      }
    });

    document.addEventListener("product:action-edit", () => {
      if (window.__currentDetailProduct) {
        openProductEditor(window.__currentDetailProduct);
      }
    });

    ["btn-back-products-title", "btn-back-product-detail"].forEach(id => {
      document.getElementById(id)?.addEventListener("click", () => {
        document.body.classList.remove("detail-view-active");
      });
    });

    cargarProductos(new URLSearchParams(location.search).get("id"));
  });
})();

/* ============================================================
   SNACKBAR
============================================================ */
function showSnackbar(message, type = "success") {
  const el = document.getElementById("snackbar");
  if (!el) return;
  el.textContent = message;
  el.className = "snackbar show";
  if (type) el.classList.add(type);
  setTimeout(() => el.classList.remove("show", "success", "error", "warn"), 3500);
}

function safeSnackbar(msg, type = "info") {
  showSnackbar(msg, type);
}
