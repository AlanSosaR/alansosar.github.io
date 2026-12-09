console.log("🧭 header.js — UI CORE LIMPIO (CON HOOKS COMPLETOS)");

import { initNotifications } from "../core/notifications.js";

if (!window.__HEADER_CORE_LOADED__) {
  window.__HEADER_CORE_LOADED__ = true;

  const $ = (id) => document.getElementById(id);

  /* =====================================================
     PWA — CONTROL DE INSTALACIÓN
  ===================================================== */
  let deferredPrompt = null;

  window.addEventListener('beforeinstallprompt', (e) => {
    console.log("PWA: Evento beforeinstallprompt capturado");
    e.preventDefault();
    deferredPrompt = e;
    const installBtn = document.getElementById("pwa-install-btn");
    if (installBtn) {
      installBtn.classList.remove("hidden");
    }
    const homeInstallBtn = document.getElementById("home-pc-install-btn");
    if (homeInstallBtn) {
      homeInstallBtn.classList.remove("hidden");
    }
  });

  window.addEventListener('appinstalled', (evt) => {
    console.log('PWA: Aplicación instalada exitosamente');
    const installBtn = document.getElementById("pwa-install-btn");
    if (installBtn) {
      installBtn.classList.add("hidden");
    }
    const homeInstallBtn = document.getElementById("home-pc-install-btn");
    if (homeInstallBtn) {
      homeInstallBtn.classList.add("hidden");
    }
  });

  /* =====================================================
     HELPERS — USUARIO
  ===================================================== */
  function getUserCache() {
    try {
      const u = JSON.parse(localStorage.getItem("cortero_user"));
      if (u) return u;
      if (localStorage.getItem("cortero_logged") !== "1") return null;
      return null;
    } catch {
      return null;
    }
  }

  /* =====================================================
     🔔 BADGE GLOBAL (MENÚ + AVATAR)
  ===================================================== */
  function toggleGlobalNotificationDot(show) {
    const menuBadge = $("menu-notification-badge");
    const avatarBadge = $("avatar-notification-badge");

    [menuBadge, avatarBadge].forEach(badge => {
      if (!badge) return;
      badge.classList.toggle("hidden", !show);
    });
  }

  window.toggleGlobalNotificationDot = toggleGlobalNotificationDot;

  /* =====================================================
     📦 BADGES — PEDIDOS (ADMIN / CLIENTE)
  ===================================================== */
  function setAdminOrdersCount(count) {
    const badge = $("admin-orders-count");
    if (!badge) return;

    const total = Number(count) || 0;
    badge.textContent = total > 99 ? "99+" : String(total);
    badge.classList.toggle("hidden", total <= 0);
  }

  function setMyOrdersCount(count) {
    const badge = $("my-orders-count");
    if (!badge) return;

    badge.textContent = count;
    badge.classList.toggle("hidden", count === 0);
  }

  window.setAdminOrdersCount = setAdminOrdersCount;
  window.setMyOrdersCount = setMyOrdersCount;

  /* =====================================================
     💬 BADGE — WHATSAPP
  ===================================================== */
  function setWaNotifCount(count) {
    const badge = $("wa-notif-count");
    if (!badge) return;
    badge.textContent = count;
    badge.classList.toggle("hidden", count === 0);
  }

  window.setWaNotifCount = setWaNotifCount;

  /* =====================================================
     🛒 CARRITO
  ===================================================== */
  function updateCartCount() {
    const badge = $("cart-count");
    if (!badge) return;

    try {
      const cart = JSON.parse(localStorage.getItem("cafecortero_cart")) || [];
      badge.textContent = cart.reduce((a, i) => a + Number(i.qty || 0), 0);
    } catch {
      badge.textContent = "0";
    }
  }

  function updateHeaderCartTitle() {
    const label = $("count-items");
    if (!label) return;

    try {
      const cart = JSON.parse(localStorage.getItem("cafecortero_cart")) || [];
      const count = Array.isArray(cart) ? cart.length : 0;
      if (count > 0) {
        label.textContent = `${count} ${count === 1 ? "producto" : "productos"}`;
        label.classList.remove("hidden");
      } else {
        label.textContent = "";
        label.classList.add("hidden");
      }
    } catch {
      label.textContent = "";
      label.classList.add("hidden");
    }
  }

  /* =====================================================
     PERFIL + ROLES + NOTIFICACIÓN CONTEXTUAL
  ===================================================== */
  function syncUserUI() {
    const user = getUserCache();
    const header = document.querySelector(".header-fixed");
    const drawer = $("user-drawer");
    const notif = $("drawer-notification");

    if (!header || !drawer) return;

    // -----------------------------
    // USUARIO NO LOGUEADO
    // -----------------------------
    if (!user) {
      header.classList.add("no-user");
      header.classList.remove("logged");
      drawer.classList.add("no-user");
      drawer.classList.remove("logged");

      document.querySelectorAll(".logged").forEach(el => el.classList.add("hidden"));
      document.querySelectorAll(".no-user").forEach(el => el.classList.remove("hidden"));

      toggleGlobalNotificationDot(false);
      setAdminOrdersCount(0);
      setMyOrdersCount(0);

      if (notif) notif.classList.add("hidden");
      syncAttendantHeader(null);
      syncActiveDrawerItem();
      syncHomePcUserMenu(null);
      return;
    }

    // -----------------------------
    // USUARIO LOGUEADO
    // -----------------------------
    header.classList.add("logged");
    header.classList.remove("no-user");
    drawer.classList.add("logged");
    drawer.classList.remove("no-user");

    document.querySelectorAll(".logged").forEach(el => el.classList.remove("hidden"));
    document.querySelectorAll(".no-user").forEach(el => el.classList.add("hidden"));

    $("avatar-user") &&
      ($("avatar-user").src = user.photo_url || "/imagenes/barista.png");
    $("avatar-user-drawer") &&
      ($("avatar-user-drawer").src = user.photo_url || "/imagenes/barista.png");

    $("drawer-name") && ($("drawer-name").textContent = user.name || "Usuario");
    $("drawer-email") && ($("drawer-email").textContent = user.email || "");

    const isAdmin = user.rol === "admin";

    document.querySelectorAll(".admin-only").forEach(el =>
      el.classList.toggle("hidden", !isAdmin)
    );
    document.querySelectorAll(".client-only").forEach(el =>
      el.classList.toggle("hidden", isAdmin)
    );

    // -----------------------------
    // 🔔 NOTIFICACIÓN CONTEXTUAL
    // -----------------------------
    if (notif) {
      notif.href = isAdmin
        ? "/pages/admin/admin-pedidos.html"
        : "/pages/profile/mis-pedidos.html";

      notif.onclick = () => {
        if (isAdmin) return;
        document.dispatchEvent(
          new CustomEvent("notification:opened", {
            detail: { role: user.rol }
          })
        );
      };
    }

    // -----------------------------
    // ☕ PÍLDORA ATENDIDO POR (ADMIN POS / BARISTA) EN HEADER
    // -----------------------------
    syncAttendantHeader(user);
    syncActiveDrawerItem();
    syncHomePcUserMenu(user);
  }

  function syncHomePcInstallBtnVisibility() {
    const pwaInstallBtn = $("pwa-install-btn");
    const homeInstallBtn = $("home-pc-install-btn");
    if (!homeInstallBtn) return;
    const shouldHide = !pwaInstallBtn || pwaInstallBtn.classList.contains("hidden");
    homeInstallBtn.classList.toggle("hidden", shouldHide);
  }

  function syncHomePcUserMenu(user) {
    const userBtn = $("home-pc-user-btn");
    const userNameEl = $("home-pc-user-name");
    const dropdown = $("home-pc-user-dropdown");
    const avatarEl = $("home-pc-avatar");
    const fallbackIconEl = $("home-pc-user-fallback-icon");
    if (!userBtn || !userNameEl) return;

    if (!user) {
      userNameEl.textContent = "Iniciar sesión";
      userBtn.dataset.logged = "0";
      userBtn.setAttribute("aria-expanded", "false");
      dropdown?.classList.add("hidden");
      avatarEl?.classList.add("hidden");
      fallbackIconEl?.classList.remove("hidden");
    } else {
      const firstName = (user.name || "Usuario").trim().split(/\s+/)[0] || "Usuario";
      userNameEl.textContent = firstName;
      userBtn.dataset.logged = "1";
      if (avatarEl) {
        avatarEl.src = user.photo_url || "/imagenes/barista.png";
        avatarEl.classList.remove("hidden");
      }
      fallbackIconEl?.classList.add("hidden");
    }
    syncHomePcInstallBtnVisibility();
  }

  function bindHomePcHeaderEvents() {
    const userWrap = $("home-pc-user-wrap");
    const userBtn = $("home-pc-user-btn");
    const dropdown = $("home-pc-user-dropdown");

    if (userBtn && userBtn.dataset.bound !== "1") {
      userBtn.dataset.bound = "1";
      userBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        if (userBtn.dataset.logged !== "1") {
          location.href = "/pages/auth/login.html";
          return;
        }
        syncHomePcInstallBtnVisibility();
        const isHidden = dropdown?.classList.toggle("hidden");
        userBtn.setAttribute("aria-expanded", isHidden ? "false" : "true");
      });
    }

    const closeDropdown = () => {
      if (dropdown && !dropdown.classList.contains("hidden")) {
        dropdown.classList.add("hidden");
        userBtn?.setAttribute("aria-expanded", "false");
      }
    };

    if (!window.__HOME_PC_MENU_EVENTS__) {
      window.__HOME_PC_MENU_EVENTS__ = true;
      document.addEventListener("click", (e) => {
        if (!userWrap || !userWrap.contains(e.target)) {
          closeDropdown();
        }
      });
      document.addEventListener("keydown", (e) => {
        if (e.key === "Escape") {
          closeDropdown();
        }
      });
    }

    const logoutPcBtn = $("home-pc-logout-btn");
    if (logoutPcBtn && logoutPcBtn.dataset.bound !== "1") {
      logoutPcBtn.dataset.bound = "1";
      logoutPcBtn.addEventListener("click", () => {
        closeDropdown();
        $("logout-btn")?.click();
      });
    }

    const installPcBtn = $("home-pc-install-btn");
    if (installPcBtn && installPcBtn.dataset.bound !== "1") {
      installPcBtn.dataset.bound = "1";
      installPcBtn.addEventListener("click", () => {
        closeDropdown();
        $("pwa-install-btn")?.click();
      });
    }

    const homeNav = $("home-pc-nav");
    if (homeNav && homeNav.dataset.bound !== "1") {
      homeNav.dataset.bound = "1";
      homeNav.querySelectorAll(".home-pc-nav-link[data-section]").forEach((link) => {
        link.addEventListener("click", () => {
          homeNav.querySelectorAll(".home-pc-nav-link").forEach((el) => el.classList.remove("active"));
          link.classList.add("active");
        });
      });
    }
  }

  function syncAttendantHeader(currentUser) {
    const clientSlot = $("header-pos-client-slot");
    if (!clientSlot) return;
    clientSlot.innerHTML = "";
    document.body.classList.remove("has-attendant-pill");
    syncDrawerSide();
  }
  window.syncAttendantHeader = syncAttendantHeader;

  /* =====================================================
     DRAWER
  ===================================================== */
  function normalizeDrawerPath(pathname) {
    if (!pathname || pathname === "/" || pathname === "/pages/home" || pathname === "/pages/home/") {
      return "/pages/home/index.html";
    }
    return pathname;
  }

  function isDrawerItemVisible(link, drawer) {
    if (!link || !drawer) return false;
    if (link.closest(".hidden")) return false;
    const isLogged = drawer.classList.contains("logged");
    if (isLogged && link.closest(".no-user")) return false;
    if (!isLogged && link.closest(".logged")) return false;
    return true;
  }

  function syncActiveDrawerItem(targetHref) {
    const drawer = $("user-drawer");
    if (!drawer) return;

    drawer.querySelectorAll(".user-drawer-item").forEach((el) => {
      el.classList.remove("active");
      el.removeAttribute("aria-current");
    });

    let currentUrl = window.location;
    if (typeof targetHref === "string" && targetHref.trim()) {
      try {
        currentUrl = new URL(targetHref, window.location.origin);
      } catch {
        currentUrl = window.location;
      }
    }

    const currentPath = normalizeDrawerPath(currentUrl.pathname);
    const currentHash = currentUrl.hash || "";

    const visibleLinks = Array.from(drawer.querySelectorAll("a.user-drawer-item")).filter(
      (link) => isDrawerItemVisible(link, drawer)
    );

    const parsedLinks = visibleLinks.map((link) => {
      const url = new URL(link.getAttribute("href") || "", window.location.origin);
      return {
        link,
        path: normalizeDrawerPath(url.pathname),
        hash: url.hash || ""
      };
    });

    let match = null;

    if (currentHash) {
      match =
        parsedLinks.find((item) => item.path === currentPath && item.hash === currentHash)?.link ||
        null;
    }

    if (!match) {
      match =
        parsedLinks.find((item) => !item.hash && item.path === currentPath)?.link ||
        (currentPath === "/pages/admin/admin-usuarios.html"
          ? parsedLinks.find((item) => item.path === "/pages/admin/admin-clientes.html")?.link || null
          : null) ||
        (currentPath.startsWith("/pages/admin/finanzas/")
          ? parsedLinks.find((item) => item.path === "/pages/admin/finanzas/index.html")?.link || null
          : null);
    }

    if (!match && !drawer.classList.contains("logged") && currentPath === "/pages/home/index.html" && !currentHash) {
      match =
        parsedLinks.find(
          (item) => item.path === "/pages/home/index.html" && item.hash === "#productos"
        )?.link || null;
    }

    if (match) {
      match.classList.add("active");
      match.setAttribute("aria-current", "page");
    }
  }

  function syncModuleHeaderTitle() {
    const titleEl = $("header-page-title");
    if (!titleEl) return;

    const path = window.location.pathname.toLowerCase();
    const mode = window.PAGE_MODE || "";

    let title = "";
    if (path.includes("admin-pedidos") || mode === "admin-pedidos") {
      title = "Pedidos";
    } else if (
      path.includes("admin-clientes") ||
      path.includes("admin-usuarios") ||
      mode === "admin-clientes" ||
      mode === "admin-usuarios" ||
      mode === "admin-personas"
    ) {
      title = "Clientes";
    } else if (path.includes("admin-productos") || mode === "admin-products") {
      title = "Productos";
    } else if (path.includes("admin-whatsapp") || mode === "admin-whatsapp") {
      title = "WhatsApp";
    } else if (path.includes("admin-configuracion") || mode === "admin-config") {
      title = "Configuración del sitio";
    } else if (path.includes("finanzas") || mode.startsWith("finanzas")) {
      title = "Finanzas";
    } else if (path.includes("mis-pedidos") || mode === "mis-pedidos") {
      title = "Mis pedidos";
    }

    if (title) {
      titleEl.textContent = title;
      document.body.classList.add("header-clean-search");
    }
  }

  function syncDrawerSide(triggerEl) {
    const drawer = $("user-drawer");
    if (!drawer) return false;

    let shouldOpenRight = false;
    if (window.innerWidth >= 769) {
      let refBtn = null;
      if (triggerEl && typeof triggerEl.getBoundingClientRect === "function") {
        const rect = triggerEl.getBoundingClientRect();
        if (rect.width > 0) refBtn = triggerEl;
      }

      if (!refBtn) {
        const pillBtn = document.querySelector("#header-pos-client-slot .pos-selected-client");
        const userBtn = $("btn-header-user");
        const menuToggle = $("menu-toggle");
        const pillRect = pillBtn ? pillBtn.getBoundingClientRect() : null;
        const userRect = userBtn ? userBtn.getBoundingClientRect() : null;
        const menuRect = menuToggle ? menuToggle.getBoundingClientRect() : null;
        if (pillRect && pillRect.width > 0 && (!menuRect || menuRect.width === 0)) {
          refBtn = pillBtn;
        } else if (userRect && userRect.width > 0 && (!menuRect || menuRect.width === 0)) {
          refBtn = userBtn;
        } else if (menuRect && menuRect.width > 0) {
          refBtn = menuToggle;
        } else if (pillRect && pillRect.width > 0) {
          refBtn = pillBtn;
        } else if (userRect && userRect.width > 0) {
          refBtn = userBtn;
        }
      }

      if (refBtn) {
        const rect = refBtn.getBoundingClientRect();
        if (rect.width > 0 && (rect.left + rect.width / 2) > (window.innerWidth / 2)) {
          shouldOpenRight = true;
        }
      }
    }

    if (drawer.classList.contains("drawer-right") !== shouldOpenRight) {
      if (!drawer.classList.contains("open")) {
        drawer.style.transition = "none";
        drawer.classList.toggle("drawer-right", shouldOpenRight);
        void drawer.offsetWidth;
        drawer.style.transition = "";
      } else {
        drawer.classList.toggle("drawer-right", shouldOpenRight);
      }
    }
    return shouldOpenRight;
  }

  function openDrawer(triggerEl) {
    const drawer = $("user-drawer");
    const scrim = $("user-scrim");
    if (!drawer || !scrim) return;

    if (drawer.classList.contains("open")) return;
    syncDrawerSide(triggerEl);
    drawer.classList.add("open");
    scrim.classList.add("open");
    drawer.setAttribute("aria-hidden", "false");
    $("menu-toggle")?.setAttribute("aria-expanded", "true");
    $("btn-header-user")?.setAttribute("aria-expanded", "true");
    document.body.style.overflow = "hidden";
    document.documentElement.style.overflow = "hidden";
  }

  function closeDrawer() {
    const drawer = $("user-drawer");
    const scrim = $("user-scrim");
    if (!drawer || !scrim) return;

    drawer.classList.remove("open");
    scrim.classList.remove("open");
    drawer.setAttribute("aria-hidden", "true");
    $("menu-toggle")?.setAttribute("aria-expanded", "false");
    $("btn-header-user")?.setAttribute("aria-expanded", "false");
    document.body.style.overflow = "";
    document.documentElement.style.overflow = "";
  }

  function toggleDrawer(triggerEl) {
    const drawer = $("user-drawer");
    if (!drawer) return;
    drawer.classList.contains("open") ? closeDrawer() : openDrawer(triggerEl);
  }

  /* =====================================================
     INIT HEADER
  ===================================================== */
  let HEADER_INITIALIZED = false;

  async function initElectricLogo() {
    const host = $("header-logo-electric");
    if (!host) return;
    const fallback = host.querySelector(".header-logo-fallback");
    if (fallback) {
      fallback.style.display = "block";
      fallback.style.opacity = "";
    }
    host.dataset.electricMounted = "";
    host.style.width = "";
    host.style.height = "";
    return;
  }

  function initHeader() {
    if (HEADER_INITIALIZED) return;
    HEADER_INITIALIZED = true;

    $("menu-toggle")?.addEventListener("click", (e) => toggleDrawer(e.currentTarget));
    $("drawer-close-btn")?.addEventListener("click", closeDrawer);
    $("btn-header-user")?.addEventListener("click", e => {
      e.stopPropagation();
      toggleDrawer(e.currentTarget);
    });
    $("user-scrim")?.addEventListener("click", closeDrawer);

    syncDrawerSide();
    window.addEventListener("resize", () => {
      if (!$("user-drawer")?.classList.contains("open")) {
        syncDrawerSide();
      }
    });

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && $("user-drawer")?.classList.contains("open")) {
        closeDrawer();
      }
    });

    window.addEventListener("hashchange", () => syncActiveDrawerItem());

    const drawerEl = $("user-drawer");
    if (drawerEl) {
      let touchStartX = 0;
      let touchStartY = 0;

      drawerEl.addEventListener(
        "touchstart",
        (e) => {
          if (e.touches.length !== 1) return;
          touchStartX = e.touches[0].clientX;
          touchStartY = e.touches[0].clientY;
        },
        { passive: true }
      );

      drawerEl.addEventListener(
        "touchend",
        (e) => {
          if (window.innerWidth > 768 || !drawerEl.classList.contains("open")) return;
          if (!e.changedTouches.length) return;
          const dx = e.changedTouches[0].clientX - touchStartX;
          const dy = e.changedTouches[0].clientY - touchStartY;
          if (dx < -60 && Math.abs(dx) > Math.abs(dy) * 1.2) {
            closeDrawer();
          }
        },
        { passive: true }
      );
    }

    // Botón de instalación PWA
    const installBtn = $("pwa-install-btn");
    if (installBtn) {
      if (deferredPrompt) {
        installBtn.classList.remove("hidden");
      }
      installBtn.addEventListener("click", async () => {
        if (!deferredPrompt) return;
        deferredPrompt.prompt();
        const { outcome } = await deferredPrompt.userChoice;
        console.log(`PWA: Respuesta del usuario para instalar la app: ${outcome}`);
        if (outcome === 'accepted') {
          installBtn.classList.add("hidden");
        }
        deferredPrompt = null;
      });
    }

    // Cierre automático al pulsar cualquier link del drawer + limpiar notificaciones
    $("user-drawer")?.addEventListener("click", (e) => {
      const item = e.target.closest(".user-drawer-item, .user-drawer-profile-link, .drawer-notification");
      if (item) {
        const href = item.getAttribute("href") || "";
        if (href) {
          syncActiveDrawerItem(href);
        }
        if (href.includes("admin-whatsapp")) {
          localStorage.setItem("wa_notif_count", "0");
          setWaNotifCount(0);
          document.dispatchEvent(new CustomEvent("notification:opened"));
        } else if (href.includes("mis-pedidos")) {
          document.dispatchEvent(new CustomEvent("notification:opened"));
        }
        setTimeout(closeDrawer, 150);
      }
    });

    $("cart-btn")?.addEventListener("click", () => {
      location.href = "/pages/shop/carrito.html";
    });

    $("logout-btn")?.addEventListener("click", async () => {
      if (window.supabaseAuth?.logoutUser) {
        await window.supabaseAuth.logoutUser();
      }
      closeDrawer();
    });

    bindHomePcHeaderEvents();
    syncUserUI();
    syncActiveDrawerItem();
    updateCartCount();
    updateHeaderCartTitle();
    syncModuleHeaderTitle();

    // Efecto eléctrico en logo principal (no bloqueante)
    initElectricLogo();

    // Leer badge de WhatsApp desde localStorage (lo escribe admin-whatsapp.js)
    const saved = parseInt(localStorage.getItem("wa_notif_count") || "0", 10);
    if (saved > 0) setWaNotifCount(saved);

    // Polling periódico del badge WhatsApp desde localStorage
    if (!window.__WA_BADGE_POLL__) {
      window.__WA_BADGE_POLL__ = true;
      setInterval(() => {
        const v = parseInt(localStorage.getItem("wa_notif_count") || "0", 10);
        const ordersBadge = $("admin-orders-count");
        const adminUnseen = ordersBadge && !ordersBadge.classList.contains("hidden")
          ? (parseInt(ordersBadge.textContent || "0", 10) || 1)
          : 0;
        if (v > 0) {
          setWaNotifCount(v);
          toggleGlobalNotificationDot(true);
        } else {
          setWaNotifCount(0);
          if (getUserCache()?.rol === "admin") {
            toggleGlobalNotificationDot(adminUnseen > 0);
          }
        }
      }, 5000);
    }

    requestAnimationFrame(() => {
      initNotifications();
    });
  }

  /* =====================================================
     EVENTOS GLOBALES
  ===================================================== */
  if (!window.__HEADER_GLOBAL_EVENTS__) {
    window.__HEADER_GLOBAL_EVENTS__ = true;

    window.addEventListener("cartUpdated", () => {
      updateCartCount();
      updateHeaderCartTitle();
      syncAttendantHeader();
    });

    document.addEventListener("userLoggedIn", () => {
      syncUserUI();
      updateCartCount();
      updateHeaderCartTitle();
      initNotifications();
    });

    document.addEventListener("userLoggedOut", () => {
      syncUserUI();
      updateCartCount();
      updateHeaderCartTitle();
      toggleGlobalNotificationDot(false);
      setAdminOrdersCount(0);
      setMyOrdersCount(0);
      document.dispatchEvent(new Event("destroyNotifications"));
    });
  }

  window.initHeader = initHeader;

  document.addEventListener("header:ready", () => {
    try { initHeader(); } catch (e) { console.warn("[Header] init header:ready", e); }
  });
  if (document.getElementById("main-header")) {
    try { initHeader(); } catch (e) { /* layout lo llamara */ }
  }
}

/* =====================================================
   LEGACY
===================================================== */
window.syncHeaderCounter = function () {
  window.dispatchEvent(new Event("cartUpdated"));
};
