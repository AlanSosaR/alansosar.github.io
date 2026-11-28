// js/ui/header.search.js
// Material 3 Focused Search with Suggestions & Live Results

export function renderHeaderSearch({
  showFilter = false,
  showAdd = false,
  placeholder = "Buscar…"
}) {
  return `
    <div class="header-search-wrap">
      <div class="header-search-box">

        <span class="material-symbols-outlined search-icon">search</span>

        <input
          type="text"
          id="header-search-input"
          placeholder="${placeholder}"
          aria-label="${placeholder}"
          autocomplete="off"
        />

        ${showFilter
      ? `
            <select
              id="header-status-filter"
              class="header-status-filter"
              aria-label="Filtrar por estado"
            >
              <option value="pending">Pendientes</option>
              <option value="processing">En preparación</option>
              <option value="shipped">En camino</option>
              <option value="delivered">Entregados</option>
              <option value="cancelled">Cancelados</option>
            </select>
          `
      : ""
    }

        ${showAdd
      ? `
            <button
              id="header-add-btn"
              class="header-add-btn"
              aria-label="Agregar producto"
              title="Agregar producto"
            >
              <span class="material-symbols-outlined">add</span>
            </button>
          `
      : ""
    }

      </div>

      <!-- M3 FOCUSED SEARCH SURFACE (Suggestions & Live Results) -->
      <div class="header-search-surface" id="header-search-surface">
        <div class="search-surface-content" id="search-surface-content"></div>
      </div>
    </div>
  `;
}

/* =====================================================
   M3 SEARCH HELPERS & STORAGE
===================================================== */
function getRecentSearches() {
  try {
    return JSON.parse(localStorage.getItem("m3_recent_searches") || "[]");
  } catch (e) {
    return [];
  }
}

function saveRecentSearch(term) {
  if (!term || !term.trim()) return;
  term = term.trim();
  try {
    let searches = getRecentSearches();
    searches = searches.filter(s => s.toLowerCase() !== term.toLowerCase());
    searches.unshift(term);
    if (searches.length > 8) searches = searches.slice(0, 8);
    localStorage.setItem("m3_recent_searches", JSON.stringify(searches));
  } catch (e) {}
}

function normalize(str) {
  return (str || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();
}

function escapeHtml(str) {
  return (str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function highlightMatch(text, query) {
  if (!text || !query) return escapeHtml(text);
  const normText = normalize(text);
  const normQuery = normalize(query);
  const idx = normText.indexOf(normQuery);
  if (idx === -1) return escapeHtml(text);
  const before = escapeHtml(text.slice(0, idx));
  const match = escapeHtml(text.slice(idx, idx + query.length));
  const after = escapeHtml(text.slice(idx + query.length));
  return `${before}<mark class="search-highlight">${match}</mark>${after}`;
}

function isSyntheticPosEmail(email) {
  const e = String(email || "").trim().toLowerCase();
  return !e || e.startsWith("pos_") || e.includes("@pos.cafecortero.com");
}

function getPersonSearchBadge(customer) {
  const rol = String(customer.rol || customer.role || "").toLowerCase();
  if (rol === "admin") return { label: "Admin", cls: "admin-badge-pill" };
  if (customer.personKind === "mostrador" || isSyntheticPosEmail(customer.email)) {
    return { label: "Mostrador", cls: "mostrador-badge-pill" };
  }
  return { label: "Web", cls: "web-badge-pill" };
}

function renderCustomerResultItem(customer, query) {
  const nameHtml = highlightMatch(customer.name || "Sin nombre", query);
  const subText = isSyntheticPosEmail(customer.email)
    ? (customer.phone || "Cliente Mostrador")
    : (customer.email || customer.phone || "");
  const emailHtml = highlightMatch(subText, query);
  const isAdmin = String(customer.rol || customer.role || "").toLowerCase() === "admin";
  const badge = getPersonSearchBadge(customer);
  const initial = (customer.name || "C").trim().charAt(0).toUpperCase();

  const avatarHtml = customer.photo_url
    ? `<img src="${customer.photo_url}" alt="${escapeHtml(customer.name)}" class="search-item-avatar-img" />`
    : `<div class="search-item-avatar-init ${isAdmin ? 'admin-init' : ''}">${initial}</div>`;

  return `
    <div class="search-result-item" data-customer-id="${customer.id}" tabindex="0" role="button">
      <div class="search-item-avatar">${avatarHtml}</div>
      <div class="search-item-info">
        <div class="search-item-name">${nameHtml}</div>
        <div class="search-item-email">${emailHtml}</div>
      </div>
      <span class="search-item-badge">${badge.label}</span>
      <span class="material-symbols-outlined search-item-arrow">chevron_right</span>
    </div>
  `;
}

function attachSurfaceItemEvents() {
  const content = document.getElementById("search-surface-content");
  if (!content) return;

  // Click en chip de rol
  content.querySelectorAll(".search-quick-chip").forEach(chip => {
    chip.onclick = (e) => {
      e.stopPropagation();
      const role = chip.dataset.role || "todos";
      document.dispatchEvent(new CustomEvent("customer:filter", { detail: role }));
      document.dispatchEvent(new CustomEvent("user:filter", { detail: role === "usuario" ? "user" : (role === "todos" ? "all" : role) }));
      document.querySelectorAll(".customer-chip, .personas-nav-item").forEach(c => {
        c.classList.toggle("active", (c.dataset.role || "todos") === role);
      });
      closeFocusedSearch();
    };
  });

  // Click en sugerencia de búsqueda
  content.querySelectorAll(".search-suggestion-item").forEach(item => {
    item.onclick = (e) => {
      e.stopPropagation();
      const q = item.dataset.query || "";
      const input = document.getElementById("header-search-input");
      if (input) {
        input.value = q;
        input.focus();
        saveRecentSearch(q);
        renderLiveResults(q);
        document.dispatchEvent(new CustomEvent("header:search", { detail: q }));
        document.dispatchEvent(new CustomEvent("customer:search", { detail: q }));
        document.dispatchEvent(new CustomEvent("user:search", { detail: q }));
      }
    };
  });

  // Click en resultado de cliente
  content.querySelectorAll(".search-result-item").forEach(item => {
    item.onclick = (e) => {
      e.stopPropagation();
      const id = item.dataset.customerId;
      const customers = window.__adminCustomers || window.__adminUsers || [];
      const customer = customers.find(c => c.id === id);
      if (customer) {
        saveRecentSearch(customer.name);
        const input = document.getElementById("header-search-input");
        if (input) input.value = customer.name;

        if (typeof window.__selectCustomer === "function") {
          window.__selectCustomer(customer);
        } else if (typeof window.__selectUser === "function") {
          window.__selectUser(customer);
        } else {
          document.dispatchEvent(new CustomEvent("customer:select", { detail: customer }));
          document.dispatchEvent(new CustomEvent("user:select", { detail: customer }));
        }

        closeFocusedSearch();
      }
    };
  });
}

function renderWhatsAppSearch(query) {
  const content = document.getElementById("search-surface-content");
  if (!content) return;
  const contacts = window.__waContacts || [];
  const normQ = normalize(query);
  const tokens = normQ.split(/\s+/).filter(Boolean);
  const matches = contacts.filter(c => {
    if (!tokens.length) return true;
    const hay = normalize(`${c.name || ""} ${c.phone || ""} ${c.email || ""}`);
    return tokens.every(t => hay.includes(t));
  });

  if (!matches.length) {
    content.innerHTML = `
      <div class="search-empty-state">
        <span class="material-symbols-outlined empty-icon">person_search</span>
        <p class="empty-title">Sin contactos</p>
        <p class="empty-subtitle">No se encontraron clientes para "<strong>${escapeHtml(query)}</strong>"</p>
        <button type="button" class="btn-clear-search-query">Borrar búsqueda</button>
      </div>
    `;
    content.querySelector(".btn-clear-search-query")?.addEventListener("click", () => {
      const input = document.getElementById("header-search-input");
      if (input) {
        input.value = "";
        input.focus();
        renderWhatsAppSearch("");
        document.dispatchEvent(new CustomEvent("wa:search", { detail: "" }));
      }
    });
    return;
  }

  content.innerHTML = `
    <div class="search-section">
      <div class="search-section-header">
        <span class="material-symbols-outlined header-icon">chat</span>
        <span>${normQ ? `Resultados (${matches.length})` : `Contactos de WhatsApp (${matches.length})`}</span>
      </div>
      <div class="search-results-list">
        ${matches.slice(0, 25).map(c => `
          <div class="search-result-item" role="button" tabindex="0" data-wa-id="${escapeHtml(String(c.id))}">
            <div class="search-item-avatar">
              <div class="search-item-avatar-init">${escapeHtml((c.name || "C").trim().charAt(0).toUpperCase())}</div>
            </div>
            <div class="search-item-info">
              <div class="search-item-name">${highlightMatch(c.name || "Cliente", query)}</div>
              <div class="search-item-email">${highlightMatch(c.isGroup ? "Grupo de WhatsApp" : (c.phone || ""), query)}</div>
            </div>
            <span class="material-symbols-outlined search-item-arrow">chevron_right</span>
          </div>
        `).join("")}
      </div>
    </div>
  `;

  content.querySelectorAll("[data-wa-id]").forEach(el => {
    const select = () => {
      const c = matches.find(x => String(x.id) === el.dataset.waId);
      if (!c) return;
      if (typeof window.__selectWaContact === "function") {
        window.__selectWaContact(c);
      }
      closeFocusedSearch();
    };
    el.addEventListener("click", select);
    el.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") { e.preventDefault(); select(); }
    });
  });
}

function renderOrdersSearch(query) {
  const content = document.getElementById("search-surface-content");
  if (!content) return;
  const orders = window.__adminOrders || [];
  const normQ = normalize(query);
  const tokens = normQ.split(/\s+/).filter(Boolean);
  const matches = orders.filter(o => {
    if (!tokens.length) return true;
    const customer = o.users?.name || o.address?.full_name || "";
    const email = o.users?.email || "";
    const phone = o.address?.phone || "";
    const hay = normalize(`#${o.order_number || ""} ${customer} ${email} ${phone} ${o.status || ""}`);
    return tokens.every(t => hay.includes(t));
  });

  const statusChips = [
    ["pending", "Pendientes", "inventory_2"],
    ["preparing", "En Preparación", "mop"],
    ["shipped", "Enviados", "local_shipping"],
    ["delivered", "Entregados", "verified"],
    ["cancelled", "Cancelados", "cancel"]
  ];

  let html = `
    <div class="search-section">
      <div class="search-section-header">
        <span class="material-symbols-outlined header-icon">tune</span>
        <span>Filtrar por estado</span>
      </div>
      <div class="search-chips-row">
        ${statusChips.map(([st, label, icon]) => `
          <button type="button" class="search-quick-chip order-search-chip" data-status="${st}">
            <span class="material-symbols-outlined">${icon}</span>
            <span>${label}</span>
          </button>
        `).join("")}
      </div>
    </div>
  `;

  if (matches.length) {
    html += `
      <div class="search-section">
        <div class="search-section-header">
          <span class="material-symbols-outlined header-icon">receipt_long</span>
          <span>${normQ ? `Pedidos (${matches.length})` : "Pedidos recientes"}</span>
        </div>
        <div class="search-results-list">
          ${matches.slice(0, 20).map(o => {
            const name = o.users?.name || o.address?.full_name || "Cliente";
            return `
              <div class="search-result-item" role="button" tabindex="0" data-order-id="${escapeHtml(String(o.id))}">
                <div class="search-item-avatar">
                  <div class="search-item-avatar-init">#${escapeHtml(String(o.order_number || ""))}</div>
                </div>
                <div class="search-item-info">
                  <div class="search-item-name">${highlightMatch(`Pedido #${o.order_number} · ${name}`, query)}</div>
                  <div class="search-item-email">L ${Number(o.total || 0).toFixed(2)} · ${escapeHtml(o.status || "")}</div>
                </div>
                <span class="material-symbols-outlined search-item-arrow">chevron_right</span>
              </div>
            `;
          }).join("")}
        </div>
      </div>
    `;
  } else {
    html += `
      <div class="search-empty-state">
        <span class="material-symbols-outlined empty-icon">receipt_long</span>
        <p class="empty-title">Sin pedidos</p>
        <p class="empty-subtitle">No se encontraron pedidos para "<strong>${escapeHtml(query)}</strong>"</p>
      </div>
    `;
  }

  content.innerHTML = html;

  content.querySelectorAll(".order-search-chip").forEach(chip => {
    chip.addEventListener("click", () => {
      const st = chip.dataset.status || "pending";
      document.querySelectorAll(".status-chip").forEach(c => c.classList.toggle("active", c.dataset.status === st));
      document.dispatchEvent(new CustomEvent("order:filter", { detail: st }));
      closeFocusedSearch();
    });
  });

  content.querySelectorAll("[data-order-id]").forEach(el => {
    const select = () => {
      const o = matches.find(x => String(x.id) === el.dataset.orderId);
      if (!o) return;
      if (typeof window.__selectAdminOrder === "function") {
        window.__selectAdminOrder(o);
      }
      closeFocusedSearch();
    };
    el.addEventListener("click", select);
    el.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") { e.preventDefault(); select(); }
    });
  });
}

function renderSuggestions() {
  if (document.body.classList.contains("page-admin-cafes")) { renderProductSearch(""); return; }
  if (document.body.classList.contains("page-admin-whatsapp")) { renderWhatsAppSearch(""); return; }
  if (document.body.classList.contains("page-admin-orders")) { renderOrdersSearch(""); return; }
  const content = document.getElementById("search-surface-content");
  if (!content) return;

  const recents = getRecentSearches();
  const defaultSuggestions = ["Alan", "Sosa", "David", "Café Cortero"];
  const listToShow = recents.length ? recents : defaultSuggestions;

  const customers = window.__adminCustomers || window.__adminUsers || [];

  let html = `
    <!-- Sugerencias Rápidas / Filtros -->
    <div class="search-section">
      <div class="search-section-header">
        <span class="material-symbols-outlined header-icon">tune</span>
        <span>Filtros rápidos</span>
      </div>
      <div class="search-chips-row">
        <button type="button" class="search-quick-chip" data-role="todos">
          <span class="material-symbols-outlined">group</span>
          <span>Todos</span>
        </button>
        <button type="button" class="search-quick-chip" data-role="web">
          <span class="material-symbols-outlined">language</span>
          <span>Web</span>
        </button>
        <button type="button" class="search-quick-chip" data-role="mostrador">
          <span class="material-symbols-outlined">storefront</span>
          <span>Mostrador</span>
        </button>
        <button type="button" class="search-quick-chip" data-role="admin">
          <span class="material-symbols-outlined">badge</span>
          <span>Admins</span>
        </button>
      </div>
    </div>

    <!-- Búsquedas Recientes / Sugerencias -->
    <div class="search-section">
      <div class="search-section-header">
        <span class="material-symbols-outlined header-icon">history</span>
        <span>${recents.length ? "Búsquedas recientes" : "Sugerencias de búsqueda"}</span>
      </div>
      <div class="search-suggestions-list">
        ${listToShow.map(item => `
          <div class="search-suggestion-item" data-query="${escapeHtml(item)}" tabindex="0" role="button">
            <span class="material-symbols-outlined item-icon">history</span>
            <span class="item-text">${escapeHtml(item)}</span>
            <span class="material-symbols-outlined item-action">north_west</span>
          </div>
        `).join("")}
      </div>
    </div>
  `;

  // Contactos frecuentes sugeridos
  if (customers.length > 0) {
    const suggestedContacts = customers.slice(0, 5);
    html += `
      <div class="search-section">
        <div class="search-section-header">
          <span class="material-symbols-outlined header-icon">account_circle</span>
          <span>Contactos sugeridos</span>
        </div>
        <div class="search-results-list">
          ${suggestedContacts.map(c => renderCustomerResultItem(c, "")).join("")}
        </div>
      </div>
    `;
  }

  content.innerHTML = html;
  attachSurfaceItemEvents();
}

function renderProductSearch(query) {
  const content = document.getElementById("search-surface-content");
  if (!content) return;
  const matches = window.__searchAdminProducts?.(query) || [];
  content.innerHTML = `<div class="search-section">
    <div class="search-section-header"><span class="material-symbols-outlined header-icon">search</span><span>Productos (${matches.length})</span></div>
    <div class="search-results-list">${matches.slice(0, 20).map(product => `
      <div class="search-result-item" role="button" tabindex="0" data-product-id="${escapeHtml(String(product.id))}">
        <div class="search-item-avatar"><img class="search-item-avatar-img" src="${escapeHtml(product.searchImageUrl || '/imagenes/no-image.png')}" alt="${escapeHtml(product.name || 'Producto')}" loading="lazy"></div>
        <div class="search-item-info"><div class="search-item-name">${highlightMatch(product.name || "Sin nombre", query)}</div>
        <div class="search-item-email">${escapeHtml(product.category || "")} · ${escapeHtml(String(product.price ?? ""))} ${escapeHtml(product.currency || "HNL")}</div></div>
        <span class="material-symbols-outlined search-item-arrow">chevron_right</span>
      </div>`).join("")}</div>
    ${matches.length ? "" : '<div class="search-empty-state"><p class="empty-title">Sin productos</p><p class="empty-subtitle">Prueba con otro nombre o categoría.</p></div>'}
  </div>`;
  content.querySelectorAll("[data-product-id]").forEach(item => {
    const select = () => {
      const product = matches.find(p => String(p.id) === item.dataset.productId);
      if (!product) return;
      const input = document.getElementById("header-search-input");
      if (input) input.value = product.name || "";
      document.dispatchEvent(new CustomEvent("product:search-select", { detail: product.id }));
      closeFocusedSearch();
    };
    item.addEventListener("click", select);
    item.addEventListener("keydown", event => {
      if (event.key === "Enter" || event.key === " ") { event.preventDefault(); select(); }
    });
  });
}

function renderLiveResults(query) {
  if (document.body.classList.contains("page-admin-cafes")) { renderProductSearch(query); return; }
  if (document.body.classList.contains("page-admin-whatsapp")) { renderWhatsAppSearch(query); return; }
  if (document.body.classList.contains("page-admin-orders")) { renderOrdersSearch(query); return; }
  const content = document.getElementById("search-surface-content");
  if (!content) return;

  const customers = window.__adminCustomers || window.__adminUsers || [];
  const queryNorm = normalize(query);
  const tokens = queryNorm.split(/\s+/).filter(Boolean);

  const matches = customers.filter(c => {
    if (!tokens.length) return true;
    const nameNorm = normalize(c.name);
    const emailNorm = normalize(c.email);
    const phoneNorm = (c.phone || "").replace(/\s+/g, "");
    return tokens.every(t => nameNorm.includes(t) || emailNorm.includes(t) || phoneNorm.includes(t));
  });

  if (!matches.length) {
    content.innerHTML = `
      <div class="search-empty-state">
        <span class="material-symbols-outlined empty-icon">person_search</span>
        <p class="empty-title">Sin resultados</p>
        <p class="empty-subtitle">No se encontraron clientes para "<strong>${escapeHtml(query)}</strong>"</p>
        <button type="button" class="btn-clear-search-query">Borrar búsqueda</button>
      </div>
    `;
    const btnClear = content.querySelector(".btn-clear-search-query");
    if (btnClear) {
      btnClear.onclick = () => {
        const input = document.getElementById("header-search-input");
        if (input) {
          input.value = "";
          input.focus();
          renderSuggestions();
          document.dispatchEvent(new CustomEvent("header:search", { detail: "" }));
          document.dispatchEvent(new CustomEvent("customer:search", { detail: "" }));
        document.dispatchEvent(new CustomEvent("user:search", { detail: "" }));
        }
      };
    }
    return;
  }

  let html = `
    <div class="search-section">
      <div class="search-section-header">
        <span class="material-symbols-outlined header-icon">search</span>
        <span>Resultados (${matches.length})</span>
      </div>
      <div class="search-results-list">
        ${matches.map(c => renderCustomerResultItem(c, query)).join("")}
      </div>
    </div>
  `;

  content.innerHTML = html;
  attachSurfaceItemEvents();
}

/* =====================================================
   INIT HOOKS – BUSCADOR GLOBAL
===================================================== */
export function initHeaderSearchHooks() {
  const input = document.getElementById("header-search-input");
  const filter = document.getElementById("header-status-filter");
  const addBtn = document.getElementById("header-add-btn");

  if (input) {
    input.addEventListener("input", (e) => {
      const val = e.target.value || "";
      document.dispatchEvent(new CustomEvent("header:search", { detail: val }));
      document.dispatchEvent(new CustomEvent("customer:search", { detail: val }));
        document.dispatchEvent(new CustomEvent("user:search", { detail: val }));
    });
  }

  if (filter) {
    filter.addEventListener("change", (e) => {
      document.dispatchEvent(new CustomEvent("header:filter", { detail: e.target.value }));
    });
  }

  if (addBtn) {
    addBtn.addEventListener("click", () => {
      document.dispatchEvent(new Event("header:add-click"));
    });
  }
}

/* =====================================================
   GLOBAL SEARCH DELEGATION – M3 FOCUSED SEARCH & CLEAR
===================================================== */
export function openFocusedSearch() {
  const header = document.getElementById("main-header") || document.querySelector("header.header-fixed");
  if (header) header.classList.add("header-search-active");
  document.body.classList.add("header-search-active");

  const leadingIcon = document.querySelector(".header-search-box .search-icon");
  if (leadingIcon) {
    leadingIcon.textContent = "arrow_back";
    leadingIcon.classList.add("btn-back-mode");
  }

  const surface = document.getElementById("header-search-surface");
  if (surface) {
    surface.classList.add("active");
  }

  const input = document.getElementById("header-search-input");
  const query = input ? (input.value || "").trim() : "";
  if (query) {
    renderLiveResults(query);
  } else {
    renderSuggestions();
  }
}

export function closeFocusedSearch() {
  const header = document.getElementById("main-header") || document.querySelector("header.header-fixed");
  if (header) header.classList.remove("header-search-active");
  document.body.classList.remove("header-search-active");

  const leadingIcon = document.querySelector(".header-search-box .search-icon");
  if (leadingIcon) {
    leadingIcon.textContent = "search";
    leadingIcon.classList.remove("btn-back-mode");
  }

  const surface = document.getElementById("header-search-surface");
  if (surface) {
    surface.classList.remove("active");
  }

  const input = document.getElementById("header-search-input");
  if (input) {
    input.blur();
  }
}

function emitSearchTerm(val) {
  ["header:search", "customer:search", "user:search", "order:search", "wa:search"].forEach((ev) => {
    document.dispatchEvent(new CustomEvent(ev, { detail: val }));
  });
}

if (typeof window !== "undefined" && !window.__headerSearchDelegationInit) {
  window.__headerSearchDelegationInit = true;

  // Activar al enfocar
  document.addEventListener("focusin", (e) => {
    if (e.target && e.target.id === "header-search-input") {
      openFocusedSearch();
    }
  });

  // Activar al hacer click en el botón de búsqueda universal (#header-fin-search-btn)
  document.addEventListener("click", (e) => {
    if (e.target.closest("#header-fin-search-btn, .header-module-search-btn")) {
      // Si la página es finanzas-dashboard, su propio dashboard.js se encarga si existe
      if (document.body.classList.contains("page-fin-dashboard")) {
        return;
      }
      e.preventDefault();
      e.stopPropagation();
      openFocusedSearch();
      setTimeout(() => {
        const input = document.getElementById("header-search-input");
        if (input) input.focus();
      }, 50);
      return;
    }

    const box = e.target.closest(".header-search-box");
    if (box && !e.target.closest(".btn-back-mode")) {
      const input = box.querySelector("#header-search-input");
      if (input && document.activeElement !== input) {
        input.focus();
        openFocusedSearch();
      }
    }

    // Botón volver de la búsqueda (arrow_back)
    if (e.target.closest(".search-icon.btn-back-mode")) {
      e.preventDefault();
      e.stopPropagation();
      const input = document.getElementById("header-search-input");
      if (input) input.value = "";
      closeFocusedSearch();
      emitSearchTerm("");
    }

    // Cerrar al hacer click fuera del contenedor de búsqueda
    const wrap = e.target.closest(".header-search-wrap");
    if (!wrap && document.body.classList.contains("header-search-active")) {
      closeFocusedSearch();
    }
  });

  // Pointerdown para respuesta instantánea al botón volver
  document.addEventListener("pointerdown", (e) => {
    if (e.target.closest(".search-icon.btn-back-mode")) {
      e.preventDefault();
      e.stopPropagation();
      const input = document.getElementById("header-search-input");
      if (input) input.value = "";
      closeFocusedSearch();
      emitSearchTerm("");
    }
  });

  // Reenviar input siempre y actualizar resultados en vivo
  document.addEventListener("input", (e) => {
    if (e.target && e.target.id === "header-search-input") {
      const val = (e.target.value || "").trim();
      if (!document.body.classList.contains("header-search-active")) {
        openFocusedSearch();
      }
      if (val) {
        renderLiveResults(val);
      } else {
        renderSuggestions();
      }
      emitSearchTerm(val);
    }
  });

  // Desactivar al presionar Escape
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      const input = document.getElementById("header-search-input");
      if (input && (document.activeElement === input || document.body.classList.contains("header-search-active"))) {
        closeFocusedSearch();
      }
    }
  });

  // Refrescar sugerencias cuando los clientes se cargan
  document.addEventListener("customers:ready", () => {
    if (document.body.classList.contains("header-search-active")) {
      const input = document.getElementById("header-search-input");
      const val = input ? (input.value || "").trim() : "";
      if (!val) renderSuggestions();
    }
  });
}
