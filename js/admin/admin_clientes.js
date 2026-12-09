// Lógica Unificada de Admin Clientes (Lista + Bottom Sheet Detalle + Acciones + Acceso)
const initAdminClientes = () => {
    // 1. SELECTORES PRINCIPALES
    const listContainer = document.getElementById("customers-list");
    const customerDetail = document.getElementById("customer-detail");
    const detailScrim = document.getElementById("customer-detail-scrim");
    const noSelection = document.getElementById("no-selection");
    const tplCard = document.getElementById("tpl-customer-card");

    const badgeTodos = document.getElementById("nav-badge-todos");
    const badgeWeb = document.getElementById("nav-badge-web");
    const badgeMostrador = document.getElementById("nav-badge-mostrador");
    const badgeStaff = document.getElementById("nav-badge-staff");

    // Selectores de Detalle
    const cPhotoWrapper = document.getElementById("c-photo-wrapper");
    const cName = document.getElementById("c-name");
    const cDetailBadge = document.getElementById("c-detail-badge");
    const cTotalSpent = document.getElementById("c-total-spent");
    const cTotalOrders = document.getElementById("c-total-orders");
    const cAvgTicket = document.getElementById("c-avg-ticket");
    const cRegDate = document.getElementById("c-reg-date");
    const btnPersonMore = document.getElementById("btnPersonMore");
    const btnCloseDetailSheet = document.getElementById("btnCloseDetailSheet");
    const tabBtnActivity = document.getElementById("tab-btn-activity");
    const tabBtnServices = document.getElementById("tab-btn-services");
    const tabPanelActivity = document.getElementById("tab-panel-activity");
    const tabPanelServices = document.getElementById("tab-panel-services");
    const historyList = document.getElementById("history-list");
    const servicesHistoryList = document.getElementById("services-history-list");
    const servicesKpiSection = document.getElementById("services-kpi-section");
    const servicesHistorySection = document.getElementById("services-history-section");
    const servicesEmptyState = document.getElementById("services-empty-state");
    const cServicesTotalSpent = document.getElementById("c-services-total-spent");
    const btnNewSaleForClient = document.getElementById("btnNewSaleForClient");
    const btnNewSaleText = document.getElementById("btn-new-sale-text");
    const personSubstatsRow = document.getElementById("person-substats-row");
    const customerFrequencyRow = document.getElementById("customer-frequency-row");
    const cFrequencyText = document.getElementById("c-frequency-text");
    const customerCoffeesSection = document.getElementById("customer-coffees-section");
    const customerCoffeesList = document.getElementById("customer-coffees-list");
    const btnToggleAllCoffees = document.getElementById("btnToggleAllCoffees");
    const cCoffeesSummary = document.getElementById("c-coffees-summary");
    const customerServicesSection = document.getElementById("customer-services-section");
    const customerServicesList = document.getElementById("customer-services-list");
    const btnToggleAllServices = document.getElementById("btnToggleAllServices");
    const cServicesSummary = document.getElementById("c-services-summary");

    // Bottom Sheet Acciones + Modal Datos y permisos + Detalle de venta inline
    const modalActions = document.getElementById("modal-actions");
    const optSell = document.getElementById("opt-sell");
    const optEditClient = document.getElementById("opt-edit-client");
    const optPermissions = document.getElementById("opt-permissions");
    const modalPermissions = document.getElementById("modal-permissions");
    const closePermissionsModal = document.getElementById("close-permissions-modal");
    const optCreateAccess = document.getElementById("opt-create-access");
    const optWhatsApp = document.getElementById("opt-whatsapp");
    const personOrderDetailView = document.getElementById("person-order-detail-view");
    const podBody = document.getElementById("pod-body");
    const podTitle = document.getElementById("pod-title");
    const podStatusBadge = document.getElementById("pod-status-badge");
    const btnBackToClientProfile = document.getElementById("btnBackToClientProfile");
    const btnDeleteInlineOrder = document.getElementById("btnDeleteInlineOrder");
    const optCall = document.getElementById("opt-call");
    const optEmail = document.getElementById("opt-email");
    const optPush = document.getElementById("opt-push");
    const optDeleteClient = document.getElementById("opt-delete-client");
    const actWhatsappSub = document.getElementById("act-whatsapp-sub");
    const actCallSub = document.getElementById("act-call-sub");
    const actEmailSub = document.getElementById("act-email-sub");

    const accEmail = document.getElementById("acc-email");
    const uRoleText = document.getElementById("u-role-text");
    const uRoleSelect = document.getElementById("u-role-select");
    const uRoleDropdown = document.getElementById("u-role-dropdown");
    const uRoleTrigger = document.getElementById("u-role-trigger");
    const uRoleDisplay = document.getElementById("u-role-display");
    const uRoleMenu = document.getElementById("u-role-menu");
    const uPhoneText = document.getElementById("u-phone-text");
    const uAddressText = document.getElementById("u-address-text");
    const uCreatedAt = document.getElementById("u-created-at");
    const uAccessPosBox = document.getElementById("u-access-pos-box");
    const uAccessWebBox = document.getElementById("u-access-web-box");
    const btnCreateAccess = document.getElementById("btnCreateAccess");
    const btnEditClientData = document.getElementById("btnEditClientData");
    const uStatusToggle = document.getElementById("u-status-toggle");
    const uStatusLabel = document.getElementById("u-status-label");
    const btnResetPass = document.getElementById("btnResetPass");
    const btnSaveChanges = document.getElementById("btnSaveChanges");

    const modalEditClient = document.getElementById("modal-edit-client");
    const closeEditClient = document.getElementById("close-edit-client");
    const editClientModalTitle = document.getElementById("edit-client-modal-title");
    const editCName = document.getElementById("edit-c-name");
    const editCEmail = document.getElementById("edit-c-email");
    const editCPhone = document.getElementById("edit-c-phone");
    const editCCountry = document.getElementById("edit-c-country");

    // Filtro período Admin
    const adminPeriodoFilter = document.getElementById("admin-periodo-filter");
    const adminPeriodoLabel = document.getElementById("admin-periodo-label");
    const adminStatTopProduct = document.getElementById("admin-stat-top-product");
    const cTopProductName = document.getElementById("c-top-product-name");
    const cTopProductCount = document.getElementById("c-top-product-count");
    const cTopProductImg = document.getElementById("c-top-product-img");

    // Modales Push y WhatsApp
    const modalPush = document.getElementById("modal-push");
    const closePush = document.getElementById("close-push-modal");
    const cancelPush = document.getElementById("cancel-push");
    const sendPush = document.getElementById("send-push");
    const inputTitle = document.getElementById("push-title");
    const inputMessage = document.getElementById("push-message");
    const modalWhatsapp = document.getElementById("modal-whatsapp");

    // 2. ESTADO GLOBAL
    let allCustomers = [];
    let filteredCustomers = [];
    let posOnlyIds = new Set();
    let selectedCustomerId = null;
    let sheetCloseTimer = null;
    let activeInlineOrderMeta = null;

    let currentSearchQuery = "";
    let currentRoleFilter = "todos";

    let adminId = null;
    let adminPeriodo = "semana";
    let adminPeriodoOffset = 0;
    let customerCoffeesExpanded = false;
    let customerServicesExpanded = false;
    let currentCustomerCoffeeOrders = [];

    // 2b. HELPERS DE CLASIFICACIÓN Y FORMATO
    function isSyntheticPosEmail(email) {
        const e = String(email || "").trim().toLowerCase();
        return !e || e.startsWith("pos_") || e.includes("@pos.cafecortero.com");
    }

    function getPersonPhone(person) {
        if (person?.phone && String(person.phone).trim()) {
            return String(person.phone).trim();
        }
        const addrs = Array.isArray(person?.addresses) ? person.addresses : [];
        const def = addrs.find(a => a.is_default && a.phone) || addrs.find(a => a.phone);
        return def?.phone ? String(def.phone).trim() : "";
    }

    function getFullAddress(person) {
        const addrs = Array.isArray(person?.addresses) ? person.addresses : [];
        if (addrs.length > 0) {
            const addr = addrs.find(a => a.is_default) || addrs[0];
            const parts = [addr.street, addr.city, addr.state, addr.country].filter(Boolean);
            if (parts.length > 0) return parts.join(", ");
        }
        return person?.country || "No especificada";
    }

    function isStaffPerson(person) {
        return Boolean(person?.rol === "admin" || (adminId && person?.id === adminId));
    }

    function isPosOrder(order, customer = null) {
        if (!order) return false;
        if (!order.address_id) return true;
        const notes = String(order.order_notes || "").toUpperCase();
        if (notes.includes("[POS]") || notes.includes("[VENTA_RAPIDA]")) return true;
        const email = String(order.users?.email || customer?.email || "").trim().toLowerCase();
        if (email.startsWith("pos_") || email.includes("@pos.cafecortero.com")) return true;
        return false;
    }

    function getPersonKind(person) {
        if (isStaffPerson(person)) return "admin";
        if (isSyntheticPosEmail(person?.email) || posOnlyIds.has(person?.id)) return "mostrador";
        return "web";
    }

    function getBadgeMeta(kind) {
        if (kind === "admin") return { label: "ADMIN", cls: "badge-admin" };
        if (kind === "mostrador") return { label: "MOSTRADOR", cls: "badge-mostrador" };
        return { label: "WEB", cls: "badge-web" };
    }

    function getPersonSubtitle(person) {
        const phone = getPersonPhone(person);
        if (phone) return phone;
        if (!isSyntheticPosEmail(person?.email)) return person.email;
        return "Sin teléfono";
    }

    function updateNavBadge(el, count) {
        if (!el) return;
        if (count > 0) {
            el.textContent = count > 999 ? "999+" : String(count);
            el.classList.remove("hidden");
        } else {
            el.textContent = "0";
            el.classList.add("hidden");
        }
    }

    function formatCurrencyFull(num) {
        const val = Number(num) || 0;
        return `L ${val.toLocaleString("es-HN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    }

    function formatCurrencyAvg(num) {
        const val = Math.round(Number(num) || 0);
        return `L ${val.toLocaleString("es-HN")}`;
    }

    function formatShortMonthYear(dateStr) {
        if (!dateStr) return "—";
        const d = new Date(dateStr);
        if (Number.isNaN(d.getTime())) return "—";
        return d.toLocaleDateString("es-HN", { month: "short", year: "numeric" }).replace(".", "");
    }

    function escHtml(str) {
        return String(str || "")
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;");
    }

    function formatOrderDate(dateStr) {
        if (!dateStr) return "—";
        const d = new Date(dateStr);
        if (Number.isNaN(d.getTime())) return "—";
        return d
            .toLocaleDateString("es-HN", { day: "2-digit", month: "short", year: "numeric" })
            .replace(/\s+de\s+/gi, " ")
            .replace(/\./g, "");
    }

    function formatLastPurchaseLabel(dateStr) {
        if (!dateStr) return "—";
        const d = new Date(dateStr);
        if (Number.isNaN(d.getTime())) return "—";
        const now = new Date();
        const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
        const dateStart = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
        const diffDays = Math.round((todayStart - dateStart) / 86400000);
        if (diffDays <= 0) return "Hoy";
        if (diffDays === 1) return "Ayer";
        if (diffDays < 7) return `Hace ${diffDays} días`;
        return formatOrderDate(dateStr);
    }

    function computePurchaseFrequency(ordersArr = []) {
        const timestamps = (ordersArr || [])
            .filter(o => String(o?.status || "").toLowerCase() !== "cancelled" && o?.created_at)
            .map(o => new Date(o.created_at).getTime())
            .filter(t => !Number.isNaN(t))
            .sort((a, b) => a - b);

        if (timestamps.length < 2) return null;
        const avgDays = (timestamps[timestamps.length - 1] - timestamps[0]) / (timestamps.length - 1) / 86400000;
        if (avgDays < 1) return null;

        if (avgDays < 10) {
            const days = Math.max(1, Math.round(avgDays));
            return `Suele comprar cada ~${days} ${days === 1 ? "día" : "días"}`;
        }
        if (avgDays < 56) {
            const weeks = Math.max(1, Math.round(avgDays / 7));
            return `Suele comprar cada ~${weeks} ${weeks === 1 ? "semana" : "semanas"}`;
        }
        const months = Math.max(1, Math.round(avgDays / 30));
        return `Suele comprar cada ~${months} ${months === 1 ? "mes" : "meses"}`;
    }

    function formatPresentationLabel(pres) {
        const s = String(pres || "").trim();
        if (!s) return "";
        return s.replace(/(\d)(lb|lbs|g|kg|oz)\b/gi, "$1 $2");
    }

    function parsePresentationLbs(pres) {
        const raw = String(pres || "").trim().toLowerCase();
        if (!raw) return 1;
        if (raw.includes("1/2") || raw.includes("media")) return 0.5;
        if (raw.includes("1/4") || raw.includes("cuarto")) return 0.25;
        const match = raw.match(/(\d+(?:[.,]\d+)?)\s*(lb|lbs|libra|libras|kg|kilo|kilos|g|gr|gramos|oz|onzas)?/i);
        if (!match) return 1;
        const val = parseFloat(match[1].replace(",", ".")) || 1;
        const unit = (match[2] || "lb").toLowerCase();
        if (unit.startsWith("kg") || unit.startsWith("kilo")) return (val * 1000) / 453.592;
        if (unit === "g" || unit === "gr" || unit.startsWith("gram")) return val / 453.592;
        if (unit.startsWith("oz") || unit.startsWith("onza")) return val / 16;
        return val;
    }

    function isServiceProduct(prod) {
        if (!prod) return false;
        const cat = String(prod.category || "").trim().toLowerCase();
        const nameLower = String(prod.name || "").trim().toLowerCase();
        return cat === "servicios"
            || cat === "servicio"
            || cat === "maquila"
            || Number(prod.stock ?? 0) >= 900000
            || nameLower.startsWith("servicio de ");
    }

    function formatQty(val) {
        const num = Number(val) || 0;
        return Number.isInteger(num)
            ? num.toLocaleString("es-HN")
            : Number(num.toFixed(1)).toLocaleString("es-HN", { maximumFractionDigits: 1 });
    }

    function renderProductBreakdownSection({
        ordersArr = [],
        sectionEl,
        listEl,
        toggleBtn,
        isExpanded = false,
        isService = false
    }) {
        if (!sectionEl || !listEl) return;
        listEl.innerHTML = "";

        const validOrders = (ordersArr || []).filter(o => String(o?.status || "").toLowerCase() !== "cancelled");
        const aggregated = new Map();
        let grandItemsSpent = 0;

        validOrders.forEach(order => {
            const orderItems = Array.isArray(order.items) ? order.items : [];
            orderItems.forEach(it => {
                const prod = it.products || {};
                const itemIsService = isServiceProduct(prod);
                if (itemIsService !== isService) return;

                const productId = it.product_id || prod.id || prod.name || (isService ? "service" : "coffee");
                const name = String(prod.name || (isService ? "Servicio de proceso de café" : "Café Cortero")).trim();
                const grind = isService ? "" : String(prod.grind_type || "").trim();
                const pres = isService ? "" : formatPresentationLabel(prod.presentation);
                const key = isService ? `${productId}|${name}` : `${productId}|${grind}|${pres}`;

                const qty = Number(it.quantity) || 0;
                const unitPrice = parseFloat(it.price ?? prod.price ?? 0) || 0;
                const spent = qty * unitPrice;
                if (qty <= 0 && spent <= 0) return;

                const imageUrl = prod.image_url || "";

                grandItemsSpent += spent;
                const existing = aggregated.get(key) || { name, grind, pres, imageUrl, qty: 0, spent: 0 };
                if (!existing.imageUrl && imageUrl) existing.imageUrl = imageUrl;
                existing.qty += qty;
                existing.spent += spent;
                aggregated.set(key, existing);
            });
        });

        const entries = Array.from(aggregated.values()).sort((a, b) => b.spent - a.spent || b.qty - a.qty);
        if (entries.length === 0) {
            toggleBtn?.classList.add("hidden");
            sectionEl.classList.add("hidden");
            return;
        }

        if (toggleBtn) {
            if (entries.length > 1) {
                const eyeIcon = toggleBtn.querySelector(".material-symbols-outlined");
                if (eyeIcon) {
                    eyeIcon.textContent = isExpanded ? "visibility_off" : "visibility";
                }
                const label = isService
                    ? (isExpanded ? "Ver solo el servicio principal" : "Ver todos los servicios")
                    : (isExpanded ? "Ver solo el café principal" : "Ver todos los cafés");
                toggleBtn.title = label;
                toggleBtn.setAttribute("aria-label", label);
                toggleBtn.classList.remove("hidden");
            } else {
                toggleBtn.classList.add("hidden");
            }
        }

        const visibleEntries = entries.length > 1 && !isExpanded
            ? entries.slice(0, 1)
            : entries;

        const totalQty = entries.reduce((acc, e) => acc + e.qty, 0);
        visibleEntries.forEach(entry => {
            const pctRaw = grandItemsSpent > 0
                ? (entry.spent / grandItemsSpent) * 100
                : (totalQty > 0 ? (entry.qty / totalQty) * 100 : 0);
            const pct = Math.min(100, Math.max(0, Math.round(pctRaw)));
            const qtyLabel = formatQty(entry.qty);
            const metaText = isService
                ? `${qtyLabel} ${entry.qty === 1 ? "lb procesada" : "lb procesadas"}`
                : [entry.grind, entry.pres, `${qtyLabel} ${entry.qty === 1 ? "unidad" : "unidades"}`].filter(Boolean).join(" · ");
            const shareText = isService ? `${pct}% de sus servicios` : `${pct}% de su café`;
            const visualHtml = (!isService || entry.imageUrl)
                ? `<div class="person-coffee-icon"><img class="person-coffee-thumb" src="${escHtml(resolveProductImgUrl(entry.imageUrl))}" alt="${escHtml(entry.name)}" onerror="this.onerror=null;this.src='/imagenes/no-image.png'"></div>`
                : `<div class="person-service-fallback-icon" aria-hidden="true"><span class="material-symbols-outlined">precision_manufacturing</span></div>`;

            const row = document.createElement("div");
            row.className = "person-coffee-row";
            row.innerHTML = `
                ${visualHtml}
                <div class="person-coffee-body">
                    <div class="person-coffee-top">
                        <div class="person-coffee-info">
                            <div class="person-coffee-name">${escHtml(entry.name)}</div>
                            <div class="person-coffee-meta">${escHtml(metaText)}</div>
                        </div>
                        <div class="person-coffee-right">
                            <div class="person-coffee-total">${formatCurrencyFull(entry.spent)}</div>
                            <div class="person-coffee-share">${shareText}</div>
                        </div>
                    </div>
                    <div class="person-coffee-bar-track" aria-hidden="true">
                        <div class="person-coffee-bar-fill${isService ? " is-service" : ""}" style="width: ${pct}%"></div>
                    </div>
                </div>
            `;
            listEl.appendChild(row);
        });

        sectionEl.classList.remove("hidden");
    }

    function renderCustomerCoffees(ordersArr = []) {
        currentCustomerCoffeeOrders = Array.isArray(ordersArr) ? ordersArr : [];
        renderProductBreakdownSection({
            ordersArr: currentCustomerCoffeeOrders,
            sectionEl: customerCoffeesSection,
            listEl: customerCoffeesList,
            toggleBtn: btnToggleAllCoffees,
            isExpanded: customerCoffeesExpanded,
            isService: false
        });
    }

    function renderCustomerServices(ordersArr = []) {
        renderProductBreakdownSection({
            ordersArr: Array.isArray(ordersArr) ? ordersArr : [],
            sectionEl: customerServicesSection,
            listEl: customerServicesList,
            toggleBtn: btnToggleAllServices,
            isExpanded: customerServicesExpanded,
            isService: true
        });
    }

    function getOrderStatusMeta(status) {
        const s = String(status || "").toLowerCase();
        const map = {
            pending: { label: "PENDIENTE", cls: "pill-pending" },
            payment_review: { label: "EN REVISIÓN", cls: "pill-preparing" },
            confirmed: { label: "CONFIRMADO", cls: "pill-confirmed" },
            processing: { label: "EN PROCESO", cls: "pill-preparing" },
            preparing: { label: "PREPARANDO", cls: "pill-preparing" },
            shipped: { label: "ENVIADO", cls: "pill-shipped" },
            delivered: { label: "ENTREGADO", cls: "pill-delivered" },
            cancelled: { label: "CANCELADO", cls: "pill-cancelled" }
        };
        return map[s] || { label: s ? s.toUpperCase() : "—", cls: "pill-pending" };
    }

    function fmtDate(d) {
        const y = d.getFullYear();
        const m = String(d.getMonth() + 1).padStart(2, "0");
        const day = String(d.getDate()).padStart(2, "0");
        return `${y}-${m}-${day}`;
    }

    function getAdminRango(per, offset) {
        offset = offset || 0;
        const now = new Date();
        const base = new Date(now);
        if (per === "semana") base.setDate(base.getDate() + offset * 7);
        else if (per === "dia") base.setDate(base.getDate() + offset);
        else if (per === "mes") base.setMonth(base.getMonth() + offset);

        const y = base.getFullYear();
        const m = base.getMonth();
        const d = base.getDate();
        let desde, hasta, label;

        switch (per) {
            case "dia":
                desde = new Date(y, m, d);
                hasta = new Date(y, m, d + 1);
                label = desde.toLocaleDateString("es-HN", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
                break;
            case "semana": {
                const day = base.getDay();
                const diff = day === 0 ? 6 : day - 1;
                desde = new Date(y, m, d - diff);
                hasta = new Date(y, m, d - diff + 7);
                label = `${desde.toLocaleDateString("es-HN", { day: "numeric", month: "short" })} – ${new Date(hasta.getTime() - 86400000).toLocaleDateString("es-HN", { day: "numeric", month: "short", year: "numeric" })}`;
                break;
            }
            case "mes":
                desde = new Date(y, m, 1);
                hasta = new Date(y, m + 1, 1);
                label = desde.toLocaleDateString("es-HN", { month: "long", year: "numeric" });
                break;
        }

        return { desde: fmtDate(desde), hasta: fmtDate(hasta), label };
    }

    // 3. CONSULTAS SUPABASE
    async function fetchAdminSalesData(adminIdVal, desde, hasta) {
        try {
            const { data, error } = await window.supabase
                .from("finanzas_movimientos")
                .select("monto, order_id")
                .eq("created_by", adminIdVal)
                .eq("tipo", "ingreso")
                .gte("fecha", desde)
                .lt("fecha", hasta);

            if (error) throw error;

            const total = (data || []).reduce((sum, r) => sum + (parseFloat(r.monto) || 0), 0);
            const orderIds = new Set();
            let nullCount = 0;
            (data || []).forEach(r => {
                if (r.order_id) orderIds.add(r.order_id);
                else nullCount++;
            });
            return { totalVendido: total, ventasAtendidas: orderIds.size + nullCount };
        } catch (err) {
            console.error("Error fetchAdminSalesData:", err);
            return { totalVendido: 0, ventasAtendidas: 0 };
        }
    }

    async function fetchAdminSalesHistory(adminIdVal, desde, hasta) {
        try {
            const { data, error } = await window.supabase
                .from("finanzas_movimientos")
                .select("fecha, monto, order_id")
                .eq("created_by", adminIdVal)
                .eq("tipo", "ingreso")
                .gte("fecha", desde)
                .lt("fecha", hasta)
                .order("fecha", { ascending: false });

            if (error) throw error;

            const orderIds = (data || []).filter(r => r.order_id).map(r => r.order_id);
            const orderMap = {};
            if (orderIds.length > 0) {
                const { data: orders, error: ordErr } = await window.supabase
                    .from("orders")
                    .select("id, order_number, status")
                    .in("id", orderIds);
                if (!ordErr && orders) {
                    orders.forEach(o => { orderMap[o.id] = o; });
                }
            }

            return (data || []).map(r => ({
                fecha: r.fecha,
                monto: r.monto,
                order_id: r.order_id,
                order_number: r.order_id && orderMap[r.order_id] ? orderMap[r.order_id].order_number : "—",
                status: r.order_id && orderMap[r.order_id] ? orderMap[r.order_id].status : "—",
                hasOrder: !!r.order_id,
            }));
        } catch (err) {
            console.error("Error fetchAdminSalesHistory:", err);
            return [];
        }
    }

    async function fetchAdminTopProduct(adminIdVal, desde, hasta) {
        try {
            const { data: movs, error } = await window.supabase
                .from("finanzas_movimientos")
                .select("product_id, order_id")
                .eq("created_by", adminIdVal)
                .eq("tipo", "ingreso")
                .gte("fecha", desde)
                .lt("fecha", hasta)
                .not("product_id", "is", null);

            if (error) throw error;
            if (!movs || movs.length === 0) return null;

            const orderIds = [...new Set(movs.map(r => r.order_id).filter(Boolean))];
            const pidCounts = {};
            movs.forEach(r => { pidCounts[r.product_id] = (pidCounts[r.product_id] || 0) + 1; });
            const topPid = Object.keys(pidCounts).reduce((a, b) => pidCounts[a] > pidCounts[b] ? a : b);

            let totalUnits = pidCounts[topPid];
            if (orderIds.length > 0) {
                const { data: oi } = await window.supabase
                    .from("order_items")
                    .select("product_id, quantity")
                    .in("order_id", orderIds)
                    .eq("product_id", topPid);

                if (oi && oi.length > 0) {
                    totalUnits = oi.reduce((sum, r) => sum + (r.quantity || 0), 0);
                }
            }

            const { data: products } = await window.supabase
                .from("products")
                .select("name, image_url")
                .eq("id", topPid)
                .single();

            return {
                name: products?.name || "Producto desconocido",
                image_url: products?.image_url || null,
                veces_vendido: totalUnits,
            };
        } catch (err) {
            console.error("Error fetchAdminTopProduct:", err);
            return null;
        }
    }

    async function fetchUsersAndOrders() {
        const usersPromise = window.supabase
            .from("users")
            .select("id, name, email, phone, rol, status, country, photo_url, created_at, addresses(*)")
            .order("created_at", { ascending: false });

        const ordersPromise = window.supabase
            .from("orders")
            .select("user_id, address_id, order_notes");

        const [usersRes, ordersRes] = await Promise.all([usersPromise, ordersPromise]);
        let usersData = usersRes.data;

        if (usersRes.error) {
            const [plainUsersRes, addrRes] = await Promise.all([
                window.supabase
                    .from("users")
                    .select("id, name, email, phone, rol, status, country, photo_url, created_at")
                    .order("created_at", { ascending: false }),
                window.supabase
                    .from("addresses")
                    .select("user_id, phone, street, city, state, country, is_default")
            ]);
            if (plainUsersRes.error) throw plainUsersRes.error;
            const addrByUser = {};
            (addrRes.data || []).forEach(a => {
                if (!addrByUser[a.user_id]) addrByUser[a.user_id] = [];
                addrByUser[a.user_id].push(a);
            });
            usersData = (plainUsersRes.data || []).map(u => ({
                ...u,
                addresses: addrByUser[u.id] || []
            }));
        }

        const ordersByUser = {};
        if (!ordersRes.error && Array.isArray(ordersRes.data)) {
            ordersRes.data.forEach(o => {
                if (!o.user_id) return;
                if (!ordersByUser[o.user_id]) ordersByUser[o.user_id] = [];
                ordersByUser[o.user_id].push(o);
            });
        }

        const posIds = new Set();
        Object.entries(ordersByUser).forEach(([uid, userOrders]) => {
            if (userOrders.length > 0) {
                const onlyPos = userOrders.every(o => {
                    const notes = String(o.order_notes || "");
                    return notes.includes("[POS]") || notes.includes("[VENTA_RAPIDA]");
                });
                if (onlyPos) posIds.add(uid);
            }
        });

        return { users: usersData || [], posIds };
    }

    const fetchCustomers = async () => {
        try {
            const { users, posIds } = await fetchUsersAndOrders();
            posOnlyIds = posIds;

            allCustomers = users
                .filter(u => String(u.status || "activo").toLowerCase() !== "inactivo")
                .map(u => {
                    const personKind = getPersonKind(u);
                    const displayPhone = getPersonPhone(u);
                    return {
                        ...u,
                        phone: u.phone || displayPhone || "",
                        personKind,
                        displayPhone
                    };
                });

            filteredCustomers = [...allCustomers];
            window.__adminCustomers = allCustomers;
            window.__adminUsers = allCustomers;
            document.dispatchEvent(new CustomEvent("customers:ready", { detail: allCustomers }));
            document.dispatchEvent(new CustomEvent("users:ready", { detail: allCustomers }));

            refreshNavCounters();
        } catch (err) {
            console.error("Error fetchCustomers:", err);
            if (listContainer) {
                listContainer.innerHTML = `<div class="error-state">Error al cargar clientes: ${err.message || "Error desconocido"}</div>`;
            }
        }
    };

    function refreshNavCounters() {
        const totalTodos = allCustomers.length;
        const totalWeb = allCustomers.filter(c => (c.personKind || getPersonKind(c)) === "web").length;
        const totalMostrador = allCustomers.filter(c => (c.personKind || getPersonKind(c)) === "mostrador").length;
        const totalStaff = allCustomers.filter(c => isStaffPerson(c)).length;

        updateNavBadge(badgeTodos, totalTodos);
        updateNavBadge(badgeWeb, totalWeb);
        updateNavBadge(badgeMostrador, totalMostrador);
        updateNavBadge(badgeStaff, totalStaff);
    }

    const fetchCustomerStats = async (userId) => {
        try {
            const { data: orders, error } = await window.supabase
                .from("orders")
                .select(`
                    id, total, status, order_number, created_at, address_id, order_notes,
                    items:order_items (
                        product_id, quantity, price,
                        products ( id, name, category, grind_type, presentation, image_url, stock )
                    )
                `)
                .eq("user_id", userId)
                .order("created_at", { ascending: false });

            if (error) throw error;

            const nonCancelled = (orders || []).filter(o => String(o?.status || "").toLowerCase() !== "cancelled");
            const activeOrders = nonCancelled.length > 0 || (orders || []).length === 0 ? nonCancelled : [];
            const totalNum = activeOrders.reduce((acc, o) => acc + (parseFloat(o.total) || 0), 0);
            let coffeeOrdersCount = 0;
            let coffeeUnits = 0;
            let coffeeWeightLbs = 0;
            let coffeeSpent = 0;
            let serviceOrdersCount = 0;
            let serviceEntriesCount = 0;
            let serviceLbs = 0;
            let serviceSpent = 0;

            activeOrders.forEach(o => {
                const orderItems = Array.isArray(o.items) ? o.items : [];
                let hasCoffee = false;
                let hasService = false;
                let maxOrderServiceLbs = 0;

                orderItems.forEach(it => {
                    const prod = it.products || {};
                    const qty = Number(it.quantity) || 0;
                    const unitPrice = parseFloat(it.price ?? prod.price ?? 0) || 0;
                    const lineTotal = qty * unitPrice;

                    if (isServiceProduct(prod)) {
                        hasService = true;
                        serviceEntriesCount += 1;
                        if (qty > maxOrderServiceLbs) maxOrderServiceLbs = qty;
                        serviceSpent += lineTotal;
                    } else {
                        hasCoffee = true;
                        coffeeUnits += qty;
                        coffeeWeightLbs += qty * parsePresentationLbs(prod.presentation);
                        coffeeSpent += lineTotal;
                    }
                });

                if (hasCoffee) coffeeOrdersCount += 1;
                if (hasService) {
                    serviceOrdersCount += 1;
                    serviceLbs += maxOrderServiceLbs;
                }
            });

            return {
                totalNum,
                totalOrders: activeOrders.length,
                coffeeOrdersCount,
                coffeeUnits,
                coffeeWeightLbs,
                coffeeSpent,
                serviceOrdersCount,
                serviceEntriesCount,
                serviceLbs,
                serviceSpent,
                orders: orders || []
            };
        } catch (err) {
            console.error("Error fetching stats:", err);
            return {
                totalNum: 0,
                totalOrders: 0,
                coffeeOrdersCount: 0,
                coffeeUnits: 0,
                coffeeWeightLbs: 0,
                coffeeSpent: 0,
                serviceOrdersCount: 0,
                serviceEntriesCount: 0,
                serviceLbs: 0,
                serviceSpent: 0,
                orders: []
            };
        }
    };

    // 4. INICIO
    const init = async () => {
        if (!window.supabase) {
            if (listContainer) listContainer.innerHTML = `<div class="error-state">Error: Cliente no inicializado.</div>`;
            return;
        }

        const adminUser = JSON.parse(localStorage.getItem("cortero_user") || "null");
        adminId = adminUser?.id || null;
        window.__selectCustomer = selectCustomer;
        window.__selectUser = selectCustomer;

        await window.supabase.auth.getSession().catch(() => {});
        await fetchCustomers();
        applyFiltersAndRender();

        const params = new URLSearchParams(window.location.search);
        const preselectedId = params.get("id");
        if (preselectedId) {
            const customer = allCustomers.find(c => c.id === preselectedId);
            if (customer) {
                selectCustomer(customer);
            } else {
                backToList();
            }
        } else {
            backToList();
        }
    };

    // 5. RENDERIZADO CONTINUO DE LA LISTA
    const renderCustomerList = () => {
        if (!listContainer || !tplCard) return;
        listContainer.innerHTML = "";

        if (filteredCustomers.length === 0) {
            listContainer.innerHTML = `<div class="empty-state-list" style="text-align:center;padding:40px 16px;color:#6B6B6B;">No se encontraron clientes.</div>`;
            return;
        }

        filteredCustomers.forEach(customer => {
            const clone = tplCard.content.cloneNode(true);
            const row = clone.querySelector(".persona-item");
            const avatarEl = clone.querySelector(".persona-avatar");
            const nameEl = clone.querySelector(".persona-name");
            const subEl = clone.querySelector(".persona-sub");
            const badgeEl = clone.querySelector(".persona-badge");

            const initial = (customer.name || "C").trim().charAt(0).toUpperCase().replace(/[^A-Z0-9ÁÉÍÓÚÑ]/g, "") || "C";
            if (avatarEl) avatarEl.textContent = initial;
            if (nameEl) nameEl.textContent = customer.name || "Sin nombre";
            if (subEl) subEl.textContent = getPersonSubtitle(customer);

            const badge = getBadgeMeta(customer.personKind || getPersonKind(customer));
            if (badgeEl) {
                badgeEl.textContent = badge.label;
                badgeEl.className = `persona-badge ${badge.cls}`;
            }

            if (selectedCustomerId === customer.id) row.classList.add("active");

            row.onclick = () => selectCustomer(customer);
            row.onkeydown = (e) => {
                if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    selectCustomer(customer);
                }
            };
            listContainer.appendChild(clone);
        });
    };

    // 6. BOTTOM SHEET DETALLE & PANEL DERECHO
    const openDetailSheet = () => {
        if (sheetCloseTimer) {
            clearTimeout(sheetCloseTimer);
            sheetCloseTimer = null;
        }
        noSelection?.classList.add("hidden");
        customerDetail?.classList.remove("hidden");
        detailScrim?.classList.remove("hidden");
        if (window.innerWidth <= 1024) {
            document.body.classList.add("person-sheet-visible");
            document.body.style.overflow = "hidden";
        }
        requestAnimationFrame(() => {
            requestAnimationFrame(() => {
                customerDetail?.classList.add("sheet-open");
                detailScrim?.classList.add("sheet-open");
            });
        });
    };

    const openModalSheet = (overlay) => {
        if (!overlay) return;
        overlay.classList.remove("hidden");
        requestAnimationFrame(() => {
            requestAnimationFrame(() => {
                overlay.classList.add("active");
            });
        });
    };

    const closeRoleDropdown = () => {
        if (!uRoleDropdown) return;
        uRoleDropdown.classList.remove("open");
        uRoleTrigger?.setAttribute("aria-expanded", "false");
    };

    const setRoleDropdownValue = (val) => {
        const normalized = val === "admin" ? "admin" : "cliente";
        if (uRoleSelect) uRoleSelect.value = normalized;
        if (uRoleDisplay) uRoleDisplay.textContent = normalized === "admin" ? "Administrador" : "Cliente";
        uRoleMenu?.querySelectorAll(".m3-dropdown-option").forEach(opt => {
            const isSel = opt.dataset.value === normalized;
            opt.classList.toggle("selected", isSel);
            opt.setAttribute("aria-selected", isSel ? "true" : "false");
        });
    };

    const closeModalSheet = (overlay) => {
        if (!overlay) return;
        if (overlay === modalEditClient) closeRoleDropdown();
        overlay.classList.remove("active");
        setTimeout(() => overlay.classList.add("hidden"), 280);
    };

    const setActiveDetailTab = (tabName = "activity") => {
        const canShowServices = Boolean(tabBtnServices && !tabBtnServices.classList.contains("hidden"));
        const isServices = tabName === "services" && canShowServices;

        tabBtnActivity?.classList.toggle("active", !isServices);
        tabBtnActivity?.setAttribute("aria-selected", String(!isServices));
        tabBtnServices?.classList.toggle("active", isServices);
        tabBtnServices?.setAttribute("aria-selected", String(isServices));

        tabPanelActivity?.classList.toggle("hidden", isServices);
        tabPanelServices?.classList.toggle("hidden", !isServices);

        btnNewSaleForClient?.classList.add("hidden");
        btnEditClientData?.classList.add("hidden");
        const footerEl = customerDetail?.querySelector(".person-sheet-footer");
        footerEl?.classList.add("hidden");

        const scrollEl = customerDetail?.querySelector(".person-sheet-scroll");
        if (scrollEl) scrollEl.scrollTop = 0;
    };

    const populateSecurityPane = (customer) => {
        const isAdminRole = isStaffPerson(customer);
        if (uRoleText) {
            uRoleText.textContent = isAdminRole ? "Administrador" : "Cliente";
        }
        if (accEmail) {
            accEmail.textContent = isSyntheticPosEmail(customer.email)
                ? "Sin correo (mostrador)"
                : customer.email;
        }
        setRoleDropdownValue(isAdminRole ? "admin" : "cliente");
        closeRoleDropdown();
        if (uPhoneText) {
            uPhoneText.textContent = getPersonPhone(customer) || "No registrado";
        }
        if (uAddressText) {
            uAddressText.textContent = getFullAddress(customer);
        }
        if (uCreatedAt) {
            uCreatedAt.textContent = customer.created_at
                ? new Date(customer.created_at)
                    .toLocaleDateString("es-HN", { day: "2-digit", month: "short", year: "numeric" })
                    .replace(/\./g, "")
                : "—";
        }
        const isActive = customer.status !== "inactivo";
        if (uStatusToggle) uStatusToggle.checked = isActive;
        if (uStatusLabel) uStatusLabel.textContent = isActive ? "ACTIVO" : "INACTIVO";

        const noRealEmail = isSyntheticPosEmail(customer.email);
        uAccessPosBox?.classList.toggle("hidden", !noRealEmail);
        uAccessWebBox?.classList.toggle("hidden", noRealEmail);
        if (btnResetPass) {
            btnResetPass.disabled = noRealEmail;
        }
    };

    const openEditClientModal = ({ focusEmail = false } = {}) => {
        const customer = allCustomers.find(c => c.id === selectedCustomerId);
        if (!customer) return;

        if (editClientModalTitle) {
            editClientModalTitle.textContent = focusEmail ? "Agregar correo y crear acceso" : "Editar datos";
        }
        if (editCName) editCName.value = customer.name || "";
        if (editCEmail) {
            editCEmail.value = isSyntheticPosEmail(customer.email) ? "" : (customer.email || "");
        }
        if (editCPhone) editCPhone.value = getPersonPhone(customer) || "";
        if (editCCountry) editCCountry.value = customer.country || "Honduras";
        setRoleDropdownValue(isStaffPerson(customer) ? "admin" : "cliente");
        closeRoleDropdown();

        openModalSheet(modalEditClient);
        if (focusEmail && editCEmail) {
            setTimeout(() => editCEmail.focus(), 220);
        }
    };

    const selectCustomer = async (customer, { keepTab = false } = {}) => {
        closeInlineOrderDetail();
        window.__selectCustomer = selectCustomer;
        window.__selectUser = selectCustomer;
        const isAdmin = isStaffPerson(customer);
        if (tabBtnActivity) tabBtnActivity.textContent = isAdmin ? "Ventas" : "Café";
        tabBtnServices?.classList.toggle("hidden", isAdmin);

        selectedCustomerId = customer.id;
        const activeTabName = keepTab && !isAdmin && tabBtnServices?.classList.contains("active") ? "services" : "activity";
        setActiveDetailTab(activeTabName);

        try {
            const url = new URL(window.location);
            url.searchParams.set("id", customer.id);
            if (window.innerWidth <= 1024 && window.history.state?.personSheet !== customer.id) {
                window.history.pushState({ personSheet: customer.id }, "", url);
            } else {
                window.history.replaceState({ customerId: customer.id }, "", url);
            }
            sessionStorage.setItem("admin_selected_customer_id", customer.id);
        } catch (e) {}

        const targetKind = customer.personKind || getPersonKind(customer);
        let filterChanged = false;
        if (currentRoleFilter !== "todos" && currentRoleFilter !== targetKind) {
            currentRoleFilter = targetKind;
            syncBottomNavActive(targetKind);
            filterChanged = true;
        }
        if (currentSearchQuery) {
            currentSearchQuery = "";
            filterChanged = true;
        }

        if (filterChanged || !filteredCustomers.some(c => c.id === customer.id)) {
            applyFiltersAndRender();
        } else {
            renderCustomerList();
        }

        const activeRow = listContainer?.querySelector(".persona-item.active");
        activeRow?.scrollIntoView({ behavior: "smooth", block: "nearest" });

        openDetailSheet();
        const detailScrollEl = customerDetail?.querySelector(".person-sheet-scroll");
        if (detailScrollEl) detailScrollEl.style.opacity = "0.65";

        const initial = (customer.name || "C").trim().charAt(0).toUpperCase().replace(/[^A-Z0-9ÁÉÍÓÚÑ]/g, "") || "C";
        const hasRealPhoto = customer.photo_url && !String(customer.photo_url).includes("avatar-default");
        if (cPhotoWrapper) {
            cPhotoWrapper.innerHTML = hasRealPhoto
                ? `<img src="${customer.photo_url}" class="profile-img" alt="${customer.name || ""}" onerror="this.outerHTML='<span>${initial}</span>'">`
                : `<span>${initial}</span>`;
        }

        const kind = customer.personKind || getPersonKind(customer);
        customerCoffeesExpanded = false;
        customerServicesExpanded = false;
        currentCustomerCoffeeOrders = [];
        const badge = getBadgeMeta(kind);

        if (cName) cName.textContent = customer.name || "Sin nombre";
        const topbarTitle = document.querySelector("#customer-detail .person-topbar-title");
        if (topbarTitle) topbarTitle.textContent = customer.name || "Sin nombre";
        if (cDetailBadge) {
            cDetailBadge.textContent = badge.label;
            cDetailBadge.className = `persona-badge ${badge.cls}`;
        }
        if (cRegDate) {
            cRegDate.textContent = isAdmin ? formatShortMonthYear(customer.created_at) : "0 lb";
        }

        const firstName = (customer.name || "cliente").trim().split(/\s+/)[0];
        if (btnNewSaleText) {
            btnNewSaleText.textContent = `Vender a ${firstName}`;
        }

        if (adminPeriodoFilter) adminPeriodoFilter.classList.toggle("hidden", !isAdmin);
        if (adminStatTopProduct) adminStatTopProduct.classList.toggle("hidden", !isAdmin);
        personSubstatsRow?.classList.toggle("hidden", !isAdmin);
        if (isAdmin) {
            customerFrequencyRow?.classList.add("hidden");
            customerCoffeesSection?.classList.add("hidden");
            customerServicesSection?.classList.add("hidden");
        }

        document.getElementById("c-stat-label-spent").textContent = isAdmin ? "TOTAL VENDIDO" : "TOTAL EN CAFÉ";
        document.getElementById("c-stat-label-orders").textContent = isAdmin ? "VENTAS" : "COMPRAS";
        document.getElementById("c-stat-label-avg").textContent = isAdmin ? "PROMEDIO" : "UNIDADES";
        document.getElementById("c-stat-label-reg").textContent = isAdmin ? "DESDE" : "MAQUILA";
        document.getElementById("c-history-title").textContent = isAdmin ? "Historial de ventas" : "Historial de compras";

        populateSecurityPane(customer);

        if (isAdmin) {
            const rango = getAdminRango(adminPeriodo, adminPeriodoOffset);
            if (adminPeriodoLabel) adminPeriodoLabel.textContent = rango.label;
            const [salesData, salesHistory, topProduct] = await Promise.all([
                fetchAdminSalesData(customer.id, rango.desde, rango.hasta),
                fetchAdminSalesHistory(customer.id, rango.desde, rango.hasta),
                fetchAdminTopProduct(customer.id, rango.desde, rango.hasta),
            ]);
            cTotalSpent.textContent = formatCurrencyFull(salesData.totalVendido);
            cTotalOrders.textContent = String(salesData.ventasAtendidas);
            cAvgTicket.textContent = formatCurrencyAvg(
                salesData.ventasAtendidas > 0 ? salesData.totalVendido / salesData.ventasAtendidas : 0
            );
            if (cTopProductName) cTopProductName.textContent = topProduct ? topProduct.name : "Sin datos";
            if (cTopProductCount) cTopProductCount.textContent = topProduct ? `${topProduct.veces_vendido} unidades` : "";
            if (cTopProductImg) {
                if (topProduct && topProduct.image_url) {
                    cTopProductImg.src = topProduct.image_url;
                    cTopProductImg.style.display = "";
                } else {
                    cTopProductImg.style.display = "none";
                }
            }
            customer.fetchedOrders = salesHistory;
            renderHistory(salesHistory, true);
        } else {
            const stats = await fetchCustomerStats(customer.id);
            const hasServices = stats.serviceEntriesCount > 0;
            const coffeeOrders = stats.orders.filter(o => (Array.isArray(o.items) ? o.items : []).some(it => !isServiceProduct(it.products)));
            const serviceOrders = stats.orders.filter(o => (Array.isArray(o.items) ? o.items : []).some(it => isServiceProduct(it.products)));
            const tab1Orders = coffeeOrders.length === 0 && serviceOrders.length === 0 ? stats.orders : coffeeOrders;

            cTotalSpent.textContent = formatCurrencyFull(coffeeOrders.length > 0 ? stats.coffeeSpent : (hasServices ? 0 : stats.totalNum));
            if (cCoffeesSummary) {
                cCoffeesSummary.textContent = `${stats.coffeeOrdersCount} ${stats.coffeeOrdersCount === 1 ? "compra" : "compras"} · ${formatQty(stats.coffeeUnits)} ${stats.coffeeUnits === 1 ? "unidad" : "unidades"}`;
            }

            if (cServicesTotalSpent) {
                cServicesTotalSpent.textContent = formatCurrencyFull(stats.serviceSpent);
            }
            if (cServicesSummary) {
                cServicesSummary.textContent = `${stats.serviceEntriesCount} ${stats.serviceEntriesCount === 1 ? "servicio" : "servicios"} · ${formatQty(stats.serviceLbs)} lb`;
            }

            const lastValidOrder = stats.orders.find(o => String(o?.status || "").toLowerCase() !== "cancelled") || stats.orders[0];
            const lastLabel = formatLastPurchaseLabel(lastValidOrder?.created_at);
            const freqText = computePurchaseFrequency(stats.orders);
            const insightParts = [
                lastLabel !== "—" ? `Última compra: ${lastLabel}` : "",
                freqText || ""
            ].filter(Boolean);
            if (customerFrequencyRow && cFrequencyText) {
                if (insightParts.length > 0) {
                    cFrequencyText.textContent = insightParts.join(" · ");
                    customerFrequencyRow.classList.remove("hidden");
                } else {
                    cFrequencyText.textContent = "";
                    customerFrequencyRow.classList.add("hidden");
                }
            }

            renderCustomerCoffees(stats.orders);
            renderHistory(tab1Orders, false, historyList);

            const hasServiceOrders = serviceOrders.length > 0;
            servicesKpiSection?.classList.toggle("hidden", !hasServiceOrders);
            servicesHistorySection?.classList.toggle("hidden", !hasServiceOrders);
            servicesEmptyState?.classList.toggle("hidden", hasServiceOrders);
            if (hasServiceOrders) {
                renderCustomerServices(stats.orders);
                renderHistory(serviceOrders, false, servicesHistoryList);
            } else {
                customerServicesSection?.classList.add("hidden");
                if (servicesHistoryList) servicesHistoryList.innerHTML = "";
            }

            customer.fetchedOrders = stats.orders;
        }

        if (detailScrollEl) detailScrollEl.style.opacity = "1";
    };

    const renderHistory = (items = [], isAdminMode = false, targetListEl = historyList) => {
        const listTarget = targetListEl || historyList;
        if (!listTarget) return;
        listTarget.innerHTML = "";

        if (items.length === 0) {
            listTarget.innerHTML = `<div style="text-align:center; padding: 28px 12px; color: #6B6B6B; font-size: 13px;">Sin historial registrado</div>`;
            return;
        }

        const currentCustomer = allCustomers.find(c => c.id === selectedCustomerId) || null;

        items.forEach(item => {
            const row = document.createElement("div");
            row.className = "person-order-row";

            const isPOS = isAdminMode ? true : isPosOrder(item, currentCustomer);
            const title = isAdminMode
                ? (item.order_number !== "—" ? `Venta #${item.order_number}` : "Venta rápida")
                : `${isPOS ? "Venta" : "Pedido"} #${item.order_number || "—"}`;
            const rawDate = isAdminMode ? `${item.fecha}T00:00:00` : item.created_at;
            const dateStr = formatOrderDate(rawDate);
            const amount = formatCurrencyFull(isAdminMode ? item.monto : item.total);
            const statusMeta = getOrderStatusMeta(item.status === "—" ? "" : item.status);
            const targetOrderId = isAdminMode ? (item.hasOrder ? item.order_id : null) : item.id;

            let kindSubrowHtml = "";
            if (!isAdminMode) {
                const orderItems = Array.isArray(item.items) ? item.items : [];
                const orderServiceItems = orderItems.filter(it => isServiceProduct(it.products));
                const orderCoffeeItems = orderItems.filter(it => !isServiceProduct(it.products));

                if (orderServiceItems.length > 0 && orderCoffeeItems.length === 0) {
                    const maxLbs = Math.max(...orderServiceItems.map(it => Number(it.quantity) || 0), 0);
                    const svcLabel = `${orderServiceItems.length} ${orderServiceItems.length === 1 ? "servicio" : "servicios"} · ${formatQty(maxLbs)} lb`;
                    kindSubrowHtml = `<div class="person-order-subrow"><span class="order-kind-chip is-servicio">SERVICIO</span><span>${escHtml(svcLabel)}</span></div>`;
                } else if (orderCoffeeItems.length > 0 && orderServiceItems.length === 0) {
                    const totalQty = orderCoffeeItems.reduce((s, it) => s + (Number(it.quantity) || 0), 0);
                    const firstName = orderCoffeeItems[0]?.products?.name || "Café Cortero";
                    const coffeeLabel = orderCoffeeItems.length === 1
                        ? `${formatQty(totalQty)} × ${firstName}`
                        : `${formatQty(totalQty)} unidades`;
                    kindSubrowHtml = `<div class="person-order-subrow"><span class="order-kind-chip is-cafe">CAFÉ</span><span>${escHtml(coffeeLabel)}</span></div>`;
                } else if (orderCoffeeItems.length > 0 && orderServiceItems.length > 0) {
                    kindSubrowHtml = `<div class="person-order-subrow"><span class="order-kind-chip is-cafe">CAFÉ</span><span class="order-kind-chip is-servicio">SERVICIO</span></div>`;
                }
            }

            row.innerHTML = `
                <div class="person-order-icon">
                    <span class="material-symbols-outlined">receipt_long</span>
                </div>
                <div class="person-order-main">
                    <div class="person-order-title">${escHtml(title)}</div>
                    ${kindSubrowHtml}
                    <div class="person-order-date">${escHtml(dateStr)}</div>
                </div>
                <div class="person-order-right">
                    <div class="person-order-amount">${escHtml(amount)}</div>
                    <div class="person-order-badges">
                        ${isPOS ? `<span class="order-status-pill pill-mostrador">MOSTRADOR</span>` : ""}
                        ${statusMeta.label !== "—" ? `<span class="order-status-pill ${statusMeta.cls}">${escHtml(statusMeta.label)}</span>` : ""}
                    </div>
                </div>
                ${targetOrderId ? `
                <button type="button" class="person-order-delete-btn" title="Eliminar ${isPOS ? "venta" : "pedido"}" aria-label="Eliminar ${escHtml(title)}">
                    <span class="material-symbols-outlined">delete_outline</span>
                </button>` : ""}
            `;

            if (targetOrderId) {
                row.onclick = () => openInlineOrderDetail(targetOrderId);
                const delBtn = row.querySelector(".person-order-delete-btn");
                delBtn?.addEventListener("click", (e) => {
                    e.stopPropagation();
                    handleDeleteHistoryOrder({
                        orderId: targetOrderId,
                        label: title,
                        isPOS,
                        fromInlineDetail: false
                    });
                });
            } else {
                row.style.cursor = "default";
            }

            const wrap = document.createElement("div");
            wrap.className = "person-order-swipe-wrap";
            wrap.innerHTML = `
                <div class="person-order-swipe-bg" aria-hidden="true">
                    <span class="material-symbols-outlined">delete</span>
                    <span>Eliminar</span>
                </div>`;
            wrap.appendChild(row);
            if (targetOrderId) {
                attachHistorySwipeToDelete(wrap, row, () => handleDeleteHistoryOrder({
                    orderId: targetOrderId,
                    label: title,
                    isPOS,
                    fromInlineDetail: false
                }));
            }
            listTarget.appendChild(wrap);
        });
    };

    // Móvil: deslizar a la derecha para eliminar
    function attachHistorySwipeToDelete(wrap, row, onConfirmDelete) {
        let startX = 0, startY = 0, lastDx = 0, pid = null, locked = false, aborted = false, swiped = false;

        row.addEventListener("click", (e) => {
            if (swiped) {
                e.stopImmediatePropagation();
                swiped = false;
            }
        }, true);

        row.addEventListener("pointerdown", (e) => {
            if (e.pointerType === "mouse") return;
            pid = e.pointerId;
            startX = e.clientX;
            startY = e.clientY;
            lastDx = 0;
            locked = false;
            aborted = false;
        });

        row.addEventListener("pointermove", (e) => {
            if (e.pointerId !== pid || aborted) return;
            const dx = e.clientX - startX;
            const dy = e.clientY - startY;
            if (!locked) {
                if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) { aborted = true; return; }
                if (dx > 12 && Math.abs(dx) > Math.abs(dy)) {
                    locked = true;
                    swiped = true;
                    wrap.classList.add("swiping");
                    try { row.setPointerCapture(e.pointerId); } catch (_) {}
                } else {
                    return;
                }
            }
            lastDx = Math.max(0, Math.min(dx, Math.max(120, wrap.offsetWidth * 0.65)));
            row.style.transform = `translateX(${lastDx}px)`;
        });

        const finish = async (e) => {
            if (e.pointerId !== pid) return;
            pid = null;
            wrap.classList.remove("swiping");
            if (!locked) return;
            const threshold = Math.min(105, Math.max(76, wrap.offsetWidth * 0.28));
            if (lastDx >= threshold) {
                row.style.transform = "translateX(96px)";
                await onConfirmDelete();
            }
            row.style.transform = "";
            setTimeout(() => { swiped = false; }, 60);
        };
        row.addEventListener("pointerup", finish);
        row.addEventListener("pointercancel", finish);
    }

    async function deleteCustomerOrderCascade(orderId) {
        const { error: rpcErr } = await window.supabase.rpc("delete_order_cascade", { p_order_id: orderId });
        if (!rpcErr) return true;

        const msg = String(rpcErr?.message || "").toLowerCase();
        const isMissingFn = rpcErr?.code === "PGRST202" || rpcErr?.code === "42883" || msg.includes("could not find the function");
        if (!isMissingFn) {
            throw rpcErr;
        }

        await window.supabase.from("order_items").delete().eq("order_id", orderId);
        await window.supabase.from("payment_receipts").delete().eq("order_id", orderId);
        await window.supabase.from("reviews").delete().eq("order_id", orderId);
        await window.supabase.from("finanzas_movimientos").delete().eq("order_id", orderId);
        const { error: delErr } = await window.supabase.from("orders").delete().eq("id", orderId);
        if (delErr) throw delErr;
        return true;
    }

    async function handleDeleteHistoryOrder({ orderId, label, isPOS, fromInlineDetail = false }) {
        if (!orderId) return;
        const ok = await showActionConfirm(`¿Eliminar <strong>${escHtml(label)}</strong> de todo el sistema?`);
        if (!ok) return;

        try {
            await deleteCustomerOrderCascade(orderId);
            showToast(`${label} ${isPOS ? "eliminada" : "eliminado"} correctamente`, "success");
            if (fromInlineDetail) {
                closeInlineOrderDetail();
            }
            const customer = allCustomers.find(c => c.id === selectedCustomerId);
            if (customer) {
                await selectCustomer(customer, { keepTab: true });
            }
        } catch (err) {
            console.error("❌ Error eliminando registro:", err);
            showToast("No se pudo eliminar el registro", "error");
        }
    }

    function closeInlineOrderDetail() {
        activeInlineOrderMeta = null;
        btnDeleteInlineOrder?.classList.add("hidden");
        if (!personOrderDetailView) return;
        personOrderDetailView.classList.add("hidden");
        customerDetail?.querySelector(".person-topbar-wrap")?.classList.remove("hidden");
        customerDetail?.querySelector(".person-detail-tabs")?.classList.remove("hidden");
        customerDetail?.querySelector(".person-sheet-scroll")?.classList.remove("hidden");
        const currentTab = tabBtnServices?.classList.contains("active") ? "services" : "activity";
        setActiveDetailTab(currentTab);
    }

    function resolveProductImgUrl(url) {
        if (!url) return "/imagenes/no-image.png";
        if (url.startsWith("http://") || url.startsWith("https://") || url.startsWith("/")) return url;
        return `https://eaipcuvvddyrqkbmjmvw.supabase.co/storage/v1/object/public/product-images/${url}`;
    }

    async function openInlineOrderDetail(orderId) {
        if (!orderId || !personOrderDetailView || !podBody) return;

        customerDetail?.querySelector(".person-topbar-wrap")?.classList.add("hidden");
        customerDetail?.querySelector(".person-detail-tabs")?.classList.add("hidden");
        customerDetail?.querySelector(".person-sheet-scroll")?.classList.add("hidden");
        customerDetail?.querySelector(".person-sheet-footer")?.classList.add("hidden");

        personOrderDetailView.classList.remove("hidden");
        if (podTitle) podTitle.textContent = "Detalle del pedido";
        if (podStatusBadge) {
            podStatusBadge.textContent = "CARGANDO";
            podStatusBadge.className = "order-status-pill pill-pending";
        }
        podBody.innerHTML = `<div class="pod-loading-state">Cargando detalle del pedido...</div>`;

        try {
            let order = null;
            let error = null;

            const fullRes = await window.supabase
                .from("orders")
                .select(`
                    *,
                    users ( name, email, phone, rol ),
                    address:addresses ( * ),
                    items:order_items ( *, products ( name, category, grind_type, presentation, price, image_url ) ),
                    payment_receipts ( file_url, review_status )
                `)
                .eq("id", orderId)
                .single();

            if (!fullRes.error && fullRes.data) {
                order = fullRes.data;
            } else {
                const fallbackRes = await window.supabase
                    .from("orders")
                    .select(`
                        *,
                        users ( name, email, phone, rol ),
                        address:addresses ( * ),
                        items:order_items ( *, products ( name, category, grind_type, presentation, price, image_url ) )
                    `)
                    .eq("id", orderId)
                    .single();
                order = fallbackRes.data;
                error = fallbackRes.error;
                if (order && !error) {
                    try {
                        const { data: recRows } = await window.supabase
                            .from("payment_receipts")
                            .select("file_url, review_status")
                            .eq("order_id", orderId);
                        order.payment_receipts = recRows || [];
                    } catch (_) {}
                }
            }

            if (error || !order) throw error || new Error("Pedido no encontrado");

            const u = order.users || {};
            const a = order.address || {};
            const notesStr = String(order.order_notes || "");
            const notesUpper = notesStr.toUpperCase();
            const isPOS = !order.address_id
                || notesUpper.includes("[POS]")
                || notesUpper.includes("[VENTA_RAPIDA]")
                || isSyntheticPosEmail(u.email);
            const customerRaw = u.name || a.full_name || "Consumidor final";
            const isVentaRapida = notesStr.includes("[VENTA_RAPIDA]")
                || u.rol === "admin"
                || customerRaw.toLowerCase().includes("venta rápida")
                || customerRaw.toLowerCase().includes("venta rapida");

            let posPaymentMethod = null;
            let posCreatorName = null;
            if (isPOS) {
                try {
                    const { data: fm } = await window.supabase
                        .from("finanzas_movimientos")
                        .select("metodo_pago, created_by")
                        .eq("order_id", order.id)
                        .limit(1);
                    posPaymentMethod = fm?.[0]?.metodo_pago || null;
                    const creatorId = fm?.[0]?.created_by || null;
                    if (creatorId) {
                        const knownCreator = allCustomers.find(c => c.id === creatorId);
                        if (knownCreator?.name) {
                            posCreatorName = knownCreator.name;
                        } else {
                            const { data: creatorUser } = await window.supabase
                                .from("users")
                                .select("name")
                                .eq("id", creatorId)
                                .maybeSingle();
                            posCreatorName = creatorUser?.name || null;
                        }
                    }
                } catch (_) {}
            }

            if (podTitle) {
                podTitle.textContent = isPOS ? "Detalle de la venta" : "Detalle del pedido";
            }

            activeInlineOrderMeta = {
                id: order.id,
                label: `${isPOS ? "Venta" : "Pedido"} #${order.order_number || "—"}`,
                isPOS
            };
            if (btnDeleteInlineOrder) {
                btnDeleteInlineOrder.title = isPOS ? "Eliminar venta" : "Eliminar pedido";
                btnDeleteInlineOrder.setAttribute("aria-label", `Eliminar ${activeInlineOrderMeta.label}`);
                btnDeleteInlineOrder.classList.remove("hidden");
            }

            const statusMeta = getOrderStatusMeta(order.status);
            if (podStatusBadge) {
                podStatusBadge.textContent = statusMeta.label;
                podStatusBadge.className = `order-status-pill ${statusMeta.cls}`;
            }

            const adminUser = JSON.parse(localStorage.getItem("cortero_user") || "{}");
            const cleanOrderUserName = customerRaw.replace(/\s*\(Venta\s+r[aá]pida\)/i, "").trim();
            const docTypeText = isPOS ? "Venta" : "Pedido";
            const lblCliente = isVentaRapida ? "VENTA POS" : "Cliente";
            const nombreCliente = isVentaRapida ? "VENTA EN MOSTRADOR" : customerRaw;
            const phoneVal = a.phone || u.phone || "";
            const hasRealEmail = !isVentaRapida && u.email && !isSyntheticPosEmail(u.email);
            const hasPhone = !isVentaRapida && Boolean(phoneVal);

            let direccionCliente = "";
            if (isVentaRapida) {
                const adminName = posCreatorName || (u.rol === "admin" ? cleanOrderUserName : null) || cleanOrderUserName || adminUser.name || "Administrador";
                direccionCliente = `POR: ${adminName}`;
            } else {
                const addrParts = [a.street, a.city, a.state, a.country].filter(Boolean);
                direccionCliente = addrParts.join(", ") || "Recogido en local";
            }

            let dateStr = "—";
            let timeStr = "—";
            if (order.created_at) {
                const d = new Date(order.created_at);
                if (!Number.isNaN(d.getTime())) {
                    dateStr = d.toLocaleDateString("es-HN", { day: "2-digit", month: "2-digit", year: "numeric" });
                    timeStr = d.toLocaleTimeString("es-HN", { hour: "2-digit", minute: "2-digit" });
                }
            }

            const items = Array.isArray(order.items) ? order.items : [];
            let subtotal = 0;
            const rowsHtml = items.length
                ? items.map(it => {
                    const prod = it.products || {};
                    const qty = Number(it.quantity) || 0;
                    const price = Number(it.price) || 0;
                    subtotal += qty * price;
                    const imgSrc = resolveProductImgUrl(prod.image_url);
                    const desc = [
                        prod.category,
                        prod.grind_type,
                        prod.presentation?.replace("1lb", "1 lb (454 g)")
                    ].filter(Boolean).join(" • ") || "Café";

                    return `
                        <tr>
                            <td class="left col-prod">
                                <div class="prod-info-cell" style="display:flex;align-items:center;gap:12px;">
                                    <img src="${escHtml(imgSrc)}" alt="${escHtml(prod.name || "Café")}" style="width:60px;height:60px;object-fit:contain;flex-shrink:0;background:transparent;border:none;" onerror="this.onerror=null;this.src='/imagenes/no-image.png'">
                                    <div>
                                        <p class="item-name" style="margin:0;font-weight:700;color:var(--espresso,#2A170E);font-size:14px;">${escHtml(prod.name || "Café")}</p>
                                        <p class="item-desc" style="margin:2px 0 0 0;font-size:12px;color:var(--text-secondary,#715B51);">${escHtml(desc)}</p>
                                    </div>
                                </div>
                            </td>
                            <td class="col-qty" style="text-align:center;font-weight:600;"><span class="qty-prefix">Cant: </span>${qty}</td>
                            <td class="right col-price" style="text-align:right;font-weight:700;color:var(--espresso,#2A170E);">L ${price.toFixed(2)}</td>
                        </tr>
                    `;
                }).join("")
                : `<tr><td colspan="3" style="text-align:center;padding:24px;color:#888;">No hay productos registrados en este pedido.</td></tr>`;

            const fmtMoney = (n) => (Number(n) || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
            const finalTotal = parseFloat(order.total || subtotal);
            const totalDescuento = Number(order.discount || order.discount_amount || 0);
            const envioTexto = isPOS ? "L 0.00" : (subtotal >= 150 ? "Gratis" : "L 60.00");

            const isCash = order.payment_method === "cash_on_delivery" ||
                order.payment_method === "cash" ||
                order.payment_method === "Pago en mano" ||
                order.payment_method === "Contra Entrega" ||
                posPaymentMethod === "Efectivo";
            const metodoPagoTexto = isCash ? "Pago en efectivo / mano" : "Transferencia bancaria";
            const resolvedAdmin = posCreatorName || (u.rol === "admin" ? cleanOrderUserName : null) || cleanOrderUserName || adminUser.name || "Administrador";

            const receiptList = Array.isArray(order.payment_receipts)
                ? order.payment_receipts
                : (Array.isArray(order.receipt) ? order.receipt : (order.receipt ? [order.receipt] : []));
            const receiptFileUrl = receiptList[0]?.file_url || "";
            const hasReceiptFile = Boolean(receiptFileUrl) && !isCash;

            podBody.innerHTML = `
                <section class="invoice-container recibo-card">
                    <div class="header-section">
                        <div class="brand-header">
                            <img src="/imagenes/logo-tight.png" alt="Café Cortero" class="invoice-logo">
                            <div class="company-details">
                                <h1>Café Cortero</h1>
                                <p>Danlí, El Paraíso, Honduras</p>
                                <p>RTN: 05019654135885</p>
                            </div>
                        </div>
                        <div class="document-info">
                            <h2>${escHtml(docTypeText)}</h2>
                            <div class="number">Nº ${escHtml(order.order_number || "—")}</div>
                        </div>
                    </div>

                    <div class="meta-grid">
                        <div class="box-card">
                            <span class="lbl">${escHtml(lblCliente)}</span>
                            <div class="client-name">${escHtml(nombreCliente)}</div>
                            ${hasRealEmail ? `
                            <div class="client-p" style="display:flex;align-items:center;gap:6px;">
                                <span class="material-symbols-outlined" style="font-size:14px;color:var(--primary,#2e5a36);">mail</span>
                                <span>${escHtml(u.email)}</span>
                            </div>` : ""}
                            ${hasPhone ? `
                            <div class="client-p" style="display:flex;align-items:center;gap:6px;">
                                <span class="material-symbols-outlined" style="font-size:14px;color:var(--primary,#2e5a36);">call</span>
                                <span>${escHtml(phoneVal)}</span>
                            </div>` : ""}
                            <div class="divider"></div>
                            <div class="client-p" style="line-height:1.6;">${escHtml(direccionCliente)}</div>
                        </div>

                        <div class="box-card">
                            <div class="emision-top">
                                <div>
                                    <span class="lbl">Fecha de emisión</span>
                                    <div class="emision-val">${escHtml(dateStr)}</div>
                                    <div style="font-size:12px;color:var(--text-secondary,#715B51);margin-top:2px;">${escHtml(timeStr)}</div>
                                </div>
                                <div class="right">
                                    <span class="lbl">Lugar</span>
                                    <div class="emision-val">Danlí, Honduras</div>
                                </div>
                            </div>
                            ${!isVentaRapida ? `
                            <div class="status-block">
                                <div class="icon">
                                    <span class="material-symbols-outlined" style="font-variation-settings: 'FILL' 1;">${isPOS ? "point_of_sale" : "verified"}</span>
                                </div>
                                <div>
                                    <div class="status-title">${isPOS ? "Venta POS" : "Pedido Web"}</div>
                                    <div class="status-subtitle">${isPOS ? "Venta en mostrador" : "Operación autorizada"}</div>
                                </div>
                            </div>` : ""}
                        </div>
                    </div>

                    <div class="items-area">
                        <table class="invoice-table">
                            <thead>
                                <tr>
                                    <th class="left">Producto / Descripción</th>
                                    <th>Cant.</th>
                                    <th class="right">Precio</th>
                                </tr>
                            </thead>
                            <tbody>
                                ${rowsHtml}
                            </tbody>
                        </table>
                    </div>

                    <div class="bottom-section">
                        <div class="bottom-left">
                            <div class="metodo-pago-box" style="padding:14px;background:#fbfbfb;border-radius:10px;border:1px solid #eee;">
                                <span class="lbl" style="font-size:11px;font-weight:700;color:#888;text-transform:uppercase;">Método de pago</span>
                                <p style="margin:4px 0 0 0;font-weight:600;color:var(--espresso,#2A170E);">${escHtml(metodoPagoTexto)}</p>
                                ${isPOS ? `<p style="margin:4px 0 0 0;font-size:12px;color:#666;">Atendido por: ${escHtml(resolvedAdmin)}</p>` : ""}
                                ${order.order_notes ? `<p style="margin:6px 0 0 0;font-size:12px;color:#888;font-style:italic;">Nota: ${escHtml(order.order_notes)}</p>` : ""}
                            </div>
                        </div>

                        <div class="bottom-right">
                            ${totalDescuento > 0 ? `<div class="tot-row"><span>Descuento:</span> <span>-L ${totalDescuento.toFixed(2)}</span></div>` : ""}
                            <div class="tot-row"><span>Importe Exento:</span> <span>L 0.00</span></div>
                            <div class="tot-row"><span>Importe Gravado 15%:</span> <span>L ${fmtMoney(subtotal)}</span></div>
                            <div class="tot-row"><span>ISV 15%:</span> <span>L ${fmtMoney(subtotal * 0.15)}</span></div>
                            <div class="tot-row"><span>Envío:</span> <span>${envioTexto}</span></div>
                            <div class="tot-row grand">
                                <span>TOTAL</span>
                                <span class="val">L ${fmtMoney(finalTotal)}</span>
                            </div>
                        </div>
                    </div>

                    ${hasReceiptFile ? `
                    <div class="preview preview-comprobante-stitch" style="margin-top:20px;">
                        <div class="comprobante-preview-header">
                            <span class="comprobante-label">
                                <span class="material-symbols-outlined">receipt_long</span>
                                Comprobante de pago adjunto
                            </span>
                            <a href="${escHtml(receiptFileUrl)}" target="_blank" rel="noopener noreferrer" class="comprobante-zoom-btn" title="Ver imagen completa">
                                <span>Abrir</span>
                                <span class="material-symbols-outlined">open_in_new</span>
                            </a>
                        </div>
                        <div class="comprobante-img-container" style="margin-top:10px;">
                            <img id="pod-receipt-img" src="${escHtml(receiptFileUrl)}" alt="Comprobante de pago" loading="lazy">
                        </div>
                        <p class="preview-text" style="margin-top:8px;">Comprobante de transferencia bancaria adjunto.</p>
                    </div>` : ""}
                </section>
            `;

            if (hasReceiptFile) {
                const podReceiptImg = podBody.querySelector("#pod-receipt-img");
                if (podReceiptImg) {
                    podReceiptImg.onclick = () => window.open(receiptFileUrl, "_blank");
                }
            }
        } catch (err) {
            console.error("❌ Error cargando detalle inline:", err);
            podBody.innerHTML = `<div class="pod-loading-state">No se pudo cargar el detalle del pedido.</div>`;
        }
    }

    btnBackToClientProfile?.addEventListener("click", closeInlineOrderDetail);
    btnDeleteInlineOrder?.addEventListener("click", () => {
        if (!activeInlineOrderMeta) return;
        handleDeleteHistoryOrder({
            orderId: activeInlineOrderMeta.id,
            label: activeInlineOrderMeta.label,
            isPOS: activeInlineOrderMeta.isPOS,
            fromInlineDetail: true
        });
    });

    const backToList = () => {
        closeInlineOrderDetail();
        selectedCustomerId = null;
        const topbarTitle = document.querySelector("#customer-detail .person-topbar-title");
        if (topbarTitle) topbarTitle.textContent = "Detalle del cliente";
        customerDetail?.classList.remove("sheet-open");
        detailScrim?.classList.remove("sheet-open");
        document.body.classList.remove("person-sheet-visible");
        document.body.style.overflow = "";

        try {
            const url = new URL(window.location);
            url.searchParams.delete("id");
            window.history.replaceState({}, "", url);
            sessionStorage.removeItem("admin_selected_customer_id");
        } catch (e) {}

        renderCustomerList();

        if (sheetCloseTimer) clearTimeout(sheetCloseTimer);
        if (window.innerWidth > 1024) {
            customerDetail?.classList.add("hidden");
            detailScrim?.classList.add("hidden");
            noSelection?.classList.remove("hidden");
        } else {
            sheetCloseTimer = setTimeout(() => {
                if (!selectedCustomerId) {
                    customerDetail?.classList.add("hidden");
                    detailScrim?.classList.add("hidden");
                }
            }, 280);
        }
    };

    // 7. EVENTOS DE NAVEGACIÓN, VER TODO, NUEVA VENTA Y FILTROS
    const attachSwipeClose = (container, onClose) => {
        const handle = container?.querySelector(".sheet-drag-handle, .bottom-sheet-drag-handle");
        if (!handle || !onClose) return;
        let startY = 0;
        let tracking = false;
        handle.addEventListener("click", onClose);
        handle.addEventListener("touchstart", (e) => {
            if (e.touches.length !== 1) return;
            startY = e.touches[0].clientY;
            tracking = true;
        }, { passive: true });
        handle.addEventListener("touchmove", (e) => {
            if (!tracking || e.touches.length !== 1) return;
            if (e.touches[0].clientY - startY > 64) {
                tracking = false;
                onClose();
            }
        }, { passive: true });
        handle.addEventListener("touchend", () => { tracking = false; }, { passive: true });
    };

    detailScrim?.addEventListener("click", backToList);
    btnCloseDetailSheet?.addEventListener("click", backToList);
    attachSwipeClose(customerDetail, backToList);
    attachSwipeClose(modalActions, () => closeModalSheet(modalActions));
    attachSwipeClose(modalPermissions, () => closeModalSheet(modalPermissions));
    attachSwipeClose(modalEditClient, () => closeModalSheet(modalEditClient));

    tabBtnActivity?.addEventListener("click", () => setActiveDetailTab("activity"));
    tabBtnServices?.addEventListener("click", () => setActiveDetailTab("services"));
    btnEditClientData?.addEventListener("click", () => openEditClientModal({ focusEmail: false }));
    btnCreateAccess?.addEventListener("click", () => {
        closeModalSheet(modalPermissions);
        openEditClientModal({ focusEmail: true });
    });
    closePermissionsModal?.addEventListener("click", () => closeModalSheet(modalPermissions));
    modalPermissions?.addEventListener("click", (e) => {
        if (e.target === modalPermissions) closeModalSheet(modalPermissions);
    });
    closeEditClient?.addEventListener("click", () => closeModalSheet(modalEditClient));
    modalEditClient?.addEventListener("click", (e) => {
        if (e.target === modalEditClient) closeModalSheet(modalEditClient);
    });

    uRoleTrigger?.addEventListener("click", (e) => {
        e.stopPropagation();
        if (!uRoleDropdown) return;
        const willOpen = !uRoleDropdown.classList.contains("open");
        uRoleDropdown.classList.toggle("open", willOpen);
        uRoleTrigger.setAttribute("aria-expanded", willOpen ? "true" : "false");
    });

    uRoleMenu?.addEventListener("click", (e) => {
        const opt = e.target.closest(".m3-dropdown-option");
        if (!opt) return;
        e.stopPropagation();
        setRoleDropdownValue(opt.dataset.value);
        closeRoleDropdown();
    });

    document.addEventListener("click", (e) => {
        if (uRoleDropdown?.classList.contains("open") && !uRoleDropdown.contains(e.target)) {
            closeRoleDropdown();
        }
    });

    btnNewSaleForClient?.addEventListener("click", () => {
        const customer = allCustomers.find(c => c.id === selectedCustomerId);
        if (!customer) return;
        try {
            sessionStorage.setItem("pos_preselected_client", JSON.stringify({
                id: customer.id,
                name: customer.name,
                phone: getPersonPhone(customer) || "",
                email: customer.email || ""
            }));
        } catch (_) {}

        let hasCartItems = false;
        try {
            const cart = JSON.parse(localStorage.getItem("cafecortero_cart") || "[]");
            hasCartItems = Array.isArray(cart) && cart.length > 0;
        } catch (_) {}

        if (hasCartItems) {
            window.location.href = "/pages/profile/datos_cliente.html?from=clientes";
        } else {
            window.location.href = "/pages/home/index.html#productos";
        }
    });

    function syncBottomNavActive(role) {
        document.querySelectorAll(".personas-nav-item").forEach(btn => {
            const on = (btn.dataset.role || "todos") === role;
            btn.classList.toggle("active", on);
            btn.setAttribute("aria-current", on ? "page" : "false");
        });
    }

    document.querySelectorAll(".personas-nav-item").forEach(btn => {
        btn.addEventListener("click", () => {
            const role = btn.dataset.role || "todos";
            currentRoleFilter = role;
            syncBottomNavActive(role);
            closeModalSheet(modalActions);
            backToList();
            applyFiltersAndRender();
        });
    });

    const normalizeText = (str) => {
        return (str || "")
            .toLowerCase()
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "")
            .trim();
    };

    const applyFiltersAndRender = () => {
        const queryNorm = normalizeText(currentSearchQuery);
        const tokens = queryNorm.split(/\s+/).filter(Boolean);

        filteredCustomers = allCustomers.filter(c => {
            const staff = isStaffPerson(c);
            const kind = c.personKind || getPersonKind(c);
            let matchesRole = true;
            if (currentRoleFilter === "web") matchesRole = kind === "web";
            else if (currentRoleFilter === "mostrador") matchesRole = kind === "mostrador";
            else if (currentRoleFilter === "admin") matchesRole = kind === "admin";
            else if (currentRoleFilter === "usuario") matchesRole = !staff;
            if (!matchesRole) return false;
            if (!tokens.length) return true;

            const nameNorm = normalizeText(c.name);
            const emailNorm = isSyntheticPosEmail(c.email) ? "" : normalizeText(c.email);
            const phoneNorm = getPersonPhone(c).replace(/\s+/g, "");
            const kindNorm = normalizeText(kind);

            return tokens.every(token =>
                nameNorm.includes(token) ||
                emailNorm.includes(token) ||
                phoneNorm.includes(token) ||
                kindNorm.includes(token)
            );
        });
        renderCustomerList();
    };

    const onSearchChange = (query) => {
        currentSearchQuery = query || "";
        applyFiltersAndRender();
    };

    document.addEventListener("input", (e) => {
        if (e.target && e.target.id === "header-search-input") {
            onSearchChange(e.target.value);
        }
    });

    document.addEventListener("customer:search", (e) => onSearchChange(e.detail));
    document.addEventListener("user:search", (e) => onSearchChange(e.detail));
    document.addEventListener("header:search", (e) => onSearchChange(e.detail));

    document.addEventListener("customer:filter", (e) => {
        currentRoleFilter = e.detail || "todos";
        syncBottomNavActive(currentRoleFilter);
        applyFiltersAndRender();
    });

    document.addEventListener("user:filter", (e) => {
        const mapped = e.detail === "user" ? "usuario" : (e.detail === "all" ? "todos" : (e.detail || "todos"));
        currentRoleFilter = mapped;
        syncBottomNavActive(currentRoleFilter);
        applyFiltersAndRender();
    });

    // Filtro período Admin
    const refreshAdminView = async () => {
        const customer = allCustomers.find(c => c.id === selectedCustomerId);
        if (!customer || !isStaffPerson(customer)) return;
        const rango = getAdminRango(adminPeriodo, adminPeriodoOffset);
        if (adminPeriodoLabel) adminPeriodoLabel.textContent = rango.label;
        const [salesData, salesHistory, topProduct] = await Promise.all([
            fetchAdminSalesData(customer.id, rango.desde, rango.hasta),
            fetchAdminSalesHistory(customer.id, rango.desde, rango.hasta),
            fetchAdminTopProduct(customer.id, rango.desde, rango.hasta),
        ]);
        cTotalSpent.textContent = formatCurrencyFull(salesData.totalVendido);
        cTotalOrders.textContent = String(salesData.ventasAtendidas);
        cAvgTicket.textContent = formatCurrencyAvg(
            salesData.ventasAtendidas > 0 ? salesData.totalVendido / salesData.ventasAtendidas : 0
        );
        if (cTopProductName) cTopProductName.textContent = topProduct ? topProduct.name : "Sin datos";
        if (cTopProductCount) cTopProductCount.textContent = topProduct ? `${topProduct.veces_vendido} unidades` : "";
        if (cTopProductImg) {
            if (topProduct && topProduct.image_url) {
                cTopProductImg.src = topProduct.image_url;
                cTopProductImg.style.display = "";
            } else {
                cTopProductImg.style.display = "none";
            }
        }
        customer.fetchedOrders = salesHistory;
        renderHistory(salesHistory, true);
    };

    document.querySelectorAll(".periodo-btn").forEach(btn => {
        btn.addEventListener("click", () => {
            document.querySelectorAll(".periodo-btn").forEach(b => b.classList.remove("active"));
            btn.classList.add("active");
            adminPeriodo = btn.dataset.periodo;
            adminPeriodoOffset = 0;
            refreshAdminView();
        });
    });

    document.getElementById("admin-periodo-prev")?.addEventListener("click", () => {
        adminPeriodoOffset--;
        refreshAdminView();
    });

    document.getElementById("admin-periodo-next")?.addEventListener("click", () => {
        adminPeriodoOffset++;
        refreshAdminView();
    });

    btnToggleAllCoffees?.addEventListener("click", () => {
        customerCoffeesExpanded = !customerCoffeesExpanded;
        renderCustomerCoffees(currentCustomerCoffeeOrders);
    });

    btnToggleAllServices?.addEventListener("click", () => {
        customerServicesExpanded = !customerServicesExpanded;
        renderCustomerServices(currentCustomerCoffeeOrders);
    });

    // 8. MENÚ CONTEXTUAL M3 ACCIONES (⋮) Y ACCESO DE LA CUENTA
    btnPersonMore?.addEventListener("click", (e) => {
        e.stopPropagation();
        if (modalActions?.classList.contains("active")) {
            closeModalSheet(modalActions);
            return;
        }

        const customer = allCustomers.find(c => c.id === selectedCustomerId);
        if (!customer) return;

        const phone = getPersonPhone(customer);
        const hasRealEmail = !isSyntheticPosEmail(customer.email);

        if (actWhatsappSub) actWhatsappSub.textContent = phone || "Sin teléfono registrado";
        if (actCallSub) actCallSub.textContent = phone || "Sin teléfono registrado";

        optSell?.classList.toggle("hidden", isStaffPerson(customer));
        optCreateAccess?.classList.toggle("hidden", hasRealEmail);
        optEmail?.classList.toggle("hidden", !hasRealEmail);
        optPush?.classList.toggle("hidden", !hasRealEmail);
        optDeleteClient?.classList.toggle("hidden", isStaffPerson(customer) || customer.id === adminId);
        if (hasRealEmail && actEmailSub) {
            actEmailSub.textContent = customer.email;
        }

        const content = modalActions?.querySelector(".actions-sheet-content");
        if (content) {
            if (window.innerWidth > 768) {
                const rect = btnPersonMore.getBoundingClientRect();
                const rightOffset = Math.max(12, window.innerWidth - rect.right);
                const topOffset = Math.min(window.innerHeight - 340, rect.bottom + 8);
                content.style.top = `${topOffset}px`;
                content.style.right = `${rightOffset}px`;
            } else {
                content.style.top = "";
                content.style.right = "";
            }
        }

        openModalSheet(modalActions);
    });

    modalActions?.addEventListener("click", (e) => {
        if (e.target === modalActions) closeModalSheet(modalActions);
    });

    window.addEventListener("resize", () => {
        if (modalActions?.classList.contains("active")) {
            closeModalSheet(modalActions);
        }
    });

    optSell?.addEventListener("click", () => {
        closeModalSheet(modalActions);
        btnNewSaleForClient?.click();
    });

    optEditClient?.addEventListener("click", () => {
        closeModalSheet(modalActions);
        openEditClientModal({ focusEmail: false });
    });

    optPermissions?.addEventListener("click", () => {
        closeModalSheet(modalActions);
        openModalSheet(modalPermissions);
    });

    optCreateAccess?.addEventListener("click", () => {
        closeModalSheet(modalActions);
        openEditClientModal({ focusEmail: true });
    });

    optDeleteClient?.addEventListener("click", async () => {
        closeModalSheet(modalActions);
        const customer = allCustomers.find(c => c.id === selectedCustomerId);
        if (!customer || isStaffPerson(customer) || customer.id === adminId) return;

        const ok = await showActionConfirm(
            `¿Deseas eliminar a <b>${escHtml(customer.name || "este cliente")}</b>? Dejará de aparecer en la lista de clientes.`
        );
        if (!ok) return;

        try {
            const { error } = await window.supabase
                .from("users")
                .update({ status: "inactivo" })
                .eq("id", customer.id);

            if (error) throw error;

            allCustomers = allCustomers.filter(c => c.id !== customer.id);
            window.__adminCustomers = allCustomers;
            window.__adminUsers = allCustomers;
            refreshNavCounters();
            backToList();
            applyFiltersAndRender();
            showSnack(`Cliente ${customer.name || ""} eliminado`, "success");
        } catch (err) {
            console.error("❌ Error eliminando cliente:", err);
            showSnack("No se pudo eliminar el cliente", "error");
        }
    });

    optCall?.addEventListener("click", () => {
        const customer = allCustomers.find(c => c.id === selectedCustomerId);
        const phone = getPersonPhone(customer);
        if (!phone) {
            showSnack("Este cliente no tiene número de teléfono registrado", "error");
            closeModalSheet(modalActions);
            return;
        }
        closeModalSheet(modalActions);
        window.location.href = `tel:${phone.replace(/\s+/g, "")}`;
    });

    // 9. SEGURIDAD Y PERMISOS
    uStatusToggle?.addEventListener("change", async (e) => {
        const customer = allCustomers.find(c => c.id === selectedCustomerId);
        if (!customer) return;

        const nextChecked = Boolean(e.target.checked);
        const newStatus = nextChecked ? "activo" : "inactivo";
        const ok = await showActionConfirm(
            `¿Deseas ${nextChecked ? "activar" : "desactivar"} la cuenta de <b>${customer.name || "esta persona"}</b>?`
        );

        if (!ok) {
            uStatusToggle.checked = !nextChecked;
            if (uStatusLabel) uStatusLabel.textContent = !nextChecked ? "ACTIVO" : "INACTIVO";
            return;
        }

        try {
            const { error } = await window.supabase
                .from("users")
                .update({ status: newStatus })
                .eq("id", customer.id);

            if (error) throw error;

            customer.status = newStatus;
            if (uStatusLabel) uStatusLabel.textContent = nextChecked ? "ACTIVO" : "INACTIVO";
            showSnack(`Estado de la cuenta actualizado a ${newStatus}`, "success");
        } catch (err) {
            console.error("Error actualizando estado:", err);
            uStatusToggle.checked = !nextChecked;
            if (uStatusLabel) uStatusLabel.textContent = !nextChecked ? "ACTIVO" : "INACTIVO";
            showSnack("No se pudo actualizar el estado", "error");
        }
    });

    btnSaveChanges?.addEventListener("click", async () => {
        const customer = allCustomers.find(c => c.id === selectedCustomerId);
        if (!customer) return;

        const nameVal = editCName?.value.trim() || "";
        const emailVal = editCEmail?.value.trim() || "";
        const phoneVal = editCPhone?.value.trim() || "";
        const countryVal = editCCountry?.value.trim() || "Honduras";

        if (!nameVal) {
            showSnack("El nombre es obligatorio", "error");
            editCName?.focus();
            return;
        }
        if (emailVal && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailVal)) {
            showSnack("Ingresa un correo electrónico válido", "error");
            editCEmail?.focus();
            return;
        }

        const chosen = uRoleSelect?.value || "cliente";
        const newRol = chosen === "admin"
            ? "admin"
            : (customer.rol === "admin" ? "cliente" : (customer.rol || "cliente"));

        const ok = await showActionConfirm(`¿Deseas actualizar los datos de <b>${nameVal}</b>?`);
        if (!ok) return;

        const payload = {
            name: nameVal,
            phone: phoneVal || null,
            country: countryVal,
            rol: newRol
        };
        const currentEmail = String(customer.email || "").trim().toLowerCase();
        if (emailVal && emailVal.toLowerCase() !== currentEmail) {
            payload.email = emailVal;
        }

        try {
            const { error } = await window.supabase
                .from("users")
                .update(payload)
                .eq("id", customer.id);

            if (error) throw error;

            customer.name = nameVal;
            customer.phone = phoneVal;
            customer.displayPhone = phoneVal || getPersonPhone(customer);
            customer.country = countryVal;
            customer.rol = newRol;
            if (payload.email) customer.email = payload.email;
            customer.personKind = getPersonKind(customer);

            closeModalSheet(modalEditClient);
            refreshNavCounters();
            applyFiltersAndRender();
            selectCustomer(customer, { keepTab: true });
            showSnack(`Datos de ${customer.name || "la cuenta"} actualizados`, "success");
        } catch (err) {
            console.error("Error guardando cambios:", err);
            showSnack("Error al actualizar usuario", "error");
        }
    });

    btnResetPass?.addEventListener("click", async () => {
        const customer = allCustomers.find(c => c.id === selectedCustomerId);
        if (!customer) return;
        if (isSyntheticPosEmail(customer.email)) {
            showSnack("Este cliente de mostrador no tiene correo real registrado", "warn");
            return;
        }

        const ok = await showActionConfirm(`¿Enviar correo de restablecimiento de contraseña a <b>${customer.email}</b>?`);
        if (!ok) return;

        try {
            const { error } = await window.supabase.auth.resetPasswordForEmail(customer.email, {
                redirectTo: window.location.origin + "/pages/auth/actualizar-password.html"
            });
            if (error) throw error;
            showSnack("Correo de recuperación enviado con éxito", "success");
        } catch (err) {
            console.error("Error enviando reset:", err);
            showSnack("No se pudo enviar el correo de recuperación", "error");
        }
    });

    // 10. CONTACTO MULTICANAL (WHATSAPP, EMAIL, PUSH)
    const showSnack = (text, type = "success") => {
        const snack = document.getElementById("snackbar");
        if (!snack) return;
        snack.textContent = text;
        snack.className = "snackbar show";
        snack.classList.add(type);
        setTimeout(() => snack.classList.remove("show", "success", "error", "warn"), 3500);
    };

    const showActionConfirm = (text) => {
        return new Promise((resolve) => {
            const snack = document.getElementById("confirm-snackbar");
            const label = document.getElementById("confirm-text");
            const btnOk = document.getElementById("btn-confirm-ok");
            const btnCancel = document.getElementById("btn-confirm-cancel");

            if (!snack || !label || !btnOk || !btnCancel) return resolve(false);

            label.innerHTML = text;

            const cleanup = (result) => {
                btnOk.replaceWith(btnOk.cloneNode(true));
                btnCancel.replaceWith(btnCancel.cloneNode(true));
                snack.classList.remove("active");
                setTimeout(() => snack.classList.add("hidden"), 300);
                resolve(result);
            };

            snack.classList.remove("hidden");
            requestAnimationFrame(() => requestAnimationFrame(() => snack.classList.add("active")));

            document.getElementById("btn-confirm-ok").onclick = () => cleanup(true);
            document.getElementById("btn-confirm-cancel").onclick = () => cleanup(false);
        });
    };

    const openWhatsAppModal = (customer) => {
        const nameSpan = document.getElementById("whatsapp-client-name");
        const phoneSpan = document.getElementById("whatsapp-client-phone");
        const msg = document.getElementById("whatsapp-message");
        if (nameSpan) nameSpan.textContent = customer.name || "Cliente";
        if (phoneSpan) phoneSpan.textContent = getPersonPhone(customer) || "—";
        if (msg) msg.value = "";
        openModalSheet(modalWhatsapp);
        setTimeout(() => msg?.focus(), 180);
    };

    const handleSendPush = async () => {
        const title = inputTitle.value.trim();
        const message = inputMessage.value.trim();
        if (!title || !message) {
            showSnack("Por favor completa el título y el mensaje", "error");
            return;
        }
        if (!selectedCustomerId) {
            showSnack("No hay un cliente seleccionado", "error");
            return;
        }

        try {
            sendPush.disabled = true;
            sendPush.innerHTML = `<span class="material-symbols-outlined rotating">sync</span><span>Enviando...</span>`;
            const { error } = await window.supabase
                .from("notifications")
                .insert([{
                    user_id: selectedCustomerId,
                    title,
                    message,
                    type: "push_admin",
                    is_read: false,
                    push_sent: false
                }]);
            if (error) throw error;

            inputTitle.value = "";
            inputMessage.value = "";
            showSnack("Notificación enviada con éxito", "success");
            closeModalSheet(modalPush);
        } catch (err) {
            console.error("Error enviando push:", err);
            showSnack("Error: " + (err.message || "No se pudo enviar la notificación"), "error");
        } finally {
            sendPush.disabled = false;
            sendPush.innerHTML = `<span class="material-symbols-outlined">send</span><span>Enviar Notificación</span>`;
        }
    };

    optWhatsApp?.addEventListener("click", () => {
        const customer = allCustomers.find(c => c.id === selectedCustomerId);
        if (!getPersonPhone(customer)) {
            showSnack("Este cliente no tiene número de teléfono registrado", "error");
            closeModalSheet(modalActions);
            return;
        }
        closeModalSheet(modalActions);
        openWhatsAppModal(customer);
    });

    optEmail?.addEventListener("click", () => {
        const customer = allCustomers.find(c => c.id === selectedCustomerId);
        if (customer?.email && !isSyntheticPosEmail(customer.email)) {
            window.open(`mailto:${customer.email}`, "_blank");
        } else {
            showSnack("Este cliente no tiene correo electrónico real registrado", "warn");
        }
        closeModalSheet(modalActions);
    });

    optPush?.addEventListener("click", () => {
        closeModalSheet(modalActions);
        openModalSheet(modalPush);
    });

    closePush?.addEventListener("click", () => closeModalSheet(modalPush));
    cancelPush?.addEventListener("click", () => closeModalSheet(modalPush));
    sendPush?.addEventListener("click", handleSendPush);
    modalPush?.addEventListener("click", (e) => {
        if (e.target === modalPush) closeModalSheet(modalPush);
    });

    document.getElementById("close-whatsapp-modal")?.addEventListener("click", () => closeModalSheet(modalWhatsapp));
    document.getElementById("cancel-whatsapp")?.addEventListener("click", () => closeModalSheet(modalWhatsapp));
    modalWhatsapp?.addEventListener("click", (e) => {
        if (e.target === modalWhatsapp) closeModalSheet(modalWhatsapp);
    });

    document.getElementById("send-whatsapp")?.addEventListener("click", async () => {
        const customer = allCustomers.find(c => c.id === selectedCustomerId);
        const phone = getPersonPhone(customer);
        const message = document.getElementById("whatsapp-message")?.value.trim();
        if (!message) return showSnack("Escribe un mensaje", "error");
        if (!phone) return showSnack("No hay teléfono", "error");

        try {
            const cleanPhone = phone.replace(/\D/g, "");
            const hasCountryCode = phone.trim().startsWith("+");
            const fullNumber = hasCountryCode ? cleanPhone : `504${cleanPhone}`;
            const useDirect = window.location.protocol === "http:" || ["localhost", "127.0.0.1"].includes(window.location.hostname);
            const waApi = useDirect ? "http://140.238.65.234:8080" : "https://cafe-cortero.vercel.app/api/wa-proxy";
            const waInstance = localStorage.getItem("cortero_wa_instance_name") || "CafeCortero";
            const waKey = "429683C4C977415CAAFCCE10F7D57E11";

            const res = await fetch(`${waApi}/message/sendText/${waInstance}`, {
                method: "POST",
                headers: { "Content-Type": "application/json", apikey: waKey },
                body: JSON.stringify({ number: fullNumber, text: message })
            });

            if (!res.ok) throw new Error("HTTP " + res.status);
            showSnack("WhatsApp enviado con éxito", "success");
            closeModalSheet(modalWhatsapp);
        } catch (err) {
            console.error("Error al enviar WhatsApp:", err);
            showSnack("Error al enviar WhatsApp", "error");
        }
    });

    // Navegación atrás (cierra Bottom Sheet activo limpiamente)
    window.addEventListener("popstate", () => {
        if (modalWhatsapp?.classList.contains("active")) {
            closeModalSheet(modalWhatsapp);
            return;
        }
        if (modalPush?.classList.contains("active")) {
            closeModalSheet(modalPush);
            return;
        }
        if (modalEditClient?.classList.contains("active")) {
            closeModalSheet(modalEditClient);
            return;
        }
        if (modalActions?.classList.contains("active")) {
            closeModalSheet(modalActions);
            return;
        }

        const params = new URLSearchParams(window.location.search);
        const id = params.get("id");
        if (id) {
            const customer = allCustomers.find(c => c.id === id);
            if (customer) selectCustomer(customer);
        } else if (selectedCustomerId) {
            backToList();
        }
    });

    init();
};

if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initAdminClientes);
} else {
    initAdminClientes();
}
