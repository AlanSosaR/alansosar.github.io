/* ============================================================
   MIS PEDIDOS — DUAL PANEL (ADMIN-STYLE)
   CAFÉ CORTERO
============================================================ */

const sb = () => window.supabaseClient;

const IMG_CASH = "/imagenes/pago_en_mano.svg";
const IMG_DEFAULT = "/imagenes/recibo_default.svg";
const EMPTY_BASE = window.location.origin + "/imagenes/empty/";

let orders = [];
let filteredOrders = [];
let activeIndex = -1;
let currentCustomerId = null;
let currentDetailOrder = null;
let customerRealtimeBound = false;
let currentSearch = "";
let currentTab = "pending"; // "pending" | "preparing" | "shipped" | "delivered" | "cancelled"
let currentPage = 1;
const itemsPerPage = 8;

const STATUS_BUCKETS = {
  pending: new Set(["pending", "confirmed"]),
  preparing: new Set(["payment_review", "processing", "preparing"]),
  shipped: new Set(["shipped"]),
  delivered: new Set(["delivered"]),
  cancelled: new Set(["cancelled"])
};
const HISTORY_STATUSES = new Set(["delivered", "cancelled"]);

const $id = (id) => document.getElementById(id);

function isCashPayment(method) {
  return (
    method === "cash_on_delivery" ||
    method === "cash" ||
    method === "Pago en mano" ||
    method === "Contra Entrega"
  );
}

function isRefundPendingOrder(order) {
  if (!order) return false;
  const isPending = order.status === "pending" || order.status === "confirmed";
  return isPending && String(order.order_notes || "").toUpperCase().includes("[CANCEL_REFUND_PENDING]");
}

function cleanOrderNotes(notes) {
  return String(notes || "")
    .replace(/\[(CANCEL_REFUND_PENDING|REFUND_COMPLETED|POS|VENTA_RAPIDA)\]/gi, "")
    .trim();
}

function formatDateTime(dateStr) {
  const d = new Date(dateStr);
  return {
    fecha: d.toLocaleDateString("es-HN", {
      day: "2-digit", month: "short", year: "numeric"
    }).replace(/\s+de\s+/gi, " ").replace(/\./g, ""),
    hora: d.toLocaleTimeString("es-HN", {
      hour: "2-digit", minute: "2-digit"
    })
  };
}

function normalizeOrderNumber(num) {
  return String(num ?? "").padStart(3, "0");
}

/* =========================
   STATUS MAP
========================= */
function getStatusDetails(status, paymentMethod) {
  const isCash = isCashPayment(paymentMethod);
  const map = isCash
    ? {
        steps: ["Pedido registrado", "Preparación", "En camino", "Entregado"],
        pending:     { step: 1, label: "Pedido registrado", desc: "Tu pedido fue recibido correctamente." },
        processing:  { step: 2, label: "Preparación", desc: "Estamos preparando tu pedido." },
        preparing:   { step: 2, label: "Preparación", desc: "Estamos preparando tu pedido." },
        shipped:     { step: 3, label: "En camino", desc: "El repartidor lleva tu pedido." },
        delivered:   { step: 4, label: "Entregado", desc: "Pedido entregado." }
      }
    : {
        steps: ["Pago enviado", "Revisión", "Confirmado", "Enviado"],
        pending:        { step: 1, label: "Pago enviado", desc: "Validando comprobante." },
        payment_review: { step: 2, label: "Revisión", desc: "Revisando el pago." },
        processing:     { step: 3, label: "Confirmado", desc: "Pedido confirmado." },
        preparing:      { step: 3, label: "Confirmado", desc: "Pedido confirmado." },
        shipped:        { step: 4, label: "Enviado", desc: "Pedido en camino." },
        delivered:      { step: 4, label: "Entregado", desc: "Pedido entregado." }
      };
  return { ...(map[status] || map.pending), steps: map.steps };
}

/* =========================
   HELPERS
========================= */
const STATUS_LABELS = {
  pending: "Pendiente",
  payment_review: "Revisión",
  processing: "Procesando",
  preparing: "Preparando",
  shipped: "Enviado",
  delivered: "Entregado",
  cancelled: "Cancelado"
};

const STATUS_DOT = {
  pending: "pending",
  payment_review: "preparing",
  processing: "preparing",
  preparing: "preparing",
  shipped: "shipped",
  delivered: "delivered",
  cancelled: "cancelled"
};

/* =========================
   INIT
========================= */
document.addEventListener("DOMContentLoaded", init);

let currentCustomerInfo = { name: "Cliente", email: "—", phone: "—" };

async function init() {
  await esperarSupabase();
  bindTabNavEvents();
  bindHeaderEvents();
  const { data } = await sb().auth.getSession();
  if (!data?.session) {
    syncTabNavUI();
    renderEmpty(currentTab);
    return;
  }

  const authUser = data.session.user;
  currentCustomerId = authUser.id;
  currentCustomerInfo = {
    name: authUser.user_metadata?.name || authUser.user_metadata?.full_name || "Cliente",
    email: authUser.email || "—",
    phone: authUser.phone || "—"
  };
  try {
    const { data: uRow } = await sb()
      .from("users")
      .select("name, email, phone")
      .eq("id", authUser.id)
      .maybeSingle();
    if (uRow) {
      currentCustomerInfo = {
        name: uRow.name || currentCustomerInfo.name,
        email: uRow.email || currentCustomerInfo.email,
        phone: uRow.phone || currentCustomerInfo.phone
      };
    }
  } catch (_) {}

  await loadOrders(authUser.id);
  bindCustomerRealtime(authUser.id);

  const tabParam = new URLSearchParams(location.search).get("tab");
  if (tabParam === "history") {
    currentTab = "delivered";
  } else if (tabParam && STATUS_BUCKETS[tabParam]) {
    currentTab = tabParam;
  } else {
    const tabPriority = ["pending", "preparing", "shipped", "delivered", "cancelled"];
    const firstWithOrders = tabPriority.find((t) =>
      orders.some((o) => STATUS_BUCKETS[t].has(o.status))
    );
    currentTab = firstWithOrders || "pending";
  }

  syncTabNavUI();
  updateTabBadges();
  applyLocalFilters();

  // Solo preseleccionar si llega ?order= o ?id= en la URL; al entrar normal queda sin selección
  const urlOrderId =
    new URLSearchParams(location.search).get("order") ||
    new URLSearchParams(location.search).get("id");
  if (urlOrderId) {
    const idx = filteredOrders.findIndex((o) => String(o.id) === String(urlOrderId));
    if (idx >= 0) {
      selectOrder(idx);
    }
  } else {
    sessionStorage.removeItem("selectedOrderId");
  }

  // Enlazar paginación de lista
  $id("list-prev")?.addEventListener("click", () => changePage(-1));
  $id("list-next")?.addEventListener("click", () => changePage(1));

  // Event delegation para clicks en la lista
  const list = $id("orders-list");
  if (list) {
    list.addEventListener("click", (e) => {
      const card = e.target.closest(".order-card-item-stitch");
      if (card && card.dataset.index !== undefined) {
        selectOrder(Number(card.dataset.index));
      }
    });
  }
}

/* =========================
   BOTTOM NAV TABS
========================= */
function bindTabNavEvents() {
  document.querySelectorAll("#customer-orders-bottom-nav .m3-nav-item").forEach((btn) => {
    btn.addEventListener("click", () => {
      const nextTab = btn.dataset.tab || "pending";
      if (currentTab === nextTab && !document.body.classList.contains("detail-view-active")) return;
      currentTab = nextTab;
      sessionStorage.removeItem("selectedOrderId");
      document.body.classList.remove("detail-view-active");
      $id("order-detail")?.classList.add("hidden");
      syncTabNavUI();
      applyLocalFilters();
    });
  });
}

function syncTabNavUI() {
  document.querySelectorAll("#customer-orders-bottom-nav .m3-nav-item").forEach((btn) => {
    const isActive = btn.dataset.tab === currentTab;
    btn.classList.toggle("active", isActive);
    btn.setAttribute("aria-current", isActive ? "page" : "false");
  });
}

function updateTabBadges() {
  const activeBadgeTabs = new Set(["pending", "preparing", "shipped"]);
  Object.keys(STATUS_BUCKETS).forEach((tab) => {
    const badgeEl = $id(`badge-tab-${tab}`);
    if (!badgeEl) return;
    if (!activeBadgeTabs.has(tab)) {
      badgeEl.classList.add("hidden");
      return;
    }
    const count = orders.filter((o) => STATUS_BUCKETS[tab].has(o.status)).length;
    badgeEl.textContent = count > 99 ? "99+" : String(count);
    badgeEl.classList.toggle("hidden", count === 0);
  });
}

/* =========================
   HEADER EVENTS
========================= */
function bindHeaderEvents() {
  document.addEventListener("header:search", (e) => {
    currentSearch = String(e.detail || "").toLowerCase().trim();
    applyLocalFilters();
  });
}

/* =========================
   FILTERS
========================= */
function applyLocalFilters() {
  const targetSet = STATUS_BUCKETS[currentTab] || STATUS_BUCKETS.pending;

  filteredOrders = orders.filter((o) => {
    const matchStatus = targetSet.has(o.status);

    let matchSearch = true;
    if (currentSearch) {
      const byNumber =
        String(o.order_number).includes(currentSearch) ||
        normalizeOrderNumber(o.order_number).includes(currentSearch);
      const byProduct = o.items?.some((i) =>
        i.products?.name?.toLowerCase().includes(currentSearch)
      );
      matchSearch = byNumber || byProduct;
    }

    return matchStatus && matchSearch;
  });

  $id("empty-state")?.classList.add("hidden");
  activeIndex = -1;
  currentPage = 1;

  if (!filteredOrders.length) {
    renderEmpty(currentTab);
    return;
  }

  showListAndDetail();
  renderOrderList(true);

  document.body.classList.remove("detail-view-active");
  $id("order-detail")?.classList.add("hidden");
  $id("no-selection")?.classList.remove("hidden");
}

/* =========================
   EMPTY / VISIBILITY
========================= */
function renderEmpty(tab) {
  const empty = $id("empty-state");
  if (!empty) return;
  $id("main-layout-stitch")?.classList.add("hidden");

  const title = $id("empty-title");
  const text = $id("empty-text");
  const cubeSvg = $id("empty-cube-svg");
  const historyIcon = $id("empty-history-icon");

  const emptyCopy = {
    pending: {
      title: "Sin pedidos pendientes",
      text: "Cuando hagas un pedido nuevo, aparecerá aquí mientras se confirma.",
      isHistory: false
    },
    preparing: {
      title: "Sin pedidos en preparación",
      text: "Aquí verás los pedidos que ya estamos preparando en finca.",
      isHistory: false
    },
    shipped: {
      title: "Sin pedidos enviados",
      text: "Cuando tu pedido salga en camino, podrás seguirlo aquí.",
      isHistory: false
    },
    delivered: {
      title: "Sin pedidos entregados",
      text: "Cuando recibas un pedido, aparecerá en esta sección.",
      isHistory: true
    },
    cancelled: {
      title: "Sin pedidos cancelados",
      text: "Los pedidos cancelados se mostrarán aquí.",
      isHistory: true
    }
  };

  const info = emptyCopy[tab] || emptyCopy.pending;
  if (title) title.textContent = info.title;
  if (text) text.textContent = info.text;
  cubeSvg?.classList.toggle("hidden", info.isHistory);
  historyIcon?.classList.toggle("hidden", !info.isHistory);

  empty.classList.remove("hidden");
}

function showListAndDetail() {
  $id("empty-state")?.classList.add("hidden");
  $id("main-layout-stitch")?.classList.remove("hidden");
}

/* =========================
   LOAD ORDERS
========================= */
async function loadOrders(userId) {
  const { data } = await sb()
    .from("orders")
    .select(`
      id, order_number, total, status, payment_method, created_at, order_notes,
      address:addresses ( full_name, phone, street, city, state, country ),
      receipt:payment_receipts ( file_url ),
      items:order_items ( product_id, quantity, price, products ( id, name, price, image_url, category, grind_type, presentation ) )
    `)
    .eq("user_id", userId)
    .order("created_at", { ascending: false });

  orders = data || [];
}

/* =========================
   RENDER ORDER LIST
========================= */
function renderOrderList() {
  const wrap = $id("orders-list");
  const tpl = $id("tpl-order-card");
  if (!wrap || !tpl) return;

  wrap.innerHTML = "";

  filteredOrders.forEach((o, globalIndex) => {
    const node = tpl.content.cloneNode(true);
    const card = node.querySelector(".order-card-item-stitch");
    const { fecha } = formatDateTime(o.created_at);

    node.querySelector(".card-order-number").textContent = `Pedido #${normalizeOrderNumber(o.order_number)}`;
    node.querySelector(".card-date").textContent = fecha;
    node.querySelector(".card-total").textContent = `L ${Number(o.total || 0).toLocaleString("es-HN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

    const pill = node.querySelector(".card-status-pill");
    if (pill) {
      if (isRefundPendingOrder(o)) {
        pill.textContent = "DEVOLUCIÓN PENDIENTE";
        pill.classList.add("refund-pending");
      } else {
        const label = STATUS_LABELS[o.status] || o.status;
        pill.textContent = label.toUpperCase();
        pill.classList.add(STATUS_DOT[o.status] || "pending");
      }
    }

    if (globalIndex === activeIndex && window.innerWidth > 768) card.classList.add("active");

    const reorderBtn = node.querySelector(".btn-reorder-inline");
    if (reorderBtn && o.items?.length && HISTORY_STATUSES.has(o.status)) {
      reorderBtn.classList.remove("hidden");
      reorderBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        reorderOrderItems(o);
      });
    }

    card.dataset.index = globalIndex;
    wrap.appendChild(node);
  });

  $id("orders-count-stitch").textContent = filteredOrders.length;
}

function reorderOrderItems(order) {
  if (!order?.items?.length) return;
  let cart = [];
  try {
    cart = JSON.parse(localStorage.getItem("cafecortero_cart") || "[]");
    if (!Array.isArray(cart)) cart = [];
  } catch {
    cart = [];
  }

  order.items.forEach((it) => {
    const prod = it.products || {};
    const productId = it.product_id || prod.id;
    if (!productId) return;
    const isService = (prod.category || "").toLowerCase() === "servicios";
    const unitPrice = Number(prod.price ?? it.price ?? 0);
    const qty = Number(it.quantity || 1);
    const imgUrl = resolveProductImage(prod.image_url);

    const existing = cart.find((c) => String(c.product_id) === String(productId));
    if (existing) {
      existing.qty = Number(existing.qty || 1) + qty;
    } else {
      cart.push({
        product_id: productId,
        type: isService ? "service" : "product",
        name: prod.name || "Café",
        price: unitPrice,
        price_original: unitPrice,
        discount_percent: 0,
        img: imgUrl,
        image_url: imgUrl,
        qty,
        category: prod.category || "Café",
        presentation: prod.presentation || "1 lb",
        grind: prod.grind_type || "Molido"
      });
    }
  });

  localStorage.setItem("cafecortero_cart", JSON.stringify(cart));
  window.dispatchEvent(new Event("cartUpdated"));
  if (typeof window.updateHeaderCartCount === "function") {
    window.updateHeaderCartCount();
  }
  window.location.href = "/pages/shop/carrito.html";
}

/* =========================
   SELECT & RENDER DETAIL
========================= */
function selectOrder(index) {
  if (!filteredOrders[index]) return;
  activeIndex = index;

  // Desmarcar todas las tarjetas activas de la página actual
  document.querySelectorAll(".order-card-item-stitch").forEach((c) => c.classList.remove("active"));
  
  // Buscar la tarjeta correspondiente en el DOM actual
  const cards = document.querySelectorAll(".order-card-item-stitch");
  if (window.innerWidth > 768 && cards[index]) {
    cards[index].classList.add("active");
    cards[index].scrollIntoView({ block: "nearest", behavior: "smooth" });
  }

  // Marcar activo en mobile
  document.body.classList.add("detail-view-active");
  sessionStorage.setItem("selectedOrderId", filteredOrders[index].id);

  renderDetail(filteredOrders[index]);
}

/* =========================
   PAGINATION LOGIC
========================= */
function changePage(delta) {
  const totalPages = Math.ceil(filteredOrders.length / itemsPerPage);
  const newPage = currentPage + delta;
  if (newPage >= 1 && newPage <= totalPages) {
    currentPage = newPage;
    renderOrderList(false);
  }
}

function renderPageButtons() {
  const numbersDiv = $id("list-page-numbers");
  const footer = document.querySelector(".list-pagination-footer");
  const totalPages = Math.ceil(filteredOrders.length / itemsPerPage);
  if (footer) {
    footer.classList.toggle("hidden", totalPages <= 1);
  }
  if (!numbersDiv) return;
  numbersDiv.innerHTML = "";
  if (totalPages <= 1) return;
  for (let i = 1; i <= totalPages; i++) {
    const btn = document.createElement("button");
    btn.className = `page-btn ${i === currentPage ? 'active' : ''}`;
    btn.textContent = i;
    btn.onclick = () => {
      currentPage = i;
      renderOrderList(false);
      const list = $id("orders-list");
      if (list) list.scrollTop = 0;
    };
    numbersDiv.appendChild(btn);
  }
}

const STATUS_ICONS = {
  pending: "/imagenes/creado.png",
  payment_review: "/imagenes/creado.png",
  confirmed: "/imagenes/creado.png",
  processing: "/imagenes/carretilla.png",
  preparing: "/imagenes/carretilla.png",
  shipped: "/imagenes/camion.png",
  delivered: "/imagenes/contra-reembolso.png"
};

function resolveProductImage(url) {
  if (!url) return "/imagenes/no-image.png";
  if (url.startsWith("http") || url.startsWith("/")) return url;
  return `https://eaipcuvvddyrqkbmjmvw.supabase.co/storage/v1/object/public/product-images/${url}`;
}

async function renderDetail(pedido) {
  const detail = $id("order-detail");
  const content = $id("order-detail-content");
  const noSel = $id("no-selection");
  if (!detail || !content) return;

  currentDetailOrder = pedido;
  detail.classList.remove("hidden");
  noSel?.classList.add("hidden");
  content.classList.remove("hidden");

  const status = getStatusDetails(pedido.status, pedido.payment_method);
  const orderNum = normalizeOrderNumber(pedido.order_number);
  const isRefundPending = isRefundPendingOrder(pedido);
  const isPendingCancelable = (pedido.status === "pending" || pedido.status === "confirmed") && !isRefundPending;

  $id("order-id-display").textContent = "Detalle del pedido";
  if ($id("numeroPedido")) $id("numeroPedido").textContent = orderNum;

  const badge = $id("order-status-badge");
  const statusText = isRefundPending
    ? "DEVOLUCIÓN PENDIENTE"
    : (STATUS_LABELS[pedido.status] || status.label).toUpperCase();
  const iconSrc = STATUS_ICONS[pedido.status];
  badge.className = `status-badge-stitch ${isRefundPending ? "refund-pending" : pedido.status}`;
  badge.innerHTML = isRefundPending
    ? `<span class="material-symbols-outlined status-badge-mat-icon">currency_exchange</span><span>${statusText}</span>`
    : (iconSrc
        ? `<img src="${iconSrc}" class="status-badge-icon" alt="" /><span>${statusText}</span>`
        : `<span class="material-symbols-outlined status-badge-mat-icon">cancel</span><span>${statusText}</span>`);

  const refundBanner = $id("customer-refund-banner");
  if (refundBanner) {
    refundBanner.classList.toggle("hidden", !isRefundPending);
  }

  const cancelBtn = $id("btn-cancel-customer-order");
  if (cancelBtn) {
    cancelBtn.classList.toggle("hidden", !isPendingCancelable);
    const labelSpan = cancelBtn.querySelector("span:last-child");
    if (labelSpan) {
      labelSpan.textContent = isCashPayment(pedido.payment_method)
        ? "Cancelar pedido"
        : "Solicitar cancelación";
    }
  }

  // Datos del cliente (solo cliente)
  const a = pedido.address || {};
  if ($id("nombreCliente")) $id("nombreCliente").textContent = a.full_name || currentCustomerInfo.name || "Cliente";
  if ($id("correoCliente")) $id("correoCliente").textContent = currentCustomerInfo.email || "—";
  if ($id("telefonoCliente")) $id("telefonoCliente").textContent = a.phone || currentCustomerInfo.phone || "—";
  const addrParts = [a.street, a.city, a.state, a.country].filter(Boolean);
  if ($id("direccionCliente")) $id("direccionCliente").textContent = addrParts.join(", ") || "Recogido en local";

  // Emisión
  if (pedido.created_at) {
    const d = new Date(pedido.created_at);
    const fechaStr = d.toLocaleDateString("es-HN", {
      day: "2-digit", month: "2-digit", year: "numeric"
    });
    const horaStr = d.toLocaleTimeString("es-HN", {
      hour: "2-digit", minute: "2-digit"
    });
    if ($id("order-date-display")) {
      $id("order-date-display").textContent = `${fechaStr} • ${horaStr}`;
    }
    if ($id("fechaPedido")) {
      $id("fechaPedido").textContent = fechaStr;
    }
    if ($id("horaPedido")) {
      $id("horaPedido").textContent = horaStr;
    }
  } else if ($id("order-date-display")) {
    $id("order-date-display").textContent = "—";
  }

  // Método de pago unificado y notas
  const isCash = isCashPayment(pedido.payment_method);
  if ($id("f-pay-title")) $id("f-pay-title").textContent = isCash ? "Pago en efectivo al recibir" : "Transferencia bancaria";
  if ($id("f-pay-icon")) {
    $id("f-pay-icon").innerHTML = isCash
      ? `<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="#377b4c" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <rect x="6" y="3" width="14" height="8" rx="1.5" />
          <circle cx="13" cy="7" r="1.5" />
          <path d="M3 14h3.5l2.5 2h5.5a1.5 1.5 0 0 1 0 3H9.5L6 17.5H3z" />
          <path d="M6 14v5" />
        </svg>`
      : `<span class="material-symbols-outlined" style="color:#377b4c;font-size:26px;">account_balance</span>`;
  }
  if ($id("f-pay-subtitle")) {
    $id("f-pay-subtitle").textContent = "";
    $id("f-pay-subtitle").style.display = "none";
  }
  if ($id("notasOrdenTexto")) {
    const cleanNote = cleanOrderNotes(pedido.order_notes);
    $id("notasOrdenTexto").textContent = cleanNote ? `Nota: ${cleanNote}` : "";
    $id("notasOrdenTexto").style.display = cleanNote ? "" : "none";
  }

  // Tabla de productos (recibo-card)
  const listaProdEl = $id("listaProductos");
  let subtotal = 0;
  if (listaProdEl) {
    if (pedido.items && pedido.items.length > 0) {
      listaProdEl.innerHTML = pedido.items.map((it) => {
        const prod = it.products || {};
        const lineTotal = (Number(it.quantity) || 0) * (Number(it.price) || 0);
        subtotal += lineTotal;
        const imgSrc = resolveProductImage(prod.image_url);
        const desc = [
          prod.category,
          prod.grind_type,
          prod.presentation?.replace("1lb", "1 lb (454 g)")
        ].filter(Boolean).join(" • ") || "Café";

        return `
          <tr class="m3-product-row">
            <td class="left col-prod" colspan="3">
              <div class="m3-product-item">
                <div class="m3-product-thumb-wrap">
                  <img src="${imgSrc}" alt="${prod.name || "Café"}" onerror="this.onerror=null;this.src='/imagenes/no-image.png'">
                  <span class="m3-qty-badge">×${it.quantity}</span>
                </div>
                <div class="m3-product-info">
                  <p class="item-name m3-product-title">${prod.name || "Café"}</p>
                  <p class="item-desc m3-product-desc">${desc}</p>
                </div>
                <div class="m3-product-price-col">
                  <div class="m3-product-unit-price">L ${Number(it.price || 0).toFixed(2)}</div>
                </div>
              </div>
            </td>
          </tr>
        `;
      }).join("");
    } else {
      listaProdEl.innerHTML = '<tr><td colspan="3" style="text-align:center;padding:24px;color:#888;">No hay productos registrados en este pedido.</td></tr>';
    }
  }

  // Totales
  const finalTotal = parseFloat(pedido.total || subtotal);
  if ($id("f-gravado")) $id("f-gravado").textContent = `L ${subtotal.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  if ($id("f-isv")) $id("f-isv").textContent = `L ${(subtotal * 0.15).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  if ($id("f-envio")) $id("f-envio").textContent = subtotal >= 150 ? "Gratis" : "L 60.00";
  if ($id("totalPedido")) $id("totalPedido").textContent = finalTotal.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  // Comprobante adjunto (si existe)
  const previewWrap = $id("previewComprobanteRecibo");
  const imgComp = $id("imgComprobanteRecibo");
  const linkComp = $id("payment-receipt-link");
  const receiptUrl = pedido.receipt?.[0]?.file_url;
  if (!isCash && receiptUrl && previewWrap) {
    previewWrap.classList.remove("hidden");
    if (imgComp) imgComp.src = receiptUrl;
    if (linkComp) linkComp.href = receiptUrl;
  } else {
    previewWrap?.classList.add("hidden");
  }

  // Rating section (solo delivered)
  const ratingSection = $id("rating-section");
  if (pedido.status === "delivered" && pedido.items?.length) {
    ratingSection?.classList.remove("hidden");
    await renderRatingItems(pedido);
  } else {
    ratingSection?.classList.add("hidden");
  }

  // Scroll to top of detail
  const scrollArea = content.querySelector(".detail-scroll-area");
  if (scrollArea) scrollArea.scrollTop = 0;
  detail.scrollTop = 0;
}

/* =========================
   RATING STARS — UNICA POR PEDIDO
========================= */
async function renderRatingItems(pedido) {
  const container = $id("rating-items-container");
  if (!container) return;

  const { data } = await sb().auth.getSession();
  const userId = data?.session?.user?.id;
  if (!userId) return;

  container.innerHTML = "";

  const orderId = pedido?.id;
  if (!orderId) {
    container.innerHTML = '<p style="color:#6B6B6B;font-size:13px;text-align:center;padding:16px">Error al cargar la reseña.</p>';
    return;
  }

  let existingReview = null;
  let selectedRating = 0;
  let currentComment = "";
  try {
    const { data: revData } = await sb()
      .from("reviews")
      .select("rating, comment")
      .eq("order_id", orderId)
      .eq("user_id", userId)
      .maybeSingle();
    existingReview = revData;
    selectedRating = existingReview?.rating || 0;
    currentComment = existingReview?.comment || "";
  } catch (e) {
    console.warn("⚠️ Error al cargar review:", e);
  }

  const hasReview = !!existingReview;
  const card = document.createElement("div");
  card.className = "rating-card-m3";

  const header = document.createElement("div");
  header.className = "rating-chips-wrap";

  const label = document.createElement("span");
  label.className = "rating-chips-label";
  label.textContent = "Tu pedido incluyó";
  header.appendChild(label);

  if (pedido.items) {
    pedido.items.forEach((item) => {
      const imgUrl = item.products?.image_url
        ? (item.products.image_url.startsWith("http") || item.products.image_url.startsWith("/"))
          ? item.products.image_url
          : `https://${item.products.image_url}`
        : null;
      const chip = document.createElement("span");
      chip.className = "rating-chip-m3";
      chip.innerHTML = `
        ${imgUrl ? `<img src="${imgUrl}" alt="" onerror="this.style.display='none'">` : ''}
        <span>${item.products?.name || "Café"} ×${item.quantity}</span>
      `;
      header.appendChild(chip);
    });
  }
  card.appendChild(header);

  if (hasReview) {
    if (currentComment) {
      const commentBox = document.createElement("p");
      commentBox.className = "rating-comment-box-m3";
      commentBox.textContent = currentComment;
      card.appendChild(commentBox);
    }

    const starsWrap = document.createElement("div");
    starsWrap.className = "rating-stars-m3";
    for (let i = 1; i <= 5; i++) {
      const star = document.createElement("span");
      star.textContent = "★";
      star.style.color = i <= selectedRating ? "#F9A825" : "#E0E0E0";
      starsWrap.appendChild(star);
    }
    card.appendChild(starsWrap);

    const saved = document.createElement("div");
    saved.className = "rating-saved-badge-m3";
    saved.innerHTML = '<span class="material-symbols-outlined">check_circle</span><span>Reseña enviada — gracias por tu opinión</span>';
    card.appendChild(saved);
  } else {
    const ta = document.createElement("textarea");
    ta.className = "rating-textarea-m3";
    ta.placeholder = "¿Qué te pareció tu pedido? Cuéntanos tu experiencia...";
    card.appendChild(ta);

    const starsWrap = document.createElement("div");
    starsWrap.className = "rating-stars-m3 interactive";

    for (let i = 1; i <= 5; i++) {
      const star = document.createElement("span");
      star.textContent = "★";
      star.className = "star";
      star.style.color = i <= selectedRating ? "#F9A825" : "#E0E0E0";
      star.dataset.value = String(i);
      starsWrap.appendChild(star);
    }
    card.appendChild(starsWrap);

    const btnSave = document.createElement("button");
    btnSave.type = "button";
    btnSave.className = "btn-send-review";
    btnSave.textContent = "Enviar reseña";

    const errorMsg = document.createElement("span");
    errorMsg.className = "rating-error-m3";

    card.appendChild(btnSave);
    card.appendChild(errorMsg);

    starsWrap.addEventListener("click", (e) => {
      const span = e.target.closest(".star");
      if (!span) return;
      const val = Number(span.dataset.value);
      if (!val) return;
      selectedRating = val;
      starsWrap.querySelectorAll(".star").forEach((s, idx) => {
        s.style.color = idx < val ? "#F9A825" : "#E0E0E0";
      });
      errorMsg.style.display = "none";
    });

    btnSave.addEventListener("click", async () => {
      if (!selectedRating || selectedRating < 1) {
        errorMsg.textContent = "Por favor selecciona al menos 1 estrella.";
        errorMsg.style.display = "block";
        return;
      }
      btnSave.disabled = true;
      btnSave.textContent = "Guardando...";

      const comment = ta.value.trim();
      try {
        const { error } = await sb().from("reviews").upsert({
          order_id: orderId,
          user_id: userId,
          rating: selectedRating,
          comment: comment
        }, { onConflict: "order_id, user_id" });

        if (error) throw error;

        if (comment) {
          const commentBox = document.createElement("p");
          commentBox.className = "rating-comment-box-m3";
          commentBox.textContent = comment;
          ta.replaceWith(commentBox);
        } else {
          ta.remove();
        }
        starsWrap.classList.remove("interactive");
        btnSave.remove();
        errorMsg.remove();

        const saved = document.createElement("div");
        saved.className = "rating-saved-badge-m3";
        saved.innerHTML = '<span class="material-symbols-outlined">check_circle</span><span>Reseña enviada — gracias por tu opinión</span>';
        card.appendChild(saved);
      } catch (err) {
        console.error("⚠️ Error al guardar review:", err);
        btnSave.disabled = false;
        btnSave.textContent = "Intentar de nuevo";
        errorMsg.textContent = "Error al guardar. Revisa tu conexión.";
        errorMsg.style.display = "block";
      }
    });
  }

  container.appendChild(card);
}

/* =========================
   SUPABASE READY
========================= */
function esperarSupabase() {
  return new Promise((resolve) => {
    if (window.supabaseClient) return resolve();
    const i = setInterval(() => {
      if (window.supabaseClient) { clearInterval(i); resolve(); }
  }, 50);
  });
}

/* =========================
   MOBILE SHEET CLOSE & CANCELACION CLIENTE
========================= */
function showCustomerToast(type, text) {
  const toast = $id("customer-toast");
  if (!toast) return;
  toast.textContent = text;
  toast.className = `customer-toast show ${type || ""}`;
  setTimeout(() => toast.classList.remove("show", "success", "error", "warn"), 3800);
}

function showCustomerConfirm(htmlText) {
  return new Promise((resolve) => {
    const snack = $id("customer-confirm-snackbar");
    const label = $id("customer-confirm-text");
    const btnOk = $id("btn-customer-confirm-ok");
    const btnCancel = $id("btn-customer-confirm-cancel");
    if (!snack || !label || !btnOk || !btnCancel) return resolve(false);

    label.innerHTML = htmlText;
    let resolved = false;

    const cleanup = (result) => {
      if (resolved) return;
      resolved = true;
      btnOk.removeEventListener("click", onConfirm);
      btnCancel.removeEventListener("click", onCancel);
      snack.classList.remove("active");
      setTimeout(() => snack.classList.add("hidden"), 220);
      resolve(result);
    };

    const onConfirm = (e) => {
      e.preventDefault();
      cleanup(true);
    };
    const onCancel = (e) => {
      e.preventDefault();
      cleanup(false);
    };

    btnOk.addEventListener("click", onConfirm);
    btnCancel.addEventListener("click", onCancel);

    snack.classList.remove("hidden");
    requestAnimationFrame(() => snack.classList.add("active"));
  });
}

async function handleCustomerCancelOrder(pedido) {
  if (!pedido || !currentCustomerId) return;
  const orderNum = normalizeOrderNumber(pedido.order_number);
  const isCash = isCashPayment(pedido.payment_method);

  const confirmMsg = isCash
    ? `¿Cancelar el <strong>Pedido #${orderNum}</strong>? Como el pago es en efectivo, pasará de inmediato a <strong>Cancelados</strong>.`
    : `¿Solicitar cancelación del <strong>Pedido #${orderNum}</strong>? Recibiremos el aviso para devolver tu depósito bancario (L ${Number(pedido.total || 0).toFixed(2)}) y luego pasará a <strong>Cancelados</strong>.`;

  const confirmed = await showCustomerConfirm(confirmMsg);
  if (!confirmed) return;

  const cancelBtn = $id("btn-cancel-customer-order");
  if (cancelBtn) cancelBtn.disabled = true;

  try {
    let mode = isCash ? "cancelled" : "refund_pending";
    const { data: rpcData, error: rpcErr } = await sb().rpc("customer_cancel_pending_order", {
      p_order_id: pedido.id
    });

    if (!rpcErr && rpcData?.mode) {
      mode = rpcData.mode;
    } else if (rpcErr) {
      const msg = String(rpcErr.message || "").toLowerCase();
      const missingRpc = rpcErr.code === "PGRST202" || rpcErr.code === "42883" || msg.includes("could not find the function");
      if (!missingRpc) throw rpcErr;

      // Fallback controlado si la migración RPC aún no ha sido aplicada
      if (isCash) {
        const { data: updRows, error: updErr } = await sb()
          .from("orders")
          .update({ status: "cancelled" })
          .eq("id", pedido.id)
          .eq("user_id", currentCustomerId)
          .in("status", ["pending", "confirmed"])
          .select("id");
        if (updErr || !updRows?.length) {
          throw updErr || new Error("No se pudo actualizar el pedido. Aplica la migración RPC en Supabase.");
        }
        mode = "cancelled";
      } else {
        const rawNotes = String(pedido.order_notes || "").trim();
        const nextNotes = rawNotes.includes("[CANCEL_REFUND_PENDING]")
          ? rawNotes
          : (rawNotes ? `${rawNotes}\n[CANCEL_REFUND_PENDING]` : "[CANCEL_REFUND_PENDING]");
        const { data: updRows, error: updErr } = await sb()
          .from("orders")
          .update({ order_notes: nextNotes })
          .eq("id", pedido.id)
          .eq("user_id", currentCustomerId)
          .in("status", ["pending", "confirmed"])
          .select("id");
        if (updErr || !updRows?.length) {
          throw updErr || new Error("No se pudo registrar la solicitud. Aplica la migración RPC en Supabase.");
        }
        mode = "refund_pending";
      }
    }

    await loadOrders(currentCustomerId);
    updateTabBadges();

    if (mode === "cancelled") {
      currentTab = "cancelled";
      syncTabNavUI();
      applyLocalFilters();
      closeOrderSheet();
      showCustomerToast("success", `Pedido #${orderNum} cancelado y movido a Cancelados`);
    } else {
      syncTabNavUI();
      applyLocalFilters();
      const sameIdx = filteredOrders.findIndex((o) => String(o.id) === String(pedido.id));
      if (sameIdx >= 0) {
        selectOrder(sameIdx);
      }
      showCustomerToast("warn", "Solicitud enviada. Cuando devolvamos tu depósito pasará a Cancelados.");
    }
  } catch (err) {
    console.error("❌ Error cancelando pedido:", err);
    showCustomerToast("error", err?.message || "No se pudo cancelar el pedido");
  } finally {
    if (cancelBtn) cancelBtn.disabled = false;
  }
}

function bindCustomerRealtime(userId) {
  if (customerRealtimeBound || !userId || typeof sb()?.channel !== "function") return;
  customerRealtimeBound = true;
  sb()
    .channel(`customer-orders-live-${userId}`)
    .on(
      "postgres_changes",
      { event: "UPDATE", schema: "public", table: "orders", filter: `user_id=eq.${userId}` },
      async () => {
        const openedId = currentDetailOrder?.id || null;
        await loadOrders(userId);
        updateTabBadges();
        const refreshed = openedId ? orders.find((o) => o.id === openedId) : null;
        if (refreshed && refreshed.status === "cancelled" && currentTab !== "cancelled") {
          currentTab = "cancelled";
          syncTabNavUI();
        }
        applyLocalFilters();
        if (openedId) {
          const idx = filteredOrders.findIndex((o) => o.id === openedId);
          if (idx >= 0) selectOrder(idx);
        }
      }
    )
    .subscribe();
}

function closeOrderSheet() {
  activeIndex = -1;
  currentDetailOrder = null;
  document.querySelectorAll(".order-card-item-stitch").forEach((c) => c.classList.remove("active"));
  document.body.classList.remove("detail-view-active");
  if (window.innerWidth > 768) {
    $id("order-detail")?.classList.add("hidden");
    $id("no-selection")?.classList.remove("hidden");
  } else {
    $id("no-selection")?.classList.add("hidden");
  }
  sessionStorage.removeItem("selectedOrderId");
}

$id("btn-cancel-customer-order")?.addEventListener("click", () => {
  if (currentDetailOrder) handleCustomerCancelOrder(currentDetailOrder);
});
$id("btn-back-to-list")?.addEventListener("click", closeOrderSheet);
$id("btn-close-order-sheet")?.addEventListener("click", closeOrderSheet);
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && document.body.classList.contains("detail-view-active")) {
    closeOrderSheet();
  }
});

