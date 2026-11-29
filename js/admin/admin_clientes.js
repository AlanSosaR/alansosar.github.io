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
    const tabBtnPermissions = document.getElementById("tab-btn-permissions");
    const tabPanelActivity = document.getElementById("tab-panel-activity");
    const tabPanelPermissions = document.getElementById("tab-panel-permissions");
    const historyList = document.getElementById("history-list");
    const btnVerTodoHistory = document.getElementById("btn-ver-todo-history");
    const btnNewSaleForClient = document.getElementById("btnNewSaleForClient");
    const btnNewSaleText = document.getElementById("btn-new-sale-text");

    // Bottom Sheet Acciones + Tab Datos y permisos
    const modalActions = document.getElementById("modal-actions");
    const optWhatsApp = document.getElementById("opt-whatsapp");
    const optCall = document.getElementById("opt-call");
    const optEmail = document.getElementById("opt-email");
    const optPush = document.getElementById("opt-push");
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
    let showAllHistory = false;
    let sheetCloseTimer = null;

    let currentSearchQuery = "";
    let currentRoleFilter = "todos";

    let adminId = null;
    let adminPeriodo = "semana";
    let adminPeriodoOffset = 0;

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

    function formatOrderDate(dateStr) {
        if (!dateStr) return "—";
        const d = new Date(dateStr);
        if (Number.isNaN(d.getTime())) return "—";
        return d
            .toLocaleDateString("es-HN", { day: "2-digit", month: "short", year: "numeric" })
            .replace(/\s+de\s+/gi, " ")
            .replace(/\./g, "");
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

            allCustomers = users.map(u => {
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
                .select("id, total, status, order_number, created_at")
                .eq("user_id", userId)
                .order("created_at", { ascending: false });

            if (error) throw error;

            const totalNum = (orders || []).reduce((acc, o) => acc + (parseFloat(o.total) || 0), 0);
            return {
                totalNum,
                totalOrders: (orders || []).length,
                orders: orders || []
            };
        } catch (err) {
            console.error("Error fetching stats:", err);
            return { totalNum: 0, totalOrders: 0, orders: [] };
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
        } else if (adminId && window.innerWidth >= 1025) {
            const firstMatch = filteredCustomers[0] || allCustomers[0];
            if (firstMatch) setTimeout(() => selectCustomer(firstMatch), 80);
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
        const isPerms = tabName === "permissions";

        tabBtnActivity?.classList.toggle("active", !isPerms);
        tabBtnActivity?.setAttribute("aria-selected", String(!isPerms));
        tabBtnPermissions?.classList.toggle("active", isPerms);
        tabBtnPermissions?.setAttribute("aria-selected", String(isPerms));

        tabPanelActivity?.classList.toggle("hidden", isPerms);
        tabPanelPermissions?.classList.toggle("hidden", !isPerms);

        btnNewSaleForClient?.classList.toggle("hidden", isPerms);
        btnEditClientData?.classList.toggle("hidden", !isPerms);

        if (!isPerms) closeRoleDropdown();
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
        window.__selectCustomer = selectCustomer;
        window.__selectUser = selectCustomer;
        selectedCustomerId = customer.id;
        showAllHistory = false;
        if (!keepTab) {
            setActiveDetailTab("activity");
        }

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

        renderCustomerList();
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

        const isAdmin = isStaffPerson(customer);
        const kind = customer.personKind || getPersonKind(customer);
        const badge = getBadgeMeta(kind);

        if (cName) cName.textContent = customer.name || "Sin nombre";
        if (cDetailBadge) {
            cDetailBadge.textContent = badge.label;
            cDetailBadge.className = `persona-badge ${badge.cls}`;
        }
        if (cRegDate) {
            cRegDate.textContent = formatShortMonthYear(customer.created_at);
        }

        const firstName = (customer.name || "cliente").trim().split(/\s+/)[0];
        if (btnNewSaleText) {
            btnNewSaleText.textContent = `Vender a ${firstName}`;
        }

        if (adminPeriodoFilter) adminPeriodoFilter.classList.toggle("hidden", !isAdmin);
        if (adminStatTopProduct) adminStatTopProduct.classList.toggle("hidden", !isAdmin);

        document.getElementById("c-stat-label-spent").textContent = isAdmin ? "TOTAL VENDIDO" : "GASTO TOTAL";
        document.getElementById("c-stat-label-orders").textContent = isAdmin ? "VENTAS" : "PEDIDOS";
        document.getElementById("c-stat-label-reg").textContent = "DESDE";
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
            cTotalSpent.textContent = formatCurrencyFull(stats.totalNum);
            cTotalOrders.textContent = String(stats.totalOrders);
            cAvgTicket.textContent = formatCurrencyAvg(
                stats.totalOrders > 0 ? stats.totalNum / stats.totalOrders : 0
            );
            customer.fetchedOrders = stats.orders;
            renderHistory(stats.orders, false);
        }

        if (detailScrollEl) detailScrollEl.style.opacity = "1";
    };

    const renderHistory = (items = [], isAdminMode = false) => {
        if (!historyList) return;
        historyList.innerHTML = "";

        if (items.length === 0) {
            if (btnVerTodoHistory) btnVerTodoHistory.classList.add("hidden");
            historyList.innerHTML = `<div style="text-align:center; padding: 28px 12px; color: #6B6B6B; font-size: 13px;">Sin historial registrado</div>`;
            return;
        }

        if (btnVerTodoHistory) {
            btnVerTodoHistory.classList.remove("hidden");
            btnVerTodoHistory.textContent = (items.length > 3 && showAllHistory) ? "Ver menos" : "Ver todo";
        }

        const visibleItems = (items.length > 3 && !showAllHistory) ? items.slice(0, 3) : items;
        visibleItems.forEach(item => {
            const row = document.createElement("div");
            row.className = "person-order-row";

            const title = isAdminMode
                ? (item.order_number !== "—" ? `Venta #${item.order_number}` : "Venta rápida")
                : `Pedido #${item.order_number || "—"}`;
            const rawDate = isAdminMode ? `${item.fecha}T00:00:00` : item.created_at;
            const dateStr = formatOrderDate(rawDate);
            const amount = formatCurrencyFull(isAdminMode ? item.monto : item.total);
            const statusMeta = getOrderStatusMeta(item.status === "—" ? "" : item.status);

            row.innerHTML = `
                <div class="person-order-icon">
                    <span class="material-symbols-outlined">receipt_long</span>
                </div>
                <div class="person-order-main">
                    <div class="person-order-title">${title}</div>
                    <div class="person-order-date">${dateStr}</div>
                </div>
                <div class="person-order-right">
                    <div class="person-order-amount">${amount}</div>
                    ${statusMeta.label !== "—" ? `<span class="order-status-pill ${statusMeta.cls}">${statusMeta.label}</span>` : ""}
                </div>
            `;

            const targetOrderId = isAdminMode ? (item.hasOrder ? item.order_id : null) : item.id;
            if (targetOrderId) {
                row.onclick = () => {
                    window.location.href = `/pages/admin/admin-pedido-detalle.html?id=${targetOrderId}`;
                };
            } else {
                row.style.cursor = "default";
            }

            historyList.appendChild(row);
        });
    };

    const backToList = () => {
        selectedCustomerId = null;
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
        sheetCloseTimer = setTimeout(() => {
            if (!selectedCustomerId) {
                customerDetail?.classList.add("hidden");
                detailScrim?.classList.add("hidden");
                if (window.innerWidth > 1024) {
                    noSelection?.classList.remove("hidden");
                }
            }
        }, 280);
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
    attachSwipeClose(modalEditClient, () => closeModalSheet(modalEditClient));

    tabBtnActivity?.addEventListener("click", () => setActiveDetailTab("activity"));
    tabBtnPermissions?.addEventListener("click", () => setActiveDetailTab("permissions"));
    btnEditClientData?.addEventListener("click", () => openEditClientModal({ focusEmail: false }));
    btnCreateAccess?.addEventListener("click", () => openEditClientModal({ focusEmail: true }));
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

    btnVerTodoHistory?.addEventListener("click", () => {
        const customer = allCustomers.find(c => c.id === selectedCustomerId);
        if (!customer) return;
        const ordersArr = customer.fetchedOrders || [];
        if (ordersArr.length > 3) {
            showAllHistory = !showAllHistory;
            renderHistory(ordersArr, isStaffPerson(customer));
        } else if (customer.name) {
            window.location.href = `/pages/admin/admin-pedidos.html?q=${encodeURIComponent(customer.name)}`;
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

    // 8. BOTTOM SHEET ACCIONES (⋮) Y ACCESO DE LA CUENTA
    btnPersonMore?.addEventListener("click", () => {
        const customer = allCustomers.find(c => c.id === selectedCustomerId);
        if (!customer) return;

        const phone = getPersonPhone(customer);
        const hasRealEmail = !isSyntheticPosEmail(customer.email);

        if (actWhatsappSub) actWhatsappSub.textContent = phone || "Sin teléfono registrado";
        if (actCallSub) actCallSub.textContent = phone || "Sin teléfono registrado";

        optEmail?.classList.toggle("hidden", !hasRealEmail);
        optPush?.classList.toggle("hidden", !hasRealEmail);
        if (hasRealEmail && actEmailSub) {
            actEmailSub.textContent = customer.email;
        }

        openModalSheet(modalActions);
    });

    modalActions?.addEventListener("click", (e) => {
        if (e.target === modalActions) closeModalSheet(modalActions);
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
