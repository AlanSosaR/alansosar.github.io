/* ============================================================
   ADMIN — PEDIDOS | CAFÉ CORTERO
   STITCH LOGIC (MAESTRO-DETALLE)
============================================================ */

import {
    getActiveAdminId,
    getUnseenOrderIds,
    syncUnseenOrders,
    markOrderSeen
} from "/js/core/order-review-badges.js";

console.log("🛠️ admin_pedidos.js — INIT STITCH");

(() => {
    const sb = window.supabaseClient;
    if (!sb) throw new Error("❌ Supabase no inicializado");

    let orders = [];
    let filtered = [];
    let selectedOrder = null;
    let currentPage = 1;
    const itemsPerPage = 8;
    let currentStatus = "pending";
    let searchFilter = "";

    // CONFIG DE ESTADOS (Sync con DB y UI)
    const STATUS_MAP = {
        'pending': { label: 'PENDIENTE', color: '#9E9E9E', icon: 'inventory_2' },
        'confirmed': { label: 'CONFIRMADO', color: '#1976D2', icon: 'verified' },
        'processing': { label: 'EN PREPARACIÓN', color: '#2E7D32', icon: 'mop' },
        'preparing': { label: 'EN PREPARACIÓN', color: '#F9A825', icon: 'mop' },
        'shipped': { label: 'ENVIADO', color: '#1976D2', icon: 'local_shipping' },
        'delivered': { label: 'ENTREGADO', color: '#2E7D32', icon: 'verified' },
        'cancelled': { label: 'CANCELADO', color: '#C62828', icon: 'cancel' }
    };

    function resolveImgUrl(url) {
        if (!url) return "/imagenes/no-image.png";
        if (url.startsWith("http://") || url.startsWith("https://") || url.startsWith("/")) return url;
        return `https://eaipcuvvddyrqkbmjmvw.supabase.co/storage/v1/object/public/product-images/${url}`;
    }

    function isMostradorOrder(o) {
        if (!o?.address_id) return true;
        const notes = String(o?.order_notes || "").toUpperCase();
        const email = String(o?.users?.email || "").trim().toLowerCase();
        if (notes.includes("[POS]") || notes.includes("[VENTA_RAPIDA]")) return true;
        if (email.startsWith("pos_") || email.includes("@pos.cafecortero.com")) return true;
        return false;
    }

    function isRefundPendingOrder(o) {
        if (!o) return false;
        const isPending = o.status === "pending" || o.status === "confirmed";
        return isPending && String(o.order_notes || "").toUpperCase().includes("[CANCEL_REFUND_PENDING]");
    }

    function cleanDisplayNotes(notes) {
        return String(notes || "")
            .replace(/\[(CANCEL_REFUND_PENDING|REFUND_COMPLETED|POS|VENTA_RAPIDA)\]/gi, "")
            .trim();
    }

    function updateRefundAlertBanner() {
        const banner = document.getElementById("admin-refund-alert-banner");
        const label = document.getElementById("admin-refund-alert-text");
        if (!banner || !label) return;
        const refundOrders = orders.filter(isRefundPendingOrder);
        if (refundOrders.length === 0) {
            banner.classList.add("hidden");
            return;
        }
        const n = refundOrders.length;
        label.textContent = n === 1
            ? `1 devolución pendiente por depósito bancario — Pedido #${refundOrders[0].order_number || ""}`
            : `${n} devoluciones pendientes por depósito bancario — Revisar y devolver dinero`;
        banner.classList.remove("hidden");
    }

    function formatOrderDateRow(iso) {
        if (!iso) return "—";
        const d = new Date(iso);
        if (Number.isNaN(d.getTime())) return "—";
        const datePart = d.toLocaleDateString("es-HN", {
            day: "2-digit",
            month: "short",
            year: "numeric"
        }).replace(/\s+de\s+/gi, " ").replace(/\./g, "");
        const timePart = d.toLocaleTimeString("es-HN", {
            hour: "2-digit",
            minute: "2-digit"
        });
        return `${datePart} · ${timePart}`;
    }

    function syncOrdersBottomNav(statusVal) {
        const mapped = statusVal === "confirmed" ? "pending" : (statusVal || "pending");
        document.querySelectorAll("#orders-bottom-nav .orders-nav-item").forEach(btn => {
            const on = btn.dataset.status === mapped;
            btn.classList.toggle("active", on);
            btn.setAttribute("aria-current", on ? "page" : "false");
        });
        document.querySelectorAll("#status-filter-pill .status-chip").forEach(c => {
            const on = c.dataset.status === mapped;
            c.classList.toggle("active", on);
            c.setAttribute("aria-selected", on ? "true" : "false");
        });
    }

    function matchesStatusBucket(o, bucket) {
        if (bucket === "pending") return o.status === "pending" || o.status === "confirmed";
        return o.status === bucket;
    }

    function updateOrdersNavBadges() {
        const unseenSet = getUnseenOrderIds(getActiveAdminId());
        const statuses = ["pending", "preparing", "shipped", "delivered", "cancelled"];
        const activeTotalBadges = new Set(["pending", "preparing", "shipped"]);
        const unseenCountsByStatus = {};

        statuses.forEach((st) => {
            const tabOrders = orders.filter(o => matchesStatusBucket(o, st));
            const unseenCount = tabOrders.filter(o => unseenSet.has(String(o.id))).length;
            unseenCountsByStatus[st] = unseenCount;

            const el = document.getElementById(`badge-status-${st}`);
            if (!el) return;

            if (unseenCount > 0) {
                el.textContent = unseenCount > 99 ? "99+" : String(unseenCount);
                el.classList.add("is-unseen");
                el.classList.remove("hidden");
            } else if (activeTotalBadges.has(st) && tabOrders.length > 0) {
                el.textContent = tabOrders.length > 99 ? "99+" : String(tabOrders.length);
                el.classList.remove("is-unseen");
                el.classList.remove("hidden");
            } else {
                el.textContent = "0";
                el.classList.remove("is-unseen");
                el.classList.add("hidden");
            }
        });

        document.querySelectorAll("#status-filter-pill .status-chip").forEach((chip) => {
            const st = chip.dataset.status;
            const unseenCount = unseenCountsByStatus[st] || 0;
            let chipBadge = chip.querySelector(".chip-unseen-badge");
            if (unseenCount > 0) {
                if (!chipBadge) {
                    chipBadge = document.createElement("span");
                    chipBadge.className = "chip-unseen-badge";
                    chip.appendChild(chipBadge);
                }
                chipBadge.textContent = unseenCount > 99 ? "99+" : String(unseenCount);
            } else if (chipBadge) {
                chipBadge.remove();
            }
        });
    }

    /* =========================
       INIT
    ========================= */
    document.addEventListener("DOMContentLoaded", init);

    async function init() {
        const user = JSON.parse(localStorage.getItem("cortero_user") || "null");
        if (!user || user.rol !== "admin") return;

        const qParam = new URLSearchParams(window.location.search).get("q");
        if (qParam) {
            searchFilter = qParam.trim().toLowerCase();
            const searchInput = document.getElementById("header-search-input");
            if (searchInput) searchInput.value = qParam.trim();
        }

        bindGlobalEvents();
        bindDetailActions();

        await loadOrders();
    }

    /* =========================
       EVENTS
    ========================= */
    function bindGlobalEvents() {
        // Escuchar eventos del header search/filter (inyectados por layout.js)
        document.addEventListener("order:filter", async (e) => {
            currentStatus = e.detail === "confirmed" ? "pending" : (e.detail || "pending");
            syncOrdersBottomNav(currentStatus);
            renderList();
        });

        document.addEventListener("order:search", (e) => {
            searchFilter = e.detail.toLowerCase();
            renderList();
        });

        document.querySelectorAll("#orders-bottom-nav .orders-nav-item").forEach(btn => {
            btn.addEventListener("click", () => {
                currentStatus = btn.dataset.status || "pending";
                syncOrdersBottomNav(currentStatus);
                renderList();
            });
        });

        document.addEventListener("header:ready", () => {
            if (searchFilter) {
                const searchInput = document.getElementById("header-search-input");
                if (searchInput && !searchInput.value) searchInput.value = searchFilter;
            }
            updateOrdersNavBadges();
        });

        document.addEventListener("orders:unseen-updated", () => {
            updateOrdersNavBadges();
            renderList(false);
        });

        document.addEventListener("orders:realtime-change", () => {
            loadOrders({ silent: true });
        });

        document.getElementById("admin-refund-alert-banner")?.addEventListener("click", () => {
            const target = orders.find(isRefundPendingOrder);
            if (!target) return;
            currentStatus = "pending";
            syncOrdersBottomNav("pending");
            renderList(true);
            selectOrder(target, { markSeen: false });
        });

        // Paginación (Funcional si existe)
        document.getElementById("list-prev")?.addEventListener("click", () => changePage(-1));
        document.getElementById("list-next")?.addEventListener("click", () => changePage(1));
    }

    function changePage(delta) {
        const totalPages = Math.ceil(filtered.length / itemsPerPage);
        const newPage = currentPage + delta;
        if (newPage >= 1 && newPage <= totalPages) {
            currentPage = newPage;
            renderList(false);
        }
    }

    function renderPageButtons() {
        const numbersDiv = document.getElementById("list-page-numbers");
        if (!numbersDiv) return;
        const totalPages = Math.ceil(filtered.length / itemsPerPage);
        numbersDiv.innerHTML = "";
        for (let i = 1; i <= totalPages; i++) {
            const btn = document.createElement("button");
            btn.className = `page-btn ${i === currentPage ? 'active' : ''}`;
            btn.textContent = i;
            btn.onclick = () => {
                currentPage = i;
                renderList(false);
                const list = document.getElementById("orders-list");
                if (list) list.scrollTop = 0;
            };
            numbersDiv.appendChild(btn);
        }
    }

    function bindDetailActions() {
        // Imprimir Factura
        document.getElementById("btnPrint")?.addEventListener("click", () => {
            if (!selectedOrder) return;
            sessionStorage.setItem("printOrderData", JSON.stringify(selectedOrder));
            window.open("/pages/admin/admin-factura-impresion.html", "_blank");
        });

        // Contactar Modal
        document.getElementById("btnContact")?.addEventListener("click", openContactModal);
        document.getElementById("btn-contact-order")?.addEventListener("click", openContactModal);
        document.getElementById("close-contact-modal")?.addEventListener("click", closeContactModal);
        document.getElementById("close-push-modal")?.addEventListener("click", closePushModal);
        document.getElementById("cancel-push")?.addEventListener("click", closePushModal);

        // Opciones de Contacto
        document.getElementById("opt-whatsapp")?.addEventListener("click", openWhatsAppModal);
        document.getElementById("opt-email")?.addEventListener("click", () => handleContactAction("email"));
        document.getElementById("opt-push")?.addEventListener("click", openPushModal);

        // Envío de Push
        document.getElementById("send-push")?.addEventListener("click", handleSendPush);

        // Envío de WhatsApp
        document.getElementById("send-whatsapp")?.addEventListener("click", handleSendWhatsApp);
        document.getElementById("close-whatsapp-modal")?.addEventListener("click", closeWhatsAppModal);
        document.getElementById("cancel-whatsapp")?.addEventListener("click", closeWhatsAppModal);

        // Volver / cerrar Bottom Sheet (Mobile & Scrim & Drag handle)
        document.getElementById("btn-back-to-list")?.addEventListener("click", backToList);
        document.getElementById("btn-close-order-sheet")?.addEventListener("click", backToList);
        document.getElementById("order-detail-scrim")?.addEventListener("click", backToList);

        const orderSheetHandle = document.querySelector("#order-detail .sheet-drag-handle");
        if (orderSheetHandle) {
            let startY = 0;
            let tracking = false;
            orderSheetHandle.addEventListener("click", backToList);
            orderSheetHandle.addEventListener("touchstart", (e) => {
                if (e.touches.length !== 1) return;
                startY = e.touches[0].clientY;
                tracking = true;
            }, { passive: true });
            orderSheetHandle.addEventListener("touchmove", (e) => {
                if (!tracking || e.touches.length !== 1) return;
                if (e.touches[0].clientY - startY > 64) {
                    tracking = false;
                    backToList();
                }
            }, { passive: true });
        }

        // Botones de cambio de estado en el footer
        document.querySelectorAll(".status-btn").forEach(btn => {
            btn.addEventListener("click", (e) => {
                // currentTarget siempre es el botón con data-status,
                // aunque el clic venga de un texto o icono interno
                const newStatus = e.currentTarget.dataset.status;
                if (selectedOrder && newStatus) {
                    confirmStatusChange(newStatus);
                }
            });
        });
    }

    /* =========================
       CONTACT MODAL LOGIC
    ========================= */
    function openContactModal() {
        if (!selectedOrder) return;
        const name = selectedOrder.users?.name || selectedOrder.address?.full_name || "Cliente";
        const modal = document.getElementById("modal-contact");
        const nameSpan = document.getElementById("contact-user-name");
        
        if (nameSpan) nameSpan.textContent = name;
        
        modal.classList.remove("hidden");
        requestAnimationFrame(() => {
            requestAnimationFrame(() => {
                modal.classList.add("active");
            });
        });
    }

    function closeContactModal() {
        const modal = document.getElementById("modal-contact");
        modal.classList.remove("active");
        setTimeout(() => modal.classList.add("hidden"), 300);
    }

    function openPushModal() {
        closeContactModal();
        const modal = document.getElementById("modal-push");
        modal.classList.remove("hidden");
        requestAnimationFrame(() => {
            requestAnimationFrame(() => {
                modal.classList.add("active");
            });
        });
    }

    function closePushModal() {
        const modal = document.getElementById("modal-push");
        modal.classList.remove("active");
        setTimeout(() => modal.classList.add("hidden"), 300);
    }

    function handleContactAction(type) {
        if (!selectedOrder) return;
        const email = selectedOrder.users?.email || "";

        if (type === "email") {
            if (!email) return showSnack("error", "No hay email registrado");
            window.location.href = `mailto:${email}`;
        }
        closeContactModal();
    }

    /* =========================
       WHATSAPP MODAL LOGIC
    ========================= */
    function openWhatsAppModal() {
        if (!selectedOrder) return;
        const phone = selectedOrder.address?.phone || "";
        if (!phone) return showSnack("error", "No hay teléfono registrado");

        const name = selectedOrder.users?.name || selectedOrder.address?.full_name || "Cliente";
        document.getElementById("whatsapp-user-name").textContent = name;
        document.getElementById("whatsapp-user-phone").textContent = phone;
        document.getElementById("whatsapp-message").value = "";

        closeContactModal();
        const modal = document.getElementById("modal-whatsapp");
        modal.classList.remove("hidden");
        requestAnimationFrame(() => {
            requestAnimationFrame(() => {
                modal.classList.add("active");
                document.getElementById("whatsapp-message").focus();
            });
        });
    }

    function closeWhatsAppModal() {
        const modal = document.getElementById("modal-whatsapp");
        modal.classList.remove("active");
        setTimeout(() => modal.classList.add("hidden"), 300);
    }

    async function handleSendWhatsApp() {
        if (!selectedOrder) return;
        const phone = selectedOrder.address?.phone || "";
        const message = document.getElementById("whatsapp-message").value.trim();
        if (!message) return showSnack("error", "Escribe un mensaje");

        try {
            const cleanPhone = phone.replace(/\D/g, "");
            const hasCountryCode = phone.trim().startsWith("+");
            const fullNumber = hasCountryCode ? cleanPhone : `504${cleanPhone}`;
            const waApi = "https://cafe-cortero.vercel.app/api/wa-proxy";
            const waKey = "429683C4C977415CAAFCCE10F7D57E11";

            const res = await fetch(`${waApi}/message/sendText/CafeCortero`, {
                method: "POST",
                headers: { "Content-Type": "application/json", apikey: waKey },
                body: JSON.stringify({ number: fullNumber, text: message })
            });

            if (!res.ok) throw new Error("HTTP " + res.status);

            showSnack("success", "WhatsApp enviado");
            closeWhatsAppModal();
        } catch (err) {
            console.error("❌ Error al enviar WhatsApp:", err);
            showSnack("error", "Error al enviar WhatsApp");
        }
    }

    async function handleSendPush() {
        if (!selectedOrder || !selectedOrder.user_id) {
            showSnack("error", "Usuario no identificado");
            return;
        }

        const title = document.getElementById("push-title").value.trim();
        const message = document.getElementById("push-message").value.trim();

        if (!title || !message) {
            showSnack("error", "Título y mensaje requeridos");
            return;
        }

        try {
            const { error } = await sb.from("notifications").insert({
                user_id: selectedOrder.user_id,
                title,
                message,
                type: "admin_alert",
                is_read: false,
                metadata: { order_id: selectedOrder.id }
            });

            if (error) throw error;

            showSnack("success", "Notificación enviada");
            closePushModal();
            // Limpiar campos
            document.getElementById("push-title").value = "";
            document.getElementById("push-message").value = "";
            
        } catch (err) {
            showSnack("error", "Error al enviar notificación");
        }
    }

    /* =========================
       LOAD DATA
    ========================= */
    async function loadOrders({ silent = false } = {}) {
        const container = document.getElementById("orders-list");
        if (container && !silent) container.innerHTML = '<div class="loading-state">Cargando...</div>';

        try {
            const { data, error } = await sb
                .from("orders")
                .select(`
                    *,
                    users ( name, email, phone, rol ),
                    address:addresses ( * ),
                    items:order_items ( *, products ( * ) ),
                    receipt:payment_receipts ( * )
                `)
                .order("created_at", { ascending: false });

            if (error) throw error;

            orders = data || [];
            window.__adminOrders = orders;
            window.__selectAdminOrder = selectOrder;
            await syncUnseenOrders(sb, getActiveAdminId());
            updateOrdersNavBadges();
            updateRefundAlertBanner();

            const preselectedId = !silent ? new URLSearchParams(window.location.search).get("id") : null;
            const targetOrder = preselectedId ? orders.find(o => String(o.id) === String(preselectedId)) : null;

            if (targetOrder) {
                currentStatus = targetOrder.status === "confirmed" ? "pending" : (targetOrder.status || "pending");
                syncOrdersBottomNav(currentStatus);
                renderList(true);
                selectOrder(targetOrder, { markSeen: false });
            } else {
                renderList(!silent);

                if (silent && selectedOrder) {
                    const updatedSel = orders.find(o => o.id === selectedOrder.id);
                    if (updatedSel) selectedOrder = updatedSel;
                }
            }

        } catch (err) {
            console.error("Error cargando pedidos:", err);
            showSnack("error", "Error al cargar pedidos");
        }
    }

    /* =========================
       RENDER LIST (SIDEBAR)
    ========================= */
    function renderList(resetPage = true) {
        const container = document.getElementById("orders-list");
        const countBadge = document.getElementById("orders-count-stitch");
        const tpl = document.getElementById("tpl-order-card");
        const layoutEl = document.querySelector(".orders-layout-stitch");
        
        if (!container || !tpl) return;
        if (resetPage) currentPage = 1;

        // Filtrar localmente
        filtered = orders.filter(o => {
            const matchStatus = currentStatus === "all"
                || (currentStatus === "pending"
                    ? (o.status === "pending" || o.status === "confirmed")
                    : o.status === currentStatus);
            const matchSearch = !searchFilter || 
                String(o.order_number).includes(searchFilter) || 
                (o.users?.name || "").toLowerCase().includes(searchFilter) ||
                (o.address?.full_name || "").toLowerCase().includes(searchFilter);
            return matchStatus && matchSearch;
        });

        if (countBadge) countBadge.textContent = filtered.length;

        container.innerHTML = "";

        if (filtered.length === 0) {
            layoutEl?.classList.add("is-empty-list");
            const isPending = currentStatus === "pending";
            const emptyTitle = searchFilter ? "Sin resultados" : (isPending ? "Todo al día" : "Sin pedidos");
            const emptySubtitle = searchFilter
                ? "No encontramos pedidos que coincidan con la búsqueda."
                : (isPending 
                    ? "No tienes pedidos pendientes.<br>Cuando entre uno nuevo aparecerá aquí."
                    : "No tienes pedidos en esta sección.");
            const actionBtn = isPending
                ? '<button type="button" class="btn-orders-empty-action" id="btn-empty-view-delivered">Ver entregados</button>'
                : '<button type="button" class="btn-orders-empty-action" id="btn-empty-view-pending">Ver pendientes</button>';

            container.innerHTML = `
                <div class="orders-empty-state-m3">
                    <div class="orders-empty-icon-wrapper">
                        <svg class="orders-empty-cube-svg" width="48" height="48" viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg">
                            <path d="M24 7L38 15V31L24 39L10 31V15L24 7Z" stroke="#377b4c" stroke-width="2.6" stroke-linejoin="round"/>
                            <path d="M24 7V23M24 23L10 15M24 23L38 15" stroke="#377b4c" stroke-width="2.6" stroke-linejoin="round"/>
                            <path d="M24 23V39" stroke="#377b4c" stroke-width="2.6" stroke-linejoin="round"/>
                            <circle cx="36" cy="12" r="8" fill="#377b4c"/>
                            <path d="M33 12L35.2 14.2L39 10.5" stroke="#FFFFFF" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
                        </svg>
                    </div>
                    <h3 class="orders-empty-title">${emptyTitle}</h3>
                    <p class="orders-empty-desc">${emptySubtitle}</p>
                    ${actionBtn}
                </div>
            `;

            const btnDelivered = container.querySelector("#btn-empty-view-delivered");
            if (btnDelivered) {
                btnDelivered.addEventListener("click", () => {
                    currentStatus = "delivered";
                    syncOrdersBottomNav("delivered");
                    renderList();
                });
            }
            const btnPending = container.querySelector("#btn-empty-view-pending");
            if (btnPending) {
                btnPending.addEventListener("click", () => {
                    currentStatus = "pending";
                    syncOrdersBottomNav("pending");
                    renderList();
                });
            }

            if (resetPage) showNoSelection();
            document.getElementById("no-selection")?.classList.add("hidden");
            document.getElementById("order-detail")?.classList.add("hidden");
            return;
        }

        layoutEl?.classList.remove("is-empty-list");
        const orderDetailEl = document.getElementById("order-detail");
        if (!selectedOrder || !filtered.some(o => o.id === selectedOrder.id) || orderDetailEl?.classList.contains("hidden")) {
            selectedOrder = null;
            document.body.classList.remove("detail-view-active");
            showNoSelection();
        }

        const unseenSet = getUnseenOrderIds(getActiveAdminId());

        filtered.forEach(o => {
            const clone = tpl.content.cloneNode(true);
            const wrap = clone.querySelector(".order-swipe-wrap");
            const card = clone.querySelector(".order-card-item-stitch");
            if (card) card.dataset.orderId = String(o.id);
            const thumbnail = card.querySelector(".order-row-icon");
            const coffee = o.items?.find(({ products }) => products?.image_url
                && (products.category || "").trim().toLowerCase() !== "servicios"
                && Number(products.stock ?? 0) < 900000)?.products;
            if (coffee && thumbnail) {
                const photo = document.createElement("img");
                photo.className = "order-row-photo";
                photo.alt = "";
                photo.loading = "lazy";
                photo.addEventListener("load", () => thumbnail.querySelector(".material-symbols-outlined")?.remove(), { once: true });
                photo.addEventListener("error", () => photo.remove(), { once: true });
                photo.src = resolveImgUrl(coffee.image_url);
                thumbnail.appendChild(photo);
            }

            if (unseenSet.has(String(o.id))) {
                card?.classList.add("order-unseen");
                if (thumbnail) {
                    const unseenDot = document.createElement("span");
                    unseenDot.className = "order-unseen-dot";
                    unseenDot.setAttribute("aria-label", "Sin revisar");
                    thumbnail.appendChild(unseenDot);
                }
            }
            
            const mostrador = isMostradorOrder(o);
            card.querySelector(".card-order-number").textContent = `${mostrador ? "Venta" : "Pedido"} #${o.order_number}`;
            card.querySelector(".card-user-name").textContent = o.users?.name || o.address?.full_name || "Cliente";
            card.querySelector(".card-date").textContent = formatOrderDateRow(o.created_at);
            card.querySelector(".card-total").textContent = `L ${Number(o.total).toLocaleString('es-HN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

            const originEl = card.querySelector(".card-origin-badge");
            if (originEl) {
                originEl.textContent = mostrador ? "MOSTRADOR" : "WEB";
                originEl.classList.add(mostrador ? "origin-mostrador" : "origin-web");
            }

            const refundPending = isRefundPendingOrder(o);
            card.classList.toggle("has-refund-pending", refundPending);
            const refundPill = card.querySelector(".card-refund-pill");
            if (refundPill) {
                refundPill.classList.toggle("hidden", !refundPending);
            }

            const statusLabel = card.querySelector(".card-status-label");
            if (statusLabel) {
                const statusConfig = STATUS_MAP[o.status] || STATUS_MAP.pending;
                statusLabel.textContent = statusConfig.label;
                statusLabel.style.color = statusConfig.color;
            }

            const dot = card.querySelector(".card-status-dot");
            if (dot) {
                const statusConfig = STATUS_MAP[o.status] || STATUS_MAP.pending;
                dot.style.backgroundColor = statusConfig.color;
            }

            if (selectedOrder && selectedOrder.id === o.id) {
                card.classList.add("active");
            }

            let didSwipe = false;
            if (wrap && card) {
                attachOrderSwipeToDelete(wrap, card, o, () => { didSwipe = true; }, () => { didSwipe = false; });
            }

            card.onclick = () => {
                if (didSwipe) {
                    didSwipe = false;
                    return;
                }
                selectOrder(o, { markSeen: true });
            };
            container.appendChild(clone);
        });
    }

    function showConfirmDeleteOrder(order) {
        return new Promise((resolve) => {
            document.querySelector(".order-confirm-snackbar")?.remove();
            const snack = document.createElement("div");
            snack.className = "order-confirm-snackbar";
            snack.setAttribute("role", "alertdialog");
            snack.innerHTML = `
                <span class="order-confirm-snackbar-text">¿Eliminar el <strong>Pedido #${order.order_number}</strong> de todo el sistema?</span>
                <div class="order-confirm-snackbar-actions">
                    <button type="button" class="order-confirm-btn-cancel">Cancelar</button>
                    <button type="button" class="order-confirm-btn-delete">Eliminar</button>
                </div>
            `;
            document.body.appendChild(snack);
            requestAnimationFrame(() => snack.classList.add("show"));

            const cleanup = (result) => {
                snack.classList.remove("show");
                setTimeout(() => snack.remove(), 200);
                resolve(result);
            };

            snack.querySelector(".order-confirm-btn-cancel")?.addEventListener("click", () => cleanup(false));
            snack.querySelector(".order-confirm-btn-delete")?.addEventListener("click", () => cleanup(true));
        });
    }

    async function deleteOrderCascade(order) {
        const { error: rpcErr } = await sb.rpc("delete_order_cascade", { p_order_id: order.id });
        if (!rpcErr) return true;

        const msg = String(rpcErr?.message || "").toLowerCase();
        const isMissingFn = rpcErr?.code === "PGRST202" || rpcErr?.code === "42883" || msg.includes("could not find the function");
        if (!isMissingFn) {
            throw rpcErr;
        }

        // Fallback si el RPC aún no se ha aplicado en BD
        await sb.from("order_items").delete().eq("order_id", order.id);
        await sb.from("payment_receipts").delete().eq("order_id", order.id);
        await sb.from("reviews").delete().eq("order_id", order.id);
        await sb.from("finanzas_movimientos").delete().eq("order_id", order.id);
        const { error: delErr } = await sb.from("orders").delete().eq("id", order.id);
        if (delErr) throw delErr;
        return true;
    }

    function attachOrderSwipeToDelete(wrap, card, order, onSwipeStart, onSwipeReset) {
        let startX = 0;
        let startY = 0;
        let lastDx = 0;
        let activePointerId = null;
        let locked = false;
        let aborted = false;

        card.addEventListener("pointerdown", (e) => {
            if (e.button !== 0 && e.pointerType === "mouse") return;
            activePointerId = e.pointerId;
            startX = e.clientX;
            startY = e.clientY;
            lastDx = 0;
            locked = false;
            aborted = false;
            onSwipeReset();
        });

        card.addEventListener("pointermove", (e) => {
            if (e.pointerId !== activePointerId || aborted) return;
            const dx = e.clientX - startX;
            const dy = e.clientY - startY;

            if (!locked) {
                if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) {
                    aborted = true;
                    return;
                }
                if (dx > 12 && Math.abs(dx) > Math.abs(dy)) {
                    locked = true;
                    onSwipeStart();
                    wrap.classList.add("swiping");
                    try { card.setPointerCapture(e.pointerId); } catch (_) {}
                } else {
                    return;
                }
            }

            const maxSlide = Math.max(120, wrap.offsetWidth * 0.65);
            lastDx = Math.max(0, Math.min(dx, maxSlide));
            card.style.transform = `translateX(${lastDx}px)`;
        });

        const finishSwipe = async (e) => {
            if (e.pointerId !== activePointerId) return;
            activePointerId = null;
            wrap.classList.remove("swiping");
            if (!locked) return;

            const threshold = Math.min(105, Math.max(76, wrap.offsetWidth * 0.28));
            if (lastDx >= threshold) {
                card.style.transform = "translateX(96px)";
                const confirmed = await showConfirmDeleteOrder(order);
                if (!confirmed) {
                    card.style.transform = "";
                    setTimeout(onSwipeReset, 50);
                    return;
                }

                try {
                    card.style.transform = "translateX(100%)";
                    await deleteOrderCascade(order);
                    orders = orders.filter(item => item.id !== order.id);
                    if (selectedOrder && selectedOrder.id === order.id) {
                        selectedOrder = null;
                        closeMobileDetailSheet();
                        showNoSelection();
                    }
                    updateOrdersNavBadges();
                    renderList(false);
                    showSnack("success", `Pedido #${order.order_number} eliminado`);
                } catch (err) {
                    console.error("Error al eliminar pedido:", err);
                    card.style.transform = "";
                    showSnack("error", "No se pudo eliminar el pedido");
                }
            } else {
                card.style.transform = "";
            }
            setTimeout(onSwipeReset, 50);
        };

        card.addEventListener("pointerup", finishSwipe);
        card.addEventListener("pointercancel", finishSwipe);
    }

    /* =========================
       SELECT & RENDER DETAIL
    ========================= */
    function selectOrder(order, { markSeen = true } = {}) {
        selectedOrder = order;
        if (markSeen && order?.id) {
            markOrderSeen(sb, getActiveAdminId(), order.id);
            const matchedCard = document.querySelector(`.order-card-item-stitch[data-order-id="${CSS.escape(String(order.id))}"]`);
            if (matchedCard) {
                matchedCard.classList.remove("order-unseen");
                matchedCard.querySelector(".order-unseen-dot")?.remove();
            }
        }

        const detailEl = document.getElementById("order-detail");
        const contentEl = document.getElementById("order-detail-content");
        const noSelEl = document.getElementById("no-selection");
        const scrimEl = document.getElementById("order-detail-scrim");

        detailEl?.classList.remove("hidden");
        contentEl?.classList.remove("hidden");
        noSelEl?.classList.add("hidden");

        // UI de lista
        document.querySelectorAll(".order-card-item-stitch").forEach(c => c.classList.remove("active"));
        if (order?.id) {
            const activeCard = document.querySelector(`.order-card-item-stitch[data-order-id="${CSS.escape(String(order.id))}"]`);
            activeCard?.classList.add("active");
        }

        renderDetail(order);

        if (window.innerWidth <= 1024) {
            if (scrimEl) {
                scrimEl.classList.remove("hidden");
                requestAnimationFrame(() => scrimEl.classList.add("sheet-open"));
            }
            document.body.style.overflow = "hidden";
            requestAnimationFrame(() => document.body.classList.add("detail-view-active"));
        } else {
            document.body.classList.add("detail-view-active");
            // window.scrollTo desactivado para evitar saltos
        }
    }

    function backToList() {
        document.body.classList.remove("detail-view-active");
        document.body.style.overflow = "";
        const scrimEl = document.getElementById("order-detail-scrim");
        if (scrimEl) {
            scrimEl.classList.remove("sheet-open");
            setTimeout(() => {
                if (!document.body.classList.contains("detail-view-active")) {
                    scrimEl.classList.add("hidden");
                }
            }, 260);
        }
        selectedOrder = null;
        document.querySelectorAll(".order-card-item-stitch.active").forEach(c => c.classList.remove("active"));
    }

    async function renderDetail(o) {
        const u = o.users || {};
        const a = o.address || {};
        const isPOS = !o.address_id || isMostradorOrder(o);
        const notesStr = String(o.order_notes || "");
        const customerRaw = u.name || a.full_name || "Consumidor final";
        const isVentaRapida = notesStr.includes("[VENTA_RAPIDA]") ||
                              u.rol === "admin" ||
                              customerRaw.toLowerCase().includes("venta rápida") ||
                              customerRaw.toLowerCase().includes("venta rapida");

        // Cabecera unificada
        const titleText = (isPOS || isVentaRapida) ? "Detalle de venta" : "Detalle del pedido";
        const orderIdEl = document.getElementById("order-id-display");
        if (orderIdEl) orderIdEl.textContent = titleText;

        const badge = document.getElementById("order-status-badge");
        const config = STATUS_MAP[o.status] || STATUS_MAP.pending;
        if (badge) {
            badge.textContent = (config.label || o.status).toUpperCase();
            badge.className = `status-badge-stitch ${o.status || 'pending'}`;
            badge.style.backgroundColor = "";
        }

        const adminUser = JSON.parse(localStorage.getItem("cortero_user") || "{}");
        const cleanOrderUserName = customerRaw.replace(/\s*\(Venta\s+r[aá]pida\)/i, "").trim();

        const setTxt = (id, txt) => {
            const el = document.getElementById(id);
            if (el) el.textContent = txt;
        };

        // Documento / Número
        setTxt("invoiceDocType", (isPOS || isVentaRapida) ? "Venta" : "Pedido");
        setTxt("numeroPedido", o.order_number || "—");

        // Bloque Cliente
        setTxt("lblCliente", isVentaRapida ? "VENTA EN LOCAL" : "Cliente");
        setTxt("nombreCliente", isVentaRapida ? "VENTA EN MOSTRADOR" : customerRaw);

        const emailRow = document.getElementById("f-customer-email-row");
        if (emailRow) {
            if (!isVentaRapida && u.email && !u.email.includes("@pos.cafecortero.com")) {
                emailRow.classList.remove("hidden");
                emailRow.style.display = "flex";
                setTxt("correoCliente", u.email);
            } else {
                emailRow.classList.add("hidden");
                emailRow.style.display = "none";
            }
        }

        const phoneRow = document.getElementById("f-customer-phone-row");
        if (phoneRow) {
            const phoneVal = a.phone || u.phone;
            if (!isVentaRapida && phoneVal) {
                phoneRow.classList.remove("hidden");
                phoneRow.style.display = "flex";
                setTxt("telefonoCliente", phoneVal);
            } else {
                phoneRow.classList.add("hidden");
                phoneRow.style.display = "none";
            }
        }

        const direccionClienteEl = document.getElementById("direccionCliente");
        if (direccionClienteEl) {
            if (isVentaRapida) {
                const adminName = o._posCreatorName || (u.rol === "admin" ? cleanOrderUserName : null) || adminUser.name || "Administrador";
                direccionClienteEl.textContent = `POR: ${adminName}`;
            } else {
                const addrParts = [a.street, a.city, a.state, a.country].filter(Boolean);
                direccionClienteEl.textContent = addrParts.join(", ") || "Recogido en local";
            }
        }

        // Bloque Emisión / Tipo de pedido
        if (o.created_at) {
            const d = new Date(o.created_at);
            const fechaStr = d.toLocaleDateString("es-HN", {
                day: "2-digit", month: "2-digit", year: "numeric"
            });
            const horaStr = d.toLocaleTimeString("es-HN", {
                hour: "2-digit", minute: "2-digit"
            });
            setTxt("order-date-display", `${fechaStr} • ${horaStr}`);
            setTxt("fechaPedido", fechaStr);
            setTxt("horaPedido", horaStr);
        } else {
            setTxt("order-date-display", "—");
            setTxt("fechaPedido", "—");
            setTxt("horaPedido", "—");
        }

        const statusBlock = document.querySelector(".status-block");
        const payIcon = document.getElementById("f-pay-icon");
        if (statusBlock) {
            if (isVentaRapida) {
                statusBlock.style.display = "none";
            } else {
                statusBlock.style.display = "";
                setTxt("f-pay-title", isPOS ? "Venta en local" : "Pedido Web");
                const paySub = document.getElementById("f-pay-subtitle");
                if (paySub) {
                    paySub.textContent = "";
                    paySub.style.display = "none";
                }
                if (payIcon) {
                    const innerIcon = isPOS
                        ? '<span class="material-symbols-outlined" style="position:relative;z-index:1;font-size:20px;color:#377b4c;font-variation-settings:\'FILL\' 1;">point_of_sale</span>'
                        : '<span class="material-symbols-outlined" style="position:relative;z-index:1;font-size:20px;color:#377b4c;">language</span>';
                    payIcon.innerHTML = `
                        <svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg" style="position:absolute;inset:0;width:100%;height:100%;">
                            <path fill="#E4F0E7" d="M50 3 C59 3 63 11 71 13 C79 15 88 12 92 20 C96 28 90 36 92 44 C94 52 99 60 95 68 C91 76 82 76 76 83 C70 90 68 97 59 97 C50 97 45 91 37 93 C29 95 21 93 16 85 C11 77 14 69 9 62 C4 55 2 46 6 38 C10 30 19 29 24 22 C29 15 32 6 41 4 C44 3.3 47 3 50 3 Z" />
                        </svg>
                        ${innerIcon}
                    `;
                }
            }
        }

        const estadoContainer = document.getElementById("estado-pildora-container");
        if (estadoContainer) estadoContainer.innerHTML = "";

        // Tabla de Productos
        const listaProdEl = document.getElementById("listaProductos");
        let subtotal = 0;
        if (listaProdEl) {
            if (o.items && o.items.length > 0) {
                listaProdEl.innerHTML = o.items.map(it => {
                    const prod = it.products || {};
                    const lineTotal = (Number(it.quantity) || 0) * (Number(it.price) || 0);
                    subtotal += lineTotal;
                    const imgSrc = resolveImgUrl(prod.image_url);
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
                listaProdEl.innerHTML = `<tr><td colspan="3" style="text-align:center;padding:24px;color:#888;">No hay productos registrados en este pedido.</td></tr>`;
            }
        }

        // Totales
        const finalTotal = parseFloat(o.total || subtotal);
        setTxt("f-gravado", `L ${subtotal.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`);
        setTxt("f-isv", `L ${(subtotal * 0.15).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`);
        setTxt("f-envio", isPOS ? "L 0.00" : (subtotal >= 150 ? "Gratis" : "L 60.00"));
        setTxt("totalPedido", finalTotal.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }));

        const totalDescuento = Number(o.discount || o.discount_amount || 0);
        const fDescuentoRow = document.getElementById("f-descuento-row");
        if (totalDescuento > 0 && fDescuentoRow) {
            fDescuentoRow.style.display = "flex";
            setTxt("f-descuento", `-L ${totalDescuento.toFixed(2)}`);
        } else if (fDescuentoRow) {
            fDescuentoRow.style.display = "none";
        }

        // Método de pago, Notas y Atendido por
        const applyPaymentAndAttendant = (posPaymentMethod, posCreatorName) => {
            const isCash = o.payment_method === "cash_on_delivery" ||
                           o.payment_method === "cash" ||
                           o.payment_method === "Pago en mano" ||
                           o.payment_method === "Contra Entrega" ||
                           posPaymentMethod === "Efectivo";

            setTxt("metodoPagoTexto", isCash
                ? (isPOS ? "Efectivo (Pagado en caja)" : "Pago en efectivo al recibir")
                : "Transferencia bancaria");
            const payMethodIcon = document.getElementById("metodoPagoIcon");
            if (payMethodIcon) {
                payMethodIcon.innerHTML = isCash
                    ? (isPOS
                        ? `<span class="material-symbols-outlined" style="color:#377b4c;font-size:24px;font-variation-settings:'FILL' 1;">payments</span>`
                        : `<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="#377b4c" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                            <rect x="6" y="3" width="14" height="8" rx="1.5" />
                            <circle cx="13" cy="7" r="1.5" />
                            <path d="M3 14h3.5l2.5 2h5.5a1.5 1.5 0 0 1 0 3H9.5L6 17.5H3z" />
                            <path d="M6 14v5" />
                          </svg>`)
                    : `<span class="material-symbols-outlined" style="color:#377b4c;font-size:26px;">account_balance</span>`;
            }

            const atendidoEl = document.getElementById("atendidoPorTexto");
            if (atendidoEl) {
                const resolvedAdmin = posCreatorName || (u.rol === "admin" ? cleanOrderUserName : null) || adminUser.name || "Administrador";
                if (isPOS) {
                    atendidoEl.style.display = "block";
                    atendidoEl.innerHTML = "";
                    const lblSpan = document.createElement("span");
                    lblSpan.style.color = "#377b4c";
                    lblSpan.style.fontWeight = "600";
                    lblSpan.textContent = "Atendido por: ";
                    atendidoEl.appendChild(lblSpan);
                    atendidoEl.appendChild(document.createTextNode(resolvedAdmin));
                } else {
                    atendidoEl.style.display = "none";
                }
            }

            const preview = document.getElementById("previewComprobanteRecibo");
            const img = document.getElementById("imgComprobanteRecibo");
            const receiptLink = document.getElementById("payment-receipt-link");
            const receiptList = Array.isArray(o.payment_receipts)
                ? o.payment_receipts
                : (Array.isArray(o.receipt) ? o.receipt : (o.receipt ? [o.receipt] : []));
            const hasReceiptFile = receiptList.length > 0 && Boolean(receiptList[0]?.file_url);

            if (preview && img) {
                if (hasReceiptFile && !isCash) {
                    preview.classList.remove("hidden");
                    preview.style.display = "block";
                    img.style.display = "block";
                    img.src = receiptList[0].file_url;
                    img.onclick = () => window.open(receiptList[0].file_url, "_blank");
                    if (receiptLink) receiptLink.href = receiptList[0].file_url;
                } else {
                    preview.classList.add("hidden");
                    preview.style.display = "none";
                }
            }
        };

        const notasOrdenTexto = document.getElementById("notasOrdenTexto");
        if (notasOrdenTexto) {
            const cleanNotes = cleanDisplayNotes(o.order_notes);
            if (cleanNotes) {
                notasOrdenTexto.textContent = `Nota: ${cleanNotes}`;
                notasOrdenTexto.style.display = "block";
            } else {
                notasOrdenTexto.style.display = "none";
            }
        }

        const refundPending = isRefundPendingOrder(o);
        const refundDetailBanner = document.getElementById("admin-refund-detail-banner");
        const refundDetailText = document.getElementById("admin-refund-detail-text");
        if (refundDetailBanner) {
            refundDetailBanner.classList.toggle("hidden", !refundPending);
            if (refundPending && refundDetailText) {
                refundDetailText.textContent = `El cliente solicitó cancelar este pedido pagado por depósito bancario (L ${Number(o.total || 0).toFixed(2)}). Devuelve el dinero y confirma abajo para pasarlo a Cancelados.`;
            }
        }

        applyPaymentAndAttendant(o._posPaymentMethod || null, o._posCreatorName || null);

        // Footer Buttons de actualización de estado
        const statusFooter = document.getElementById("status-actions-footer");
        const btnPending = document.getElementById("btn-st-pending");
        const btnPreparing = document.getElementById("btn-st-preparing");
        const btnShipped = document.getElementById("btn-st-shipped");
        const btnDelivered = document.getElementById("btn-st-delivered");
        const btnCancelled = document.getElementById("btn-st-cancelled");
        const btnCancelledLabel = btnCancelled?.querySelector("span:last-child");

        [btnPending, btnPreparing, btnShipped, btnDelivered, btnCancelled].forEach(b => b?.classList.add("hidden"));

        if (refundPending) {
            btnCancelled?.classList.remove("hidden");
            if (btnCancelledLabel) btnCancelledLabel.textContent = "Confirmar devolución y cancelar";
        } else {
            if (btnCancelledLabel) btnCancelledLabel.textContent = "Anular";
            if (o.status === "pending" || o.status === "confirmed") {
                btnPreparing?.classList.remove("hidden");
                btnCancelled?.classList.remove("hidden");
            } else if (o.status === "preparing") {
                btnShipped?.classList.remove("hidden");
                btnCancelled?.classList.remove("hidden");
            } else if (o.status === "shipped") {
                btnDelivered?.classList.remove("hidden");
                btnCancelled?.classList.remove("hidden");
            } else if (o.status === "cancelled") {
                btnPending?.classList.remove("hidden");
            }
        }

        const anyVisibleAction = [btnPending, btnPreparing, btnShipped, btnDelivered, btnCancelled]
            .some(b => b && !b.classList.contains("hidden"));
        if (statusFooter) {
            statusFooter.classList.toggle("hidden", !anyVisibleAction);
        }

        document.querySelectorAll(".status-btn").forEach(btn => {
            btn.classList.toggle("active", btn.dataset.status === o.status);
        });

        // Enriquecer con finanzas_movimientos en pedidos POS (sin bloquear apertura)
        if (isPOS && !o._posMetaLoaded) {
            try {
                const { data: fm } = await sb
                    .from("finanzas_movimientos")
                    .select("metodo_pago, created_by")
                    .eq("order_id", o.id)
                    .limit(1);
                o._posPaymentMethod = fm?.[0]?.metodo_pago || null;
                const creatorId = fm?.[0]?.created_by || null;
                if (creatorId) {
                    const { data: creatorUser } = await sb
                        .from("users")
                        .select("name")
                        .eq("id", creatorId)
                        .maybeSingle();
                    o._posCreatorName = creatorUser?.name || null;
                }
                o._posMetaLoaded = true;
                if (selectedOrder?.id === o.id) {
                    applyPaymentAndAttendant(o._posPaymentMethod, o._posCreatorName);
                    if (isVentaRapida && direccionClienteEl) {
                        const adminName = o._posCreatorName || (u.rol === "admin" ? cleanOrderUserName : null) || adminUser.name || "Administrador";
                        direccionClienteEl.textContent = `POR: ${adminName}`;
                    }
                }
            } catch (e) {}
        }
    }

    /* =========================
       ACTIONS (DB)
    ========================= */

    async function confirmStatusChange(newStatus) {
        if (newStatus === "cancelled" && isRefundPendingOrder(selectedOrder)) {
            const totalFmt = Number(selectedOrder.total || 0).toFixed(2);
            const okRefund = await showActionConfirm(
                `¿Confirmas que ya devolviste <b>L ${totalFmt}</b> al cliente del Pedido #${selectedOrder.order_number}? Pasará a <b>Cancelados</b> para ambos.`
            );
            if (okRefund) {
                performStatusUpdate("cancelled");
            }
            return;
        }
        const label = (STATUS_MAP[newStatus]?.label || newStatus).toLowerCase();
        const ok = await showActionConfirm(`¿Cambiar pedido a <b>${label}</b>?`);
        if (ok) {
            performStatusUpdate(newStatus);
        }
    }

    /* =========================
       CONFIRMATION BOX LOGIC (FIXED)
    ========================= */
    /**
     * @function showActionConfirm
     * Implementación blindada para el snackbar de confirmación (Stitch Robust Protocol)
     */
    function showActionConfirm(text) {
        console.log("🎯 showActionConfirm: INIT");
        return new Promise((resolve) => {
            const snack = document.getElementById("confirm-snackbar");
            const label = document.getElementById("confirm-text");
            const btnOk = document.getElementById("btn-confirm-ok");
            const btnCancel = document.getElementById("btn-confirm-cancel");
            
            let isResolving = false; // Debounce flag

            if (!snack || !label || !btnOk || !btnCancel) {
                console.error("❌ Componentes del snackbar no encontrados");
                return resolve(false);
            }

            label.innerHTML = text;

            // Handler principal para resolver
            const handleFinish = (result) => {
                if (isResolving) return;
                isResolving = true;

                // Limpieza manual de listeners (Requisito estricto)
                btnOk.removeEventListener("click", onConfirm);
                btnCancel.removeEventListener("click", onCancel);

                console.log(`✅ Promise RESOLVIENDO CON ${result}`);
                
                // Ocultar y resolver
                snack.classList.remove("active");
                setTimeout(() => snack.classList.add("hidden"), 300);
                resolve(result);
            };

            const onConfirm = (e) => {
                e.preventDefault();
                console.log("✅ [btn-confirm-ok] CLIC DETECTADO");
                handleFinish(true);
            };

            const onCancel = (e) => {
                e.preventDefault();
                console.log("✅ [btn-confirm-cancel] CLIC DETECTADO");
                handleFinish(false);
            };

            // 1. Asignar listeners ANTES de mostrar
            btnOk.addEventListener("click", onConfirm);
            btnCancel.addEventListener("click", onCancel);

            // 2. Mostrar con máximo 1 RAF
            snack.classList.remove("hidden");
            requestAnimationFrame(() => {
                snack.classList.add("active");
                console.log("🎯 showActionConfirm: SNACKBAR VISIBLE Y LISTO");
            });
        });
    }

    function totalBolsas(items) {
        let count = 0;
        (items || []).forEach(item => {
            count += Number(item.quantity) || 0;
        });
        return count;
    }

    async function registrarFinanzasIngreso(pedido) {
        const esCash = pedido.payment_method === "cash_on_delivery";
        const yaRegistrado = await sb
            .from("finanzas_movimientos")
            .select("id")
            .eq("order_id", pedido.id)
            .maybeSingle();
        if (yaRegistrado.data) return;

        const nombre = pedido.users?.name || "";
        const bolsas = totalBolsas(pedido.items);
        const bolsaStr = bolsas > 0 ? ` — ${bolsas} bolsa${bolsas !== 1 ? "s" : ""}` : "";

        const ahora = new Date();
        const payload = {
            tipo: "ingreso",
            concepto: `Pedido #${pedido.order_number}${nombre ? ` — ${nombre}` : ""}${bolsaStr}`,
            categoria: "Pedidos en Línea",
            monto: pedido.total,
            fecha: ahora.toISOString().split("T")[0],
            hora: ahora.toTimeString().slice(0, 8),
            metodo_pago: esCash ? "Efectivo" : "Transferencia",
            notas: pedido.order_notes || null,
            order_id: pedido.id,
        };
        const { error } = await sb.from("finanzas_movimientos").insert(payload);
        if (error) console.error("❌ Error al registrar ingreso de pedido:", error);
        else console.log(`✅ Ingreso registrado para pedido #${pedido.order_number}`);
    }

    async function registrarFinanzasAnulacion(pedido) {
        const existente = await sb
            .from("finanzas_movimientos")
            .select("id, monto")
            .eq("order_id", pedido.id)
            .maybeSingle();
        if (!existente.data) return; // no había ingreso registrado

        const ahora = new Date();
        const payload = {
            tipo: "egreso",
            concepto: `Anulación Pedido #${pedido.order_number}`,
            categoria: "Otros",
            monto: existente.data.monto,
            fecha: ahora.toISOString().split("T")[0],
            hora: ahora.toTimeString().slice(0, 8),
            metodo_pago: "Efectivo",
            notas: `Anulación del pedido #${pedido.order_number}`,
        };
        const { error } = await sb.from("finanzas_movimientos").insert(payload);
        if (error) console.error("❌ Error al registrar anulación en finanzas:", error);
        else console.log(`✅ Anulación registrada en finanzas para pedido #${pedido.order_number}`);
    }

    async function performStatusUpdate(newStatus) {
        try {
            const wasRefundPending = newStatus === "cancelled" && isRefundPendingOrder(selectedOrder);
            const updatePayload = { status: newStatus };
            if (wasRefundPending) {
                updatePayload.order_notes = String(selectedOrder.order_notes || "")
                    .replace(/\[CANCEL_REFUND_PENDING\]/gi, "[REFUND_COMPLETED]")
                    .trim();
            }

            const { error } = await sb
                .from("orders")
                .update(updatePayload)
                .eq("id", selectedOrder.id);

            if (error) throw error;

            // Auto-registrar en finanzas
            if (newStatus === "delivered" && selectedOrder.payment_method === "cash_on_delivery") {
                await registrarFinanzasIngreso(selectedOrder);
            } else if (newStatus === "preparing" && selectedOrder.payment_method === "bank_transfer") {
                await registrarFinanzasIngreso(selectedOrder);
            } else if (newStatus === "cancelled") {
                await registrarFinanzasAnulacion(selectedOrder);
            }

            showSnack("success", wasRefundPending ? "Devolución confirmada y pedido cancelado" : "Estado actualizado");
            
            // Enviar notificación push
            await sendPushNotification(selectedOrder.user_id, newStatus, selectedOrder.order_number, wasRefundPending);
            // Enviar WhatsApp al cliente
            const customerPhone = selectedOrder.address?.phone || "";
            if (customerPhone && customerPhone.replace(/\D/g, "").length >= 10) {
                await sendWhatsAppNotification(customerPhone, newStatus, selectedOrder.order_number, wasRefundPending);
            }

            // Recargar datos
            await loadOrders();
            const updated = orders.find(x => x.id === selectedOrder.id);
            if (updated) selectOrder(updated);

        } catch (err) {
            showSnack("error", "Error al actualizar estado");
        }
    }

    async function sendWhatsAppNotification(phone, status, orderNum, wasRefundCompleted = false) {
        if (!phone) return;
        if (status === "cancelled" && wasRefundCompleted) {
            try {
                const cleanPhone = phone.replace(/\D/g, "");
                const hasCountryCode = phone.trim().startsWith("+");
                const fullNumber = hasCountryCode ? cleanPhone : `504${cleanPhone}`;
                const waApi = "https://cafe-cortero.vercel.app/api/wa-proxy";
                const waKey = "429683C4C977415CAAFCCE10F7D57E11";
                await fetch(`${waApi}/message/sendText/CafeCortero`, {
                    method: "POST",
                    headers: { "Content-Type": "application/json", apikey: waKey },
                    body: JSON.stringify({
                        number: fullNumber,
                        text: `💸 *Café Cortero* — Confirmamos la devolución de tu depósito del Pedido #${orderNum}. Tu pedido ha pasado a Cancelados.`
                    })
                });
            } catch (err) {
                console.error("❌ Error al enviar WhatsApp:", err);
            }
            return;
        }
        const msgs = {
            processing: "☕ *Café Cortero* — ¡Recibimos tu pedido #",
            preparing: "☕ *Café Cortero* — Estamos preparando tu pedido #",
            shipped: "🚢 *Café Cortero* — ¡Tu pedido #",
            delivered: "☕✨ *Café Cortero* — ¡Disfruta tu café! Pedido #",
            cancelled: "❌ *Café Cortero* — Tu pedido #"
        };
        const msgBase = msgs[status];
        if (!msgBase) return;

        const suffixes = {
            processing: "! Ya está siendo preparado con cuidado. Te avisaremos cuando esté listo.",
            preparing: "! Ya estamos en ello. Pronto estará listo.",
            shipped: " ya va en camino! Sigue el rastro para saber cuándo llegará.",
            delivered: " ha sido entregado. Esperamos que cada taza sea especial. ¡Vuelve pronto!",
            cancelled: " ha sido cancelado. Si tienes dudas, contáctanos."
        };

        try {
            const cleanPhone = phone.replace(/\D/g, "");
            const hasCountryCode = phone.trim().startsWith("+");
            const fullNumber = hasCountryCode ? cleanPhone : `504${cleanPhone}`;
            const waApi = "https://cafe-cortero.vercel.app/api/wa-proxy";
            const waKey = "429683C4C977415CAAFCCE10F7D57E11";

            await fetch(`${waApi}/message/sendText/CafeCortero`, {
                method: "POST",
                headers: { "Content-Type": "application/json", apikey: waKey },
                body: JSON.stringify({
                    number: fullNumber,
                    text: `${msgBase}${orderNum}${suffixes[status]}`
                })
            });
        } catch (err) {
            console.error("❌ Error al enviar WhatsApp:", err);
        }
    }

    async function sendPushNotification(userId, status, orderNum, wasRefundCompleted = false) {
        if (!userId) return;
        const msgs = {
            processing: "¡Hola! ☕ Recibimos tu pedido y confirmamos tu pago. Ya está siendo preparado con cuidado. Cuando esté listo para enviar, te notificaremos. ¡Gracias! Pedido #",
            preparing: "¡Hola! ☕ Recibimos tu pedido y confirmamos tu pago. Ya está siendo preparado con cuidado. Cuando esté listo para enviar, te notificaremos. ¡Gracias! Pedido #",
            shipped: "🚢 ¡Buenas noticias! Tu pedido ya va en camino. Sigue el rastro para saber cuándo disfrutarás de tu café. Pedido #",
            delivered: "☕✨ ¡Disfrútalo! Tu pedido ha sido entregado. Esperamos que cada taza sea especial. ¡Vuelve pronto! Pedido #",
            cancelled: wasRefundCompleted
                ? "💸 Realizamos la devolución de tu depósito bancario y completamos la cancelación de tu Pedido #"
                : "❌ Tu pedido ha sido cancelado. Si tienes dudas, contáctanos. Pedido #"
        };

        const msgBase = msgs[status];
        if (!msgBase) return;

        try {
            console.log("🚀 Notificando pedido #" + orderNum);
            const pushTitle = status === "cancelled"
                ? (wasRefundCompleted ? "💸 Café Cortero — Devolución completada" : "❌ Café Cortero — Pedido cancelado")
                : "☕ Café Cortero — ¡Pago Confirmado!";
            
            const { error: insErr } = await sb
                .from("notifications")
                .insert([{
                    user_id: userId,
                    title: pushTitle,
                    message: `${msgBase}${orderNum}`,
                    type: "order_status",
                    is_read: false,
                    metadata: {
                        order_id: selectedOrder.id,
                        order_number: orderNum,
                        new_status: status
                    }
                }]);

            if (insErr) throw insErr;
            console.log("✅ Notificación grabada en DB. El disparador automático se encarga del resto.");
            
        } catch (err) {
            console.error("❌ Error al grabar notificación:", err);
        }
    }

    /* =========================
       UTILS
    ========================= */
    function showNoSelection() {
        document.getElementById("order-detail").classList.add("hidden");
        document.getElementById("no-selection").classList.remove("hidden");
    }

    function showSnack(type, text) {
        const snack = document.getElementById("snackbar");
        if (!snack) return;

        snack.textContent = text;
        snack.className = "snackbar show";
        snack.classList.add(type);

        setTimeout(() => snack.classList.remove("show", "success", "error", "warn"), 3500);
    }

})();
