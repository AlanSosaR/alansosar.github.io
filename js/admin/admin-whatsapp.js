document.addEventListener("DOMContentLoaded", () => {
  const DIRECT_EVOLUTION_URL = "http://140.238.65.234:8080";
  const PROXY_URL = "https://cafe-cortero.vercel.app/api/wa-proxy";
  const USE_DIRECT_API =
    window.location.protocol === "http:" ||
    ["localhost", "127.0.0.1"].includes(window.location.hostname);
  const API_URL = USE_DIRECT_API ? DIRECT_EVOLUTION_URL : PROXY_URL;
  const INSTANCE_PREFIX = "CafeCortero";
  let INSTANCE = localStorage.getItem("cortero_wa_instance_name") || INSTANCE_PREFIX;
  const API_KEY = "429683C4C977415CAAFCCE10F7D57E11";

  function setInstanceName(nextName) {
    INSTANCE = nextName || INSTANCE_PREFIX;
    if (nextName) {
      localStorage.setItem("cortero_wa_instance_name", nextName);
    } else {
      localStorage.removeItem("cortero_wa_instance_name");
    }
  }

  async function waFetch(path, options = {}) {
    const cleanPath = path.startsWith("/") ? path : `/${path}`;
    const headers = { ...(options.headers || {}), apikey: API_KEY };
    const resp = await fetch(`${API_URL}${cleanPath}`, { ...options, headers });
    if (!resp.ok && !USE_DIRECT_API && resp.status === 502 && window.location.protocol === "http:") {
      return fetch(`${DIRECT_EVOLUTION_URL}${cleanPath}`, { ...options, headers });
    }
    return resp;
  }

  function delayMs(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  async function getInstanceState() {
    try {
      const check = await waFetch(`/instance/connectionState/${INSTANCE}`, { method: "GET" });
      if (!check.ok) return null;
      const sd = await check.json().catch(() => ({}));
      return sd?.instance?.state || null;
    } catch (_) {
      return null;
    }
  }

  async function findActiveCorteroInstance() {
    try {
      const res = await waFetch("/instance/fetchInstances", { method: "GET" });
      if (!res.ok) return null;
      const instances = await res.json();
      const openInst = (Array.isArray(instances) ? instances : []).find(
        (i) => i.connectionStatus === "open" && i.name?.startsWith(INSTANCE_PREFIX)
      );
      if (openInst?.name) {
        setInstanceName(openInst.name);
        return openInst.name;
      }
    } catch (_) {}
    return null;
  }

  async function recreateInstance({ qrcode = true, number = "" } = {}) {
    await waFetch(`/instance/logout/${INSTANCE}`, { method: "DELETE" }).catch(() => {});
    await waFetch(`/instance/delete/${INSTANCE}`, { method: "DELETE" }).catch(() => {});
    await delayMs(700);

    const createWith = async (instName) => {
      const payload = {
        instanceName: instName,
        integration: "WHATSAPP-BAILEYS",
        qrcode: number ? false : Boolean(qrcode)
      };
      if (number) payload.number = number;
      const createResp = await waFetch("/instance/create", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
      const createData = await createResp.json().catch(() => ({}));
      if (!createResp.ok) {
        const msg =
          createData?.response?.message?.[0] ||
          createData?.message ||
          createData?.error ||
          `HTTP ${createResp.status}`;
        const err = new Error(Array.isArray(msg) ? msg.join(", ") : String(msg));
        err.status = createResp.status;
        throw err;
      }
      return createData;
    };

    try {
      return await createWith(INSTANCE);
    } catch (err) {
      const errMsg = String(err?.message || "").toLowerCase();
      if (err?.status === 403 || errMsg.includes("403") || errMsg.includes("already in use")) {
        const nextName = `${INSTANCE_PREFIX}_${Date.now().toString(36).slice(-4)}`;
        setInstanceName(nextName);
        return await createWith(nextName);
      }
      throw err;
    }
  }

  async function ensureInstanceExists(qrcode = true, number = "") {
    try {
      const check = await waFetch(`/instance/connectionState/${INSTANCE}`, { method: "GET" });
      if (check.status !== 404) return true;
      await recreateInstance({ qrcode, number });
      return true;
    } catch (_) {
      return false;
    }
  }

  const user = JSON.parse(localStorage.getItem("cortero_user"));
  if (!user || user.rol !== "admin") {
    window.location.href = "/pages/auth/login.html";
    return;
  }

  let allContacts = [];
  let filteredContacts = [];
  let selectedContact = null;
  let activeChipFilter = "clientes"; // "clientes" | "grupos" | "all"
  let activeSearchQuery = "";
  let messagesRefreshTimer = null;
  let notificationPollTimer = null;
  let lastSeenTs = Math.max(
    parseInt(localStorage.getItem("wa_last_seen_ts") || "0", 10),
    Math.floor(Date.now() / 1000) - 3600 // 1h atrás en primera visita
  );
  const sentMessages = {};
  const cachedApiMessages = {};
  const notifiedMessages = new Set();

  // Request notification permission on load
  if ("Notification" in window && Notification.permission === "default") {
    Notification.requestPermission();
  }

  const contactsList = document.getElementById("contacts-list");
  const contactsCount = document.getElementById("wa-chip-all-count");
  const navChatsBadge = document.getElementById("wa-nav-chats-badge");
  const navGruposBadge = document.getElementById("wa-nav-grupos-badge");

  function updateNavBadge(badgeEl, count) {
    if (!badgeEl) return;
    if (count > 0) {
      badgeEl.textContent = count > 99 ? "99+" : String(count);
      badgeEl.classList.remove("hidden");
    } else {
      badgeEl.textContent = "0";
      badgeEl.classList.add("hidden");
    }
  }

  const WA_ACTIVITY_KEY = "wa_contact_activity_v1";
  let contactActivity = (() => {
    try { return JSON.parse(localStorage.getItem(WA_ACTIVITY_KEY) || "{}"); } catch { return {}; }
  })();

  function normalizeTsSec(val) {
    if (!val) return 0;
    if (typeof val === "string") {
      const ms = Date.parse(val);
      return Number.isNaN(ms) ? 0 : Math.floor(ms / 1000);
    }
    const n = Number(val) || 0;
    return n > 9999999999 ? Math.floor(n / 1000) : Math.floor(n);
  }

  function saveContactActivityMap() {
    try { localStorage.setItem(WA_ACTIVITY_KEY, JSON.stringify(contactActivity)); } catch {}
  }

  function recordContactActivity(contactId, patch = {}) {
    if (!contactId) return;
    const prev = contactActivity[contactId] || { lastTs: 0, lastText: "", unread: 0 };
    const nextTs = Math.max(prev.lastTs || 0, normalizeTsSec(patch.lastTs));
    const next = {
      lastTs: nextTs,
      lastText: patch.lastText !== undefined ? patch.lastText : prev.lastText,
      unread: patch.clearUnread ? 0 : (patch.unread !== undefined ? patch.unread : (prev.unread || 0))
    };
    contactActivity[contactId] = next;
    saveContactActivityMap();

    const target = allContacts.find(c => c.id === contactId);
    if (target) {
      target.lastTs = next.lastTs;
      target.lastText = next.lastText;
      target.unreadCount = next.unread;
    }
  }

  function sortContactsByRecent() {
    allContacts.sort((a, b) => (b.lastTs || 0) - (a.lastTs || 0));
  }

  function formatContactListTime(tsSec) {
    const ts = normalizeTsSec(tsSec);
    if (!ts) return "";
    const d = new Date(ts * 1000);
    const now = new Date();
    const sameDay = (a, b) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
    if (sameDay(d, now)) {
      return d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", hour12: true });
    }
    const yesterday = new Date(now);
    yesterday.setDate(now.getDate() - 1);
    if (sameDay(d, yesterday)) return "Ayer";
    return d.toLocaleDateString("es-HN", { day: "2-digit", month: "2-digit", year: "2-digit" });
  }
  const panel = document.getElementById("wa-panel");
  const noSelection = document.getElementById("wa-no-selection");
  const chat = document.getElementById("wa-chat");
  const chatAvatar = document.getElementById("chat-avatar");
  const chatName = document.getElementById("chat-name");
  const chatPhone = document.getElementById("chat-phone");
  const chatHistory = document.getElementById("chat-history");
  const messageInput = document.getElementById("wa-message-input");
  const sendBtn = document.getElementById("wa-send-btn");
  const attachBtn = document.getElementById("wa-attach-btn");
  const fileInput = document.getElementById("wa-file-input");
  const previewArea = document.getElementById("wa-image-preview");
  const previewImg = document.getElementById("wa-preview-img");
  const previewCancel = document.getElementById("wa-preview-cancel");

  let pendingImage = null; // { base64, name }

  /* =========================
     IMAGE ATTACH
  ========================= */
  attachBtn?.addEventListener("click", () => fileInput?.click());

  fileInput?.addEventListener("change", (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) { showSnack("Solo imágenes", "error"); return; }
    const reader = new FileReader();
    reader.onload = (ev) => {
      pendingImage = { base64: ev.target.result, name: file.name };
      previewImg.src = ev.target.result;
      previewArea.classList.remove("hidden");
    };
    reader.readAsDataURL(file);
    fileInput.value = "";
  });

  previewCancel?.addEventListener("click", () => {
    pendingImage = null;
    previewArea.classList.add("hidden");
    previewImg.src = "";
  });

  /* =========================
     NAVEGACIÓN M3 (NAVIGATION BAR + CHIPS)
  ========================= */
  function setActiveNavTab(tab) {
    const viewChats = document.getElementById("wa-view-chats");
    const viewSettings = document.getElementById("wa-view-settings");

    document.querySelectorAll(".wa-nav-item").forEach((btn) => {
      const active = btn.dataset.tab === tab;
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-current", active ? "page" : "false");
    });

    if (tab === "settings") {
      viewChats?.classList.add("hidden");
      viewSettings?.classList.remove("hidden");
      updateStatus();
    } else {
      viewSettings?.classList.add("hidden");
      viewChats?.classList.remove("hidden");
      setChipFilter(tab === "grupos" ? "grupos" : "clientes", false);
    }
  }

  function setChipFilter(filter, syncNav = true) {
    activeChipFilter = filter;
    document.querySelectorAll(".wa-chip").forEach((chip) => {
      const on = chip.dataset.filter === filter;
      chip.classList.toggle("active", on);
      chip.setAttribute("aria-selected", on ? "true" : "false");
    });
    if (syncNav) {
      const navTab = filter === "grupos" ? "grupos" : "chats";
      document.querySelectorAll(".wa-nav-item").forEach((btn) => {
        const active = btn.dataset.tab === navTab;
        btn.classList.toggle("active", active);
        btn.setAttribute("aria-current", active ? "page" : "false");
      });
    }
    applyWaFilters();
  }

  function applyWaFilters() {
    const q = activeSearchQuery;
    filteredContacts = allContacts.filter((c) => {
      if (activeChipFilter === "clientes" && c.isGroup) return false;
      if (activeChipFilter === "grupos" && !c.isGroup) return false;
      if (!q) return true;
      return (c.name || "").toLowerCase().includes(q) || (c.phone || "").includes(q);
    });
    renderContacts();
  }

  document.querySelectorAll(".wa-nav-item").forEach((btn) => {
    btn.addEventListener("click", () => setActiveNavTab(btn.dataset.tab || "chats"));
  });

  /* =========================
     INICIALIZACIÓN CONEXIÓN Y EVENTOS DE AJUSTES
  ========================= */
  let waInitDone = false;
  function initWhatsAppModule() {
    if (waInitDone) return;
    waInitDone = true;
    bindGearEvents();
    updateStatus();
    setInterval(updateStatus, 10000);
    loadContacts();
  }

  /* =========================
     CONFIRM SNACK & RESET STATE
  ========================= */
  function showConfirmSnack(text) {
    return new Promise((resolve) => {
      const bar = document.getElementById("snackbar");
      if (!bar) { resolve(true); return; }
      bar.innerHTML = `
        <div style="display:flex;flex-direction:column;gap:12px;width:100%;">
          <span class="snack-text">${text}</span>
          <div style="display:flex;justify-content:flex-end;gap:8px;">
            <button id="snack-cancel-disconnect"
              style="background:none;border:none;color:#fff;font-weight:600;cursor:pointer;padding:8px 16px;">
              Cancelar
            </button>
            <button id="snack-confirm-disconnect"
              style="background:#c62828;border:none;color:#fff;font-weight:600;
                     cursor:pointer;padding:8px 16px;border-radius:8px;">
              Desconectar
            </button>
          </div>
        </div>`;
      bar.className = "snackbar show";
      document.getElementById("snack-cancel-disconnect").onclick = () => {
        bar.className = "snackbar";
        resolve(false);
      };
      document.getElementById("snack-confirm-disconnect").onclick = () => {
        bar.className = "snackbar";
        resolve(true);
      };
    });
  }

  function resetWhatsAppState() {
    allContacts = [];
    filteredContacts = [];
    loadedGroups = [];
    if (messagesRefreshTimer) {
      clearInterval(messagesRefreshTimer);
      messagesRefreshTimer = null;
    }
    selectedContact = null;
    Object.keys(cachedApiMessages).forEach(k => delete cachedApiMessages[k]);
    Object.keys(sentMessages).forEach(k => delete sentMessages[k]);
    notifiedMessages.clear();
    lastSeenTs = Math.floor(Date.now() / 1000);

    if (contactsList) contactsList.innerHTML = '<div class="wa-loading">Sesión cerrada. Vinculá WhatsApp en Ajustes.</div>';
    if (contactsCount) contactsCount.textContent = "0";
    updateNavBadge(navChatsBadge, 0);
    updateNavBadge(navGruposBadge, 0);
    if (chat) chat.classList.add("hidden");
    if (noSelection) noSelection.classList.remove("hidden");
    document.body.classList.remove("wa-chat-open");
    if (chatName) chatName.textContent = "";
    if (chatPhone) chatPhone.textContent = "";
    if (chatHistory) chatHistory.innerHTML = "";
    activeSearchQuery = "";
    if (messageInput) messageInput.value = "";
    if (previewArea) previewArea.classList.add("hidden");
    pendingImage = null;
  }

  /* =========================
     CONEXIÓN: CÓDIGO 8 DÍGITOS + QR + GRUPOS
  ========================= */
  let qrPollTimer = null;
  let pairingPollTimer = null;
  let loadedGroups = [];
  let pendingGroupSelection = null;

  function switchConnectTab(tab) {
    const paneCode = document.getElementById("wa-pane-code");
    const paneQr = document.getElementById("wa-pane-qr");
    document.querySelectorAll(".wa-connect-tab").forEach((btn) => {
      const active = btn.dataset.connectTab === tab;
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-selected", active ? "true" : "false");
    });
    if (tab === "qr") {
      paneCode?.classList.add("hidden");
      paneQr?.classList.remove("hidden");
    } else {
      paneQr?.classList.add("hidden");
      paneCode?.classList.remove("hidden");
    }
  }

  function stopConnectionPolls() {
    if (qrPollTimer) { clearInterval(qrPollTimer); qrPollTimer = null; }
    if (pairingPollTimer) { clearInterval(pairingPollTimer); pairingPollTimer = null; }
  }

  function formatPairingCode(raw) {
    const clean = String(raw || "").replace(/[^A-Za-z0-9]/g, "").toUpperCase();
    return clean.length === 8 ? `${clean.slice(0, 4)}-${clean.slice(4)}` : (raw || "");
  }

  function startPairingPoll() {
    if (pairingPollTimer) clearInterval(pairingPollTimer);
    const pollStatus = document.getElementById("wa-pairing-poll-status");
    pairingPollTimer = setInterval(async () => {
      try {
        const sr = await waFetch(`/instance/connectionState/${INSTANCE}`, { method: "GET" });
        if (!sr.ok) return;
        const sd = await sr.json();
        const state = sd?.instance?.state;
        if (state === "open") {
          stopConnectionPolls();
          if (pollStatus) {
            pollStatus.textContent = "WhatsApp conectado ✓";
            pollStatus.style.color = "#2E7D32";
          }
          showSnack("WhatsApp conectado correctamente", "success");
          setTimeout(() => { updateStatus(); loadContacts(); loadEvolutionGroups(); }, 800);
        } else if (state === "connecting" && pollStatus) {
          pollStatus.textContent = "Conectando dispositivo...";
          pollStatus.style.color = "#F9A825";
        }
      } catch (_) {}
    }, 3000);
  }

  async function copyTextSafe(text) {
    const val = String(text || "").trim();
    if (!val) return false;
    if (navigator.clipboard && window.isSecureContext) {
      try {
        await navigator.clipboard.writeText(val);
        return true;
      } catch (_) {}
    }
    const ta = document.createElement("textarea");
    ta.value = val;
    ta.readOnly = true;
    ta.setAttribute("readonly", "");
    ta.style.cssText = "position:fixed;top:0;left:0;opacity:0;pointer-events:none;font-size:16px;";
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    ta.setSelectionRange(0, val.length);
    let ok = false;
    try {
      ok = document.execCommand("copy");
    } catch (_) {
      ok = false;
    }
    document.body.removeChild(ta);
    return ok;
  }

  function extractPairingCode(payload) {
    const raw = payload?.qrcode?.pairingCode || payload?.pairingCode;
    if (typeof raw === "string" && raw.trim()) return raw.trim();
    const code = payload?.code;
    if (typeof code === "string" && code.trim() && code.trim().length <= 16) return code.trim();
    return null;
  }

  async function generatePairingCode() {
    const phoneInput = document.getElementById("wa-pairing-phone");
    const btn = document.getElementById("wa-btn-generate-code");
    const resultBox = document.getElementById("wa-pairing-result");
    const codeBox = document.getElementById("wa-pairing-code-box");
    const pollStatus = document.getElementById("wa-pairing-poll-status");

    const rawPhoneVal = phoneInput?.value?.trim() || "";
    if (rawPhoneVal) localStorage.setItem("cortero_wa_pairing_phone", rawPhoneVal);
    const cleanPhone = String(rawPhoneVal).replace(/[^0-9]/g, "");
    if (cleanPhone.length < 7) {
      showSnack("Ingresá un número válido con código de país (ej: +504 9123 4567)", "warn");
      phoneInput?.focus();
      return;
    }

    if (btn) btn.disabled = true;
    if (codeBox) codeBox.textContent = "---- ----";
    resultBox?.classList.remove("hidden");
    if (pollStatus) {
      pollStatus.textContent = `Solicitando código para +${cleanPhone}...`;
      pollStatus.style.color = "#F9A825";
    }

    try {
      const currentState = await getInstanceState();
      if (currentState === "open") {
        showSnack("WhatsApp ya está conectado", "success");
        updateStatus();
        return;
      }

      const created = await recreateInstance({ qrcode: false, number: cleanPhone });

      let resp = null;
      let data = created;
      let rawCode = extractPairingCode(created);

      if (!rawCode) {
        resp = await waFetch(`/instance/connect/${INSTANCE}?number=${encodeURIComponent(cleanPhone)}`, { method: "GET" }).catch(() => null);
        data = resp ? await resp.json().catch(() => ({})) : {};
        rawCode = extractPairingCode(data);
      }

      if (!rawCode) {
        await delayMs(1500);
        resp = await waFetch(`/instance/connect/${INSTANCE}?number=${encodeURIComponent(cleanPhone)}`, { method: "GET" });
        data = await resp.json().catch(() => ({}));
        rawCode = extractPairingCode(data);
      }

      if (!rawCode) {
        throw new Error(data?.message || data?.error || `HTTP ${resp?.status || 500}`);
      }

      const formatted = formatPairingCode(rawCode);
      if (codeBox) codeBox.textContent = formatted;
      resultBox?.classList.remove("hidden");
      if (pollStatus) {
        pollStatus.textContent = `Código para +${cleanPhone} — esperando confirmación en tu teléfono (cada 3s)...`;
        pollStatus.style.color = "#F9A825";
      }

      try {
        const copied = await copyTextSafe(formatted.replace(/-/g, ""));
        showSnack(
          copied ? `Código ${formatted} copiado al portapapeles` : `Código generado: ${formatted}`,
          "success"
        );
      } catch (_) {
        showSnack(`Código generado: ${formatted}`, "success");
      }

      startPairingPoll();
    } catch (err) {
      console.error("Error código WhatsApp:", err);
      showSnack("No se pudo generar el código. Revisá que Evolution API esté en línea.", "error");
      if (pollStatus) {
        pollStatus.textContent = "Error al obtener código. Intentá de nuevo.";
        pollStatus.style.color = "#C62828";
      }
    } finally {
      if (btn) btn.disabled = false;
    }
  }

  function startQRPoll() {
    const qrStatus = document.getElementById("wa-qr-status");
    if (qrPollTimer) clearInterval(qrPollTimer);
    qrPollTimer = setInterval(async () => {
      try {
        const sr = await waFetch(`/instance/connectionState/${INSTANCE}`, { method: "GET" });
        if (!sr.ok) return;
        const sd = await sr.json();
        const state = sd?.instance?.state;
        if (state === "open") {
          stopConnectionPolls();
          if (qrStatus) {
            qrStatus.textContent = "WhatsApp conectado ✓";
            qrStatus.style.color = "#2E7D32";
          }
          showSnack("WhatsApp conectado correctamente", "success");
          setTimeout(() => { cancelQR(); updateStatus(); loadContacts(); loadEvolutionGroups(); }, 1000);
        } else if (state === "connecting" && qrStatus) {
          qrStatus.textContent = "Conectando... espera";
          qrStatus.style.color = "#F9A825";
        }
      } catch (_) {}
    }, 3000);
  }

  async function connectShowQR() {
    const qrSection = document.getElementById("wa-qr-section");
    const qrImg = document.getElementById("wa-qr-image");
    const qrStatus = document.getElementById("wa-qr-status");
    const connectBtn = document.getElementById("wa-connect-btn");
    if (!qrSection || !qrImg || !qrStatus) return;

    connectBtn?.classList.add("hidden");
    qrSection.classList.remove("hidden");
    qrImg.src = "";
    qrImg.classList.add("hidden");
    qrStatus.textContent = "Preparando instancia y código QR...";
    qrStatus.style.color = "#F9A825";

    try {
      const currentState = await getInstanceState();
      if (currentState === "open") {
        qrStatus.textContent = "WhatsApp conectado ✓";
        qrStatus.style.color = "#2E7D32";
        updateStatus();
        return;
      }

      await ensureInstanceExists(true);
      let resp = await waFetch(`/instance/connect/${INSTANCE}`, { method: "GET" });
      let data = resp.ok ? await resp.json().catch(() => ({})) : {};
      let qrBase64 = data?.base64 || data?.qrcode?.base64;

      if (!resp.ok || !qrBase64) {
        const created = await recreateInstance({ qrcode: true });
        qrBase64 = created?.base64 || created?.qrcode?.base64;
        if (!qrBase64) {
          resp = await waFetch(`/instance/connect/${INSTANCE}`, { method: "GET" });
          if (!resp.ok) throw new Error("HTTP " + resp.status);
          data = await resp.json().catch(() => ({}));
          qrBase64 = data?.base64 || data?.qrcode?.base64;
        }
      }

      if (qrBase64) {
        qrImg.src = qrBase64;
        qrImg.classList.remove("hidden");
        qrStatus.textContent = "Escaneá este QR con tu WhatsApp";
        qrStatus.style.color = "#512615";
      } else {
        throw new Error("No se recibió QR");
      }

      startQRPoll();
    } catch (err) {
      console.error(err);
      qrStatus.textContent = "Error al obtener QR. Intentá de nuevo.";
      qrStatus.style.color = "#C62828";
    }
  }

  function cancelQR() {
    stopConnectionPolls();
    const qrImg = document.getElementById("wa-qr-image");
    if (qrImg) {
      qrImg.src = "";
      qrImg.classList.add("hidden");
    }
    document.getElementById("wa-qr-section")?.classList.add("hidden");
    document.getElementById("wa-connect-btn")?.classList.remove("hidden");
  }

  function renderGroupsPicker(query = "") {
    const listEl = document.getElementById("wa-groups-picker-list");
    if (!listEl) return;
    const savedJid = pendingGroupSelection?.jid || localStorage.getItem("cortero_wa_group_jid") || "120363410476492208@g.us";
    const normQ = (query || "").toLowerCase().trim();
    const filtered = loadedGroups.filter(g => (g.subject || g.name || "").toLowerCase().includes(normQ));

    if (!filtered.length) {
      listEl.innerHTML = `<div class="wa-loading" style="padding:16px;">${loadedGroups.length ? "Sin grupos que coincidan" : "Tocá actualizar para cargar tus grupos"}</div>`;
      return;
    }

    listEl.innerHTML = filtered.map(g => {
      const gJid = g.id || g.jid;
      const gName = g.subject || g.name || gJid;
      const selected = gJid === savedJid;
      return `
        <button type="button" class="wa-group-picker-item${selected ? " selected" : ""}" data-group-jid="${gJid}" data-group-name="${gName.replace(/"/g, "&quot;")}">
          <span>${gName}</span>
          ${selected ? '<span class="material-symbols-outlined" style="font-size:18px;">check_circle</span>' : ""}
        </button>
      `;
    }).join("");

    listEl.querySelectorAll(".wa-group-picker-item").forEach(btn => {
      btn.addEventListener("click", () => {
        pendingGroupSelection = { jid: btn.dataset.groupJid, name: btn.dataset.groupName };
        document.getElementById("wa-save-group-btn")?.classList.remove("hidden");
        renderGroupsPicker(document.getElementById("wa-group-search-input")?.value || "");
      });
    });
  }

  async function loadEvolutionGroups() {
    const listEl = document.getElementById("wa-groups-picker-list");
    if (listEl) listEl.innerHTML = '<div class="wa-loading" style="padding:16px;">Cargando grupos de WhatsApp...</div>';
    try {
      const resp = await waFetch(`/group/fetchAllGroups/${INSTANCE}?getParticipants=false`, { method: "GET" });
      if (!resp.ok) throw new Error("HTTP " + resp.status);
      const data = await resp.json();
      loadedGroups = Array.isArray(data) ? data : (data?.groups || []);
      renderGroupsPicker(document.getElementById("wa-group-search-input")?.value || "");
    } catch (err) {
      console.warn("No se pudieron cargar grupos:", err);
      if (listEl) listEl.innerHTML = '<div class="wa-loading" style="padding:16px;">No se pudieron cargar grupos ahora</div>';
    }
  }

  /* =========================
     SETTINGS & LINK EVENTS
  ========================= */
  function bindGearEvents() {
    const disconnectBtn = document.getElementById("wa-disconnect-btn");
    const connectBtn = document.getElementById("wa-connect-btn");
    const genCodeBtn = document.getElementById("wa-btn-generate-code");
    const copyCodeBtn = document.getElementById("wa-copy-code-btn");
    const refreshGroupsBtn = document.getElementById("wa-refresh-groups-btn");
    const saveGroupBtn = document.getElementById("wa-save-group-btn");
    const groupSearchIn = document.getElementById("wa-group-search-input");
    const pairingPhoneIn = document.getElementById("wa-pairing-phone");
    const savedPairingPhone = localStorage.getItem("cortero_wa_pairing_phone");
    if (pairingPhoneIn && savedPairingPhone && !pairingPhoneIn.value) {
      pairingPhoneIn.value = savedPairingPhone;
    }

    document.querySelectorAll(".wa-connect-tab").forEach((btn) => {
      btn.addEventListener("click", () => switchConnectTab(btn.dataset.connectTab || "code"));
    });

    genCodeBtn?.addEventListener("click", generatePairingCode);

    let copyResetTimer = null;
    const handleCopyPairingCode = async () => {
      const code = (document.getElementById("wa-pairing-code-box")?.textContent || "").replace(/-/g, "").trim();
      if (!code || code.includes("----")) return;
      const copied = await copyTextSafe(code);
      if (copied) {
        if (copyCodeBtn) {
          copyCodeBtn.innerHTML = '<span class="material-symbols-outlined">check</span><span>¡Código copiado!</span>';
          if (copyResetTimer) clearTimeout(copyResetTimer);
          copyResetTimer = setTimeout(() => {
            copyCodeBtn.innerHTML = '<span class="material-symbols-outlined">content_copy</span><span>Copiar código</span>';
          }, 2000);
        }
        showSnack("Código copiado al portapapeles", "success");
      } else {
        showSnack("No se pudo copiar automático; seleccioná el código manualmente", "warn");
      }
    };

    copyCodeBtn?.addEventListener("click", handleCopyPairingCode);
    const codeBoxEl = document.getElementById("wa-pairing-code-box");
    if (codeBoxEl) {
      codeBoxEl.style.cursor = "pointer";
      codeBoxEl.addEventListener("click", handleCopyPairingCode);
    }

    disconnectBtn?.addEventListener("click", async () => {
      const confirmed = await showConfirmSnack("¿Desconectar WhatsApp de la instancia CafeCortero? Los clientes no recibirán notificaciones hasta que reconectes.");
      if (!confirmed) return;

      stopConnectionPolls();
      try {
        await waFetch(`/instance/logout/${INSTANCE}`, { method: "DELETE" });
      } catch (_) {}
      try {
        await waFetch(`/instance/restart/${INSTANCE}`, { method: "GET" });
      } catch (_) {}

      resetWhatsAppState();
      await updateStatus();
      showSnack("WhatsApp desconectado", "success");
    });

    connectBtn?.addEventListener("click", connectShowQR);
    document.getElementById("wa-qr-cancel")?.addEventListener("click", cancelQR);

    refreshGroupsBtn?.addEventListener("click", loadEvolutionGroups);
    groupSearchIn?.addEventListener("input", (e) => renderGroupsPicker(e.target.value));

    saveGroupBtn?.addEventListener("click", () => {
      if (!pendingGroupSelection?.jid) return;
      localStorage.setItem("cortero_wa_group_jid", pendingGroupSelection.jid);
      localStorage.setItem("cortero_wa_group_name", pendingGroupSelection.name || "Café cortero - Pedidos");
      const bannerName = document.getElementById("wa-selected-group-name");
      if (bannerName) bannerName.textContent = pendingGroupSelection.name;
      saveGroupBtn.classList.add("hidden");
      showSnack(`Grupo guardado: ${pendingGroupSelection.name}`, "success");
      loadContacts();
    });
  }

  /* =========================
     STATUS
  ========================= */
  async function updateStatus() {
    const statusIcon = document.getElementById("dropdown-status-icon");
    const statusText = document.getElementById("dropdown-status-text");
    const connectPanel = document.getElementById("wa-connect-panel");
    const groupSection = document.getElementById("wa-group-selector-section");
    const waDot = document.getElementById("wa-dot");
    const waNavDot = document.getElementById("wa-nav-dot");
    if (!statusText) return;

    const bannerName = document.getElementById("wa-selected-group-name");
    if (bannerName) {
      bannerName.textContent = localStorage.getItem("cortero_wa_group_name") || "☕ Café cortero - Pedidos";
    }

    const setDotsColor = (c) => {
      if (waDot) waDot.style.background = c;
      if (waNavDot) waNavDot.style.background = c;
    };

    const applyStatusUI = (icon, color, text, isOpen = false) => {
      if (statusIcon) {
        statusIcon.textContent = icon;
        statusIcon.style.color = color;
      }
      statusText.textContent = text;
      connectPanel?.classList.toggle("hidden", isOpen);
      groupSection?.classList.toggle("hidden", !isOpen);
      setDotsColor(color);
      if (isOpen && !loadedGroups.length) loadEvolutionGroups();
    };

    try {
      const resp = await waFetch(`/instance/connectionState/${INSTANCE}`, { method: "GET" });
      if (resp.status === 404) {
        const foundOpen = await findActiveCorteroInstance();
        if (foundOpen) {
          applyStatusUI("check_circle", "#2E7D32", "Conectado", true);
        } else {
          applyStatusUI("error", "#C62828", "Desconectado (sin vincular)", false);
        }
        return;
      }
      if (!resp.ok) throw new Error("No response");
      const data = await resp.json();
      const state = data?.instance?.state;

      if (state === "open") {
        applyStatusUI("check_circle", "#2E7D32", "Conectado", true);
      } else {
        const foundOpen = await findActiveCorteroInstance();
        if (foundOpen) {
          applyStatusUI("check_circle", "#2E7D32", "Conectado", true);
        } else if (state === "connecting") {
          applyStatusUI("hourglass_empty", "#F9A825", "Conectándose...", false);
        } else {
          applyStatusUI("error", "#C62828", "Desconectado", false);
        }
      }
    } catch {
      const foundOpen = await findActiveCorteroInstance();
      if (foundOpen) {
        applyStatusUI("check_circle", "#2E7D32", "Conectado", true);
      } else {
        applyStatusUI("error", "#C62828", "Desconectado", false);
      }
    }
  }

  /* =========================
     LOAD CONTACTS
  ========================= */
  async function loadContacts() {
    contactsList.innerHTML = '<div class="wa-loading">Cargando clientes...</div>';

    try {
      // Limpiar badge de WhatsApp al entrar
      localStorage.setItem("wa_notif_count", "0");
      if (typeof window.setWaNotifCount === "function") window.setWaNotifCount(0);
      if (typeof window.toggleGlobalNotificationDot === "function") window.toggleGlobalNotificationDot(false);

      const { data: users, error: uErr } = await supabaseClient
        .from("users")
        .select("id, name, email, phone, photo_url")
        .not("phone", "is", null)
        .not("phone", "eq", "");

      const { data: addresses, error: aErr } = await supabaseClient
        .from("addresses")
        .select("user_id, phone, full_name");

      if (uErr) throw uErr;

      const addrMap = {};
      if (addresses) {
        addresses.forEach(a => {
          if (a.phone && a.phone.trim()) {
            if (!addrMap[a.user_id] || a.phone.length > addrMap[a.user_id].length) {
              addrMap[a.user_id] = { phone: a.phone, name: a.full_name };
            }
          }
        });
      }

      const seen = new Set();
      const usedPhones = new Set();
      const contacts = [];

      (users || []).forEach(u => {
        const phone = u.phone || addrMap[u.id]?.phone;
        const name = u.name || addrMap[u.id]?.name || "Cliente";
        const clean = phone?.replace(/\D/g, "");
        if (phone && clean?.length >= 8 && !seen.has(u.id)) {
          seen.add(u.id);
          usedPhones.add(clean);
          contacts.push({ id: u.id, name, phone: phone.trim(), email: u.email, photo_url: u.photo_url });
        }
      });

      if (addresses) {
        addresses.forEach(a => {
          if (a.phone && a.phone.replace(/\D/g, "").length >= 8 && !seen.has(a.user_id)) {
            seen.add(a.user_id);
            const clean = a.phone.replace(/\D/g, "");
            usedPhones.add(clean);
            contacts.push({ id: a.user_id, name: a.full_name || "Cliente", phone: a.phone.trim() });
          }
        });
      }

      // Solo traer chats de WhatsApp si la instancia está conectada
      try {
        const stateResp = await waFetch(`/instance/connectionState/${INSTANCE}`, { method: "GET" });
        const stateData = stateResp.ok ? await stateResp.json() : null;
        const isConnected = stateData?.instance?.state === "open";

        if (isConnected) {
          const resp = await waFetch(`/chat/findChats/${INSTANCE}`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: "{}"
          });
          if (resp.ok) {
            const records = await resp.json();
            (Array.isArray(records) ? records : []).forEach(chat => {
              const jid = chat.remoteJid || "";
              if (jid.endsWith("@lid") || jid.endsWith("@g.us")) return;
              const phoneRaw = jid.replace(/@.*$/, "");
              if (!phoneRaw || phoneRaw.length < 8 || usedPhones.has(phoneRaw)) return;
              usedPhones.add(phoneRaw);
              contacts.push({
                id: "wa_" + phoneRaw,
                name: chat.pushName || phoneRaw,
                phone: phoneRaw,
                email: null,
                photo_url: null
              });
            });
          }
        }
      } catch (_) {}

      // Agregar grupo configurado (por defecto Café cortero - Pedidos)
      const GROUP_JID = localStorage.getItem("cortero_wa_group_jid") || "120363410476492208@g.us";
      const GROUP_NAME = localStorage.getItem("cortero_wa_group_name") || "☕ Café cortero - Pedidos";
      if (!contacts.some(c => c.phone === GROUP_JID)) {
        contacts.unshift({
          id: "group_pedidos",
          name: GROUP_NAME,
          phone: GROUP_JID,
          email: null,
          photo_url: null,
          isGroup: true
        });
      }

      // Hidratar actividad previa desde localStorage
      contacts.forEach(c => {
        const saved = contactActivity[c.id];
        if (saved) {
          c.lastTs = saved.lastTs || 0;
          c.lastText = saved.lastText || "";
          c.unreadCount = saved.unread || 0;
        }
      });

      allContacts = contacts;
      sortContactsByRecent();
      filteredContacts = [...allContacts];
      window.__waContacts = allContacts;
      window.__selectWaContact = selectContact;
      applyWaFilters();

      // Sincronizar hora de última conversación y conteo no leídos desde chats/mensajes recientes
      (async () => {
        try {
          const stateResp = await fetch(`${API_URL}/instance/connectionState/${INSTANCE}`, {
            method: "GET", headers: { "Content-Type": "application/json", apikey: API_KEY }
          });
          const stateData = stateResp.ok ? await stateResp.json() : null;
          if (stateData?.instance?.state !== "open") return;

          const [chatsResp, msgsResp] = await Promise.all([
            fetch(`${API_URL}/chat/findChats/${INSTANCE}`, {
              method: "POST",
              headers: { "Content-Type": "application/json", apikey: API_KEY },
              body: "{}"
            }).catch(() => null),
            fetch(`${API_URL}/chat/findMessages/${INSTANCE}`, {
              method: "POST",
              headers: { "Content-Type": "application/json", apikey: API_KEY },
              body: JSON.stringify({ page: 1, limit: 80 })
            }).catch(() => null)
          ]);

          if (chatsResp?.ok) {
            const chatRows = await chatsResp.json();
            (Array.isArray(chatRows) ? chatRows : []).forEach(ch => {
              const jid = ch.remoteJid || ch.id || "";
              const match = allContacts.find(c => matchesContact(jid, getPhoneVariants(c.phone)));
              if (!match) return;
              const ts = normalizeTsSec(ch.conversationTimestamp || ch.updatedAt || ch.lastMessage?.messageTimestamp);
              const unread = Number(ch.unreadCount || 0);
              recordContactActivity(match.id, {
                lastTs: ts,
                unread: unread > 0 ? unread : undefined
              });
            });
          }

          if (msgsResp?.ok) {
            const msgData = await msgsResp.json();
            const records = msgData?.messages?.records || [];
            records.forEach(r => {
              const jid = r.key?.remoteJid || "";
              const alt = r.remoteJidAlt || "";
              const ts = normalizeTsSec(r.messageTimestamp);
              if (!ts) return;
              const match = allContacts.find(c => {
                const vars = getPhoneVariants(c.phone);
                return matchesContact(jid, vars) || matchesContact(alt, vars);
              });
              if (!match || ts <= (match.lastTs || 0)) return;
              const preview = r.message?.conversation || (r.message?.imageMessage ? "📷 Imagen" : "") || (r.message?.audioMessage ? "🎵 Audio" : "") || "";
              recordContactActivity(match.id, {
                lastTs: ts,
                lastText: preview || undefined
              });
            });
          }

          sortContactsByRecent();
          applyWaFilters();
        } catch (_) {}
      })();

      // Al entrar no se auto-selecciona ningún chat (solicitado expresamente por el usuario)
      selectedContact = null;
      noSelection?.classList.remove("hidden");
      chat?.classList.add("hidden");
      document.body.classList.remove("wa-chat-open");
    } catch (err) {
      console.error("Error cargando contactos:", err);
      contactsList.innerHTML = '<div class="wa-loading">Error al cargar clientes</div>';
    }
  }

  /* =========================
     RENDER
  ========================= */
  function buildAvatarHtml(contact) {
    if (contact.isGroup) {
      return '<span class="material-symbols-outlined">local_cafe</span>';
    }
    const initial = (contact.name || "C").trim().charAt(0).toUpperCase().replace(/[^A-Z0-9ÁÉÍÓÚÑ]/g, "") || "C";
    if (contact.photo_url) {
      return `<img src="${contact.photo_url}" alt="" data-initial="${initial}" onerror="this.replaceWith(Object.assign(document.createElement('span'),{textContent:this.dataset.initial||'C'}))">`;
    }
    return `<span>${initial}</span>`;
  }

  function renderContacts() {
    if (!contactsList) return;
    contactsList.innerHTML = "";
    const clientCount = allContacts.filter(c => !c.isGroup).length;
    const groupCount = allContacts.filter(c => c.isGroup).length;
    if (contactsCount) contactsCount.textContent = String(clientCount);
    updateNavBadge(navChatsBadge, clientCount);
    updateNavBadge(navGruposBadge, groupCount);

    if (filteredContacts.length === 0) {
      contactsList.innerHTML = '<div class="wa-loading">No se encontraron chats para mostrar</div>';
      return;
    }

    filteredContacts.forEach(c => {
      const div = document.createElement("div");
      div.className = `wa-contact-item${selectedContact?.id === c.id ? " active" : ""}`;
      const avatarHtml = buildAvatarHtml(c);
      const subtitle = c.lastText || (c.isGroup ? "Grupo de WhatsApp" : c.phone);
      const timeLabel = formatContactListTime(c.lastTs);
      const unread = Number(c.unreadCount || 0);

      div.innerHTML = `
        <div class="wa-contact-avatar${c.isGroup ? " is-group" : ""}">
          ${avatarHtml}
        </div>
        <div class="wa-contact-info">
          <div class="wa-contact-name">${c.name}</div>
          <div class="wa-contact-phone">${subtitle}</div>
        </div>
        ${(timeLabel || unread > 0) ? `
          <div class="wa-contact-meta-col">
            <span class="wa-contact-time${unread > 0 ? " has-unread" : ""}">${timeLabel}</span>
            ${unread > 0 ? `<span class="wa-unread-badge">${unread > 99 ? "99+" : unread}</span>` : ""}
          </div>
        ` : ""}
      `;
      div.onclick = () => selectContact(c);
      contactsList.appendChild(div);
    });
  }

  function selectContact(contact) {
    selectedContact = contact;
    recordContactActivity(contact.id, { clearUnread: true });
    renderContacts();

    noSelection?.classList.add("hidden");
    chat?.classList.remove("hidden");
    document.body.classList.add("wa-chat-open");

    // Limpiar badge al seleccionar un contacto
    localStorage.setItem("wa_notif_count", "0");
    if (typeof window.setWaNotifCount === "function") window.setWaNotifCount(0);
    if (typeof window.toggleGlobalNotificationDot === "function") window.toggleGlobalNotificationDot(false);

    if (chatAvatar) {
      chatAvatar.innerHTML = buildAvatarHtml(contact);
    }
    if (chatName) chatName.textContent = contact.name;
    if (chatPhone) chatPhone.textContent = contact.isGroup ? "Grupo de WhatsApp" : `En línea · ${contact.phone}`;
    if (messageInput) {
      messageInput.value = "";
      messageInput.disabled = false;
    }
    if (sendBtn) sendBtn.disabled = false;

    document.querySelector(".wa-sidebar")?.classList.add("wa-sidebar-hidden");

    loadMessages(contact, false);
    if (messagesRefreshTimer) clearInterval(messagesRefreshTimer);
    messagesRefreshTimer = setInterval(() => loadMessages(contact, true), 5000);
  }

  /* =========================
     MESSAGES
  ========================= */
  function getPhoneVariants(phone) {
    const clean = phone.replace(/\D/g, "");
    const variants = [clean, `${clean}@s.whatsapp.net`];
    if (clean.startsWith("504")) variants.push(clean.slice(3));
    if (clean.length >= 10) variants.push(clean.slice(-9));
    return variants;
  }

  function matchesContact(jid, phoneVariants) {
    if (!jid) return false;
    return phoneVariants.some(v => jid.includes(v));
  }

  function formatMsgDayLabel(tsSec) {
    if (!tsSec) return "Hoy";
    const d = new Date(tsSec * 1000);
    const now = new Date();
    const sameDay = (a, b) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
    if (sameDay(d, now)) return "Hoy";
    const yesterday = new Date(now);
    yesterday.setDate(now.getDate() - 1);
    if (sameDay(d, yesterday)) return "Ayer";
    return d.toLocaleDateString("es-HN", { day: "numeric", month: "short", year: "numeric" });
  }

  function formatMsgTimeOnly(tsSec, fallbackTime) {
    if (tsSec) {
      return new Date(tsSec * 1000).toLocaleTimeString("es-HN", { hour: "numeric", minute: "2-digit" });
    }
    return fallbackTime || "";
  }

  function renderMessageList(messages) {
    chatHistory.innerHTML = "";

    if (messages.length === 0) {
      chatHistory.innerHTML = '<div class="wa-history-placeholder"><span class="material-symbols-outlined">history</span><p>No hay mensajes previos. Envía el primer mensaje.</p></div>';
      return;
    }

    messages.sort((a, b) => (a.ts || a.messageTimestamp || 0) - (b.ts || b.messageTimestamp || 0));

    let lastDay = "";
    messages.forEach(msg => {
      const tsVal = msg.messageTimestamp || (msg.ts > 9999999999 ? Math.floor(msg.ts / 1000) : msg.ts) || 0;
      const dayLabel = formatMsgDayLabel(tsVal);
      if (dayLabel && dayLabel !== lastDay) {
        lastDay = dayLabel;
        const divider = document.createElement("div");
        divider.className = "wa-date-divider";
        divider.textContent = dayLabel;
        chatHistory.appendChild(divider);
      }

      const text = msg.text || "—";
      const fromMe = msg.fromMe;
      const time = formatMsgTimeOnly(tsVal, msg.time);

      const bubble = document.createElement("div");
      bubble.className = `wa-message-bubble ${fromMe ? "sent" : "received"}`;
      bubble.innerHTML = `${text}${time ? `<div class="wa-message-time">${time}</div>` : ""}`;
      chatHistory.appendChild(bubble);
    });

    chatHistory.scrollTop = chatHistory.scrollHeight;
  }

  async function loadMessages(contact, silent) {
    if (!silent) chatHistory.innerHTML = '<div class="wa-history-placeholder"><span class="material-symbols-outlined">hourglass_empty</span><p>Cargando mensajes...</p></div>';

    const contactId = contact.id;
    const phoneVariants = getPhoneVariants(contact.phone);
    const local = sentMessages[contactId] || [];
    const LIMIT = 999;

    async function fetchPage(page) {
      const resp = await fetch(`${API_URL}/chat/findMessages/${INSTANCE}`, {
        method: "POST",
        headers: { "Content-Type": "application/json", apikey: API_KEY },
        body: JSON.stringify({ number: phoneVariants[0], page, limit: LIMIT })
      });
      if (!resp.ok) return null;
      return resp.json();
    }

    try {
      if (silent && cachedApiMessages[contactId]) {
        const data = await fetchPage(1);
        if (data) {
          const records = data?.messages?.records || [];
          const knownIds = new Set(cachedApiMessages[contactId].map(m => m.msgId));
          const newMatched = records
            .filter(r => {
              const msgId = r.key?.id || "";
              if (knownIds.has(msgId)) return false;
              const jid = r.key?.remoteJid || "";
              const alt = r.remoteJidAlt || "";
              return matchesContact(jid, phoneVariants) || matchesContact(alt, phoneVariants);
            })
            .map(r => ({
              msgId: r.key?.id || "",
              text: r.message?.conversation || (r.message?.imageMessage ? "[imagen]" : null) || (r.message?.audioMessage ? "[audio]" : null) || (r.message?.stickerMessage ? "[sticker]" : null) || "—",
              fromMe: r.key?.fromMe === true,
              time: r.messageTimestamp ? new Date(r.messageTimestamp * 1000).toLocaleString("es-HN") : "",
              messageTimestamp: r.messageTimestamp,
              ts: r.messageTimestamp || 0
            }));
          if (newMatched.length > 0) {
            cachedApiMessages[contactId].push(...newMatched);
          }
        }
        const all = [...cachedApiMessages[contactId], ...local];
        renderMessageList(all);
        return;
      }

      let allApiMessages = [];
      let totalPages = 1;
      const MAX_PAGES = 20;

      for (let page = 1; page <= Math.min(totalPages, MAX_PAGES); page++) {
        const data = await fetchPage(page);
        if (!data) break;

        totalPages = data?.messages?.pages || 1;
        const records = data?.messages?.records || [];

        const matched = records
          .filter(r => {
            const jid = r.key?.remoteJid || "";
            const alt = r.remoteJidAlt || "";
            return matchesContact(jid, phoneVariants) || matchesContact(alt, phoneVariants);
          })
          .map(r => ({
            msgId: r.key?.id || "",
            text: r.message?.conversation || (r.message?.imageMessage ? "[imagen]" : null) || (r.message?.audioMessage ? "[audio]" : null) || (r.message?.stickerMessage ? "[sticker]" : null) || "—",
            fromMe: r.key?.fromMe === true,
            time: r.messageTimestamp ? new Date(r.messageTimestamp * 1000).toLocaleString("es-HN") : "",
            messageTimestamp: r.messageTimestamp,
            ts: r.messageTimestamp || 0
          }));

        allApiMessages.push(...matched);
        if (!records.length) break;
      }

      cachedApiMessages[contactId] = allApiMessages;
      const all = [...allApiMessages, ...local];
      if (all.length > 0) {
        const sorted = [...all].sort((a, b) => normalizeTsSec(b.ts || b.messageTimestamp) - normalizeTsSec(a.ts || a.messageTimestamp));
        const latest = sorted[0];
        const latestTs = normalizeTsSec(latest.ts || latest.messageTimestamp);
        if (latestTs) {
          recordContactActivity(contactId, { lastTs: latestTs, lastText: latest.text && latest.text !== "—" ? latest.text : undefined, clearUnread: true });
          sortContactsByRecent();
          applyWaFilters();
        }
      }
      renderMessageList(all);
    } catch {
      renderMessageList(local);
    }
  }

  /* =========================
     SEND
  ========================= */
  async function handleSend() {
    if (!selectedContact) return;
    const text = messageInput.value.trim();
    const hasImage = pendingImage !== null;
    if (!text && !hasImage) return;

    sendBtn.disabled = true;
    messageInput.disabled = true;
    if (attachBtn) attachBtn.disabled = true;

    const isGroup = selectedContact.isGroup;
    const fullNumber = isGroup
      ? selectedContact.phone
      : (() => {
          const clean = selectedContact.phone.replace(/\D/g, "");
          return selectedContact.phone.trim().startsWith("+") ? clean : `504${clean}`;
        })();
    const now = new Date().toLocaleTimeString("es-HN", { hour: "numeric", minute: "2-digit" });
    const ts = Date.now();

    try {
      let resp;
      if (hasImage) {
        const raw = pendingImage.base64.replace(/^data:image\/\w+;base64,/, "");
        resp = await fetch(`${API_URL}/message/sendMedia/${INSTANCE}`, {
          method: "POST",
          headers: { "Content-Type": "application/json", apikey: API_KEY },
          body: JSON.stringify({
            number: fullNumber,
            mediatype: "image",
            media: raw,
            caption: text || ""
          })
        });
      } else {
        resp = await fetch(`${API_URL}/message/sendText/${INSTANCE}`, {
          method: "POST",
          headers: { "Content-Type": "application/json", apikey: API_KEY },
          body: JSON.stringify({ number: fullNumber, text })
        });
      }

      if (!resp.ok) throw new Error("HTTP " + resp.status);

      if (!sentMessages[selectedContact.id]) sentMessages[selectedContact.id] = [];
      const previewTxt = hasImage ? (text ? `📷 ${text}` : "📷 Imagen") : text;
      sentMessages[selectedContact.id].push({
        text: hasImage ? `[imagen] ${text}` : text,
        image: hasImage ? pendingImage.base64 : null,
        fromMe: true,
        time: now,
        ts
      });
      recordContactActivity(selectedContact.id, { lastTs: ts, lastText: previewTxt, clearUnread: true });
      sortContactsByRecent();
      applyWaFilters();

      const bubble = document.createElement("div");
      bubble.className = "wa-message-bubble sent";
      bubble.innerHTML = hasImage
        ? `<img class="wa-msg-img" src="${pendingImage.base64}" alt="imagen" />${text ? `<p>${text}</p>` : ""}<div class="wa-message-time">${now}</div>`
        : `${text}<div class="wa-message-time">${now}</div>`;
      chatHistory.appendChild(bubble);
      chatHistory.scrollTop = chatHistory.scrollHeight;

      messageInput.value = "";
      previewArea?.classList.add("hidden");
      previewImg.src = "";
      pendingImage = null;
      showSnack("Mensaje enviado", "success");
    } catch (err) {
      console.error(err);
      showSnack("Error al enviar", "error");
    } finally {
      sendBtn.disabled = false;
      messageInput.disabled = false;
      messageInput.focus();
      if (attachBtn) attachBtn.disabled = false;
    }
  }

  /* =========================
     CHECK BADGE (sin notificaciones push)
  ========================= */
  async function checkBadge() {
    try {
      const resp = await fetch(`${API_URL}/chat/findMessages/${INSTANCE}`, {
        method: "POST",
        headers: { "Content-Type": "application/json", apikey: API_KEY },
        body: JSON.stringify({ page: 1, limit: 5 })
      });
      if (!resp.ok) return;
      const data = await resp.json();
      const records = data?.messages?.records || [];
      for (const r of records) {
        const jid = r.key?.remoteJid || "";
        const alt = r.remoteJidAlt || "";
        const ts = r.messageTimestamp || 0;
        if (ts <= lastSeenTs) continue;
        const msgId = r.key?.id || "";
        if (notifiedMessages.has(msgId)) continue;
        let matched = null;
        for (const c of allContacts) {
          const variants = getPhoneVariants(c.phone);
          if (matchesContact(jid, variants) || matchesContact(alt, variants)) {
            matched = c;
            break;
          }
        }
        if (!matched) continue;
        // No badgear mensajes ya cargados en el chat
        if ((cachedApiMessages[matched.id] || []).some(m => m.msgId === msgId)) {
          notifiedMessages.add(msgId);
          continue;
        }
        notifiedMessages.add(msgId);
        const msgTs = normalizeTsSec(r.messageTimestamp);
        const preview = r.message?.conversation || (r.message?.imageMessage ? "📷 Imagen" : "") || (r.message?.audioMessage ? "🎵 Audio" : "") || "";
        if (!selectedContact || selectedContact.id !== matched.id) {
          recordContactActivity(matched.id, {
            lastTs: msgTs || Math.floor(Date.now() / 1000),
            lastText: preview || undefined,
            unread: Number(matched.unreadCount || 0) + 1
          });
          sortContactsByRecent();
          applyWaFilters();

          const cur = parseInt(localStorage.getItem("wa_notif_count") || "0", 10);
          const n = cur + 1;
          localStorage.setItem("wa_notif_count", String(n));
          if (typeof window.setWaNotifCount === "function") window.setWaNotifCount(n);
        } else if (msgTs) {
          recordContactActivity(matched.id, { lastTs: msgTs, lastText: preview || undefined, clearUnread: true });
          renderContacts();
        }
      }
      for (const r of records) {
        const ts = r.messageTimestamp || 0;
        if (ts > lastSeenTs) lastSeenTs = ts;
      }
      localStorage.setItem("wa_last_seen_ts", String(lastSeenTs));
    } catch (_) {}
  }

  /* =========================
     PUSH NOTIFICATIONS
  ========================= */
  async function pollNewMessages() {
    if (!("Notification" in window) || Notification.permission !== "granted") return;
    try {
      const resp = await fetch(`${API_URL}/chat/findMessages/${INSTANCE}`, {
        method: "POST",
        headers: { "Content-Type": "application/json", apikey: API_KEY },
        body: JSON.stringify({ page: 1, limit: 5 })
      });
      if (!resp.ok) return;
      const data = await resp.json();
      const records = data?.messages?.records || [];
      for (const r of records) {
        const fm = r.key?.fromMe;
        if (fm !== false) continue;
        const jid = r.key?.remoteJid || "";
        const alt = r.remoteJidAlt || "";
        const ts = r.messageTimestamp || 0;
        if (ts <= lastSeenTs) continue;
        const msgId = r.key?.id || "";
        if (notifiedMessages.has(msgId)) continue;
        let matched = null;
        for (const c of allContacts) {
          const variants = getPhoneVariants(c.phone);
          if (matchesContact(jid, variants) || matchesContact(alt, variants)) {
            matched = c;
            break;
          }
        }
        if (!matched) continue;
        notifiedMessages.add(msgId);
        const text =
          r.message?.conversation ||
          (r.message?.imageMessage ? "📷 Imagen" : null) ||
          (r.message?.audioMessage ? "🎵 Audio" : null) ||
          (r.message?.stickerMessage ? "🖼️ Sticker" : null) ||
          "Mensaje nuevo";
        try {
          new Notification("☕ Café Cortero", {
            body: `${matched.name}: ${text}`,
            icon: "/favicon.ico",
            tag: msgId,
            silent: false
          });
        } catch (_) {}
      }
      for (const r of records) {
        const ts = r.messageTimestamp || 0;
        if (ts > lastSeenTs) lastSeenTs = ts;
      }
      localStorage.setItem("wa_last_seen_ts", String(lastSeenTs));
    } catch (_) {}
  }

  /* =========================
     UTILS
  ========================= */
  function showSnack(text, type) {
    const snack = document.getElementById("snackbar");
    if (!snack) return;
    snack.textContent = text;
    snack.className = "snackbar show";
    snack.classList.add(type);
    setTimeout(() => snack.classList.remove("show", "success", "error", "warn"), 3500);
  }

  /* =========================
     EVENTS
  ========================= */
  document.getElementById("wa-back-btn")?.addEventListener("click", () => {
    document.body.classList.remove("wa-chat-open");
    document.querySelector(".wa-sidebar")?.classList.remove("wa-sidebar-hidden");
    chat?.classList.add("hidden");
    noSelection?.classList.remove("hidden");
    selectedContact = null;
    if (messagesRefreshTimer) { clearInterval(messagesRefreshTimer); messagesRefreshTimer = null; }
    renderContacts();
  });

  function applyWaSearch(raw) {
    activeSearchQuery = (raw || "").toLowerCase().trim();
    applyWaFilters();
  }

  document.addEventListener("wa:search", (e) => applyWaSearch(e.detail));
  document.addEventListener("header:search", (e) => applyWaSearch(e.detail));

  sendBtn?.addEventListener("click", handleSend);
  messageInput?.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  });

  /* =========================
     INIT
  ========================= */
  initWhatsAppModule();

  // Start badge checker every 15s (no requiere permisos de notificación)
  setInterval(checkBadge, 15000);
  // Also start immediately when contacts are ready, via a small delay
  setTimeout(() => {
    if (allContacts.length > 0) checkBadge();
  }, 6000);

  // Start notification polling every 30s
  notificationPollTimer = setInterval(pollNewMessages, 30000);
  setTimeout(() => {
    if (allContacts.length > 0) pollNewMessages();
  }, 5000);
});
