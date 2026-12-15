// =====================================================
// ORDER REVIEW BADGES — M3 ADMIN UNSEEN ORDERS TRACKER
// =====================================================

const STORAGE_PREFIX = "cortero_admin_order_badges_v1_";
const PENDING_QUEUE_KEY = "cortero_pending_unseen_orders";
const MAX_STORED_IDS = 500;

const memoryUnseenByAdmin = new Map();
const notifIdsByOrderByAdmin = new Map();

function getStorageKey(adminId) {
  return `${STORAGE_PREFIX}${adminId}`;
}

export function getActiveAdminId() {
  try {
    const raw = localStorage.getItem("cortero_user");
    const u = raw ? JSON.parse(raw) : null;
    if (u && (u.rol === "admin" || u.role === "admin") && u.id) {
      return String(u.id);
    }
  } catch (_) {}
  return null;
}

function drainPendingQueue(state) {
  try {
    const raw = localStorage.getItem(PENDING_QUEUE_KEY);
    if (!raw) return false;
    const queued = JSON.parse(raw);
    localStorage.removeItem(PENDING_QUEUE_KEY);
    if (!Array.isArray(queued) || queued.length === 0) return false;

    const seenSet = new Set(state.seenOrderIds || []);
    const explicitSet = new Set(state.explicitUnseenOrderIds || []);
    let changed = false;

    queued.forEach((id) => {
      if (!id) return;
      const oid = String(id);
      if (seenSet.delete(oid)) changed = true;
      if (!explicitSet.has(oid)) {
        explicitSet.add(oid);
        changed = true;
      }
    });

    if (changed) {
      state.seenOrderIds = Array.from(seenSet).slice(-MAX_STORED_IDS);
      state.explicitUnseenOrderIds = Array.from(explicitSet).slice(-MAX_STORED_IDS);
    }
    return changed;
  } catch (_) {
    return false;
  }
}

function loadState(adminId) {
  const empty = {
    baselineAt: null,
    seenOrderIds: [],
    explicitUnseenOrderIds: [],
    seenNotifIds: []
  };
  if (!adminId) return empty;

  let state = empty;
  try {
    const raw = localStorage.getItem(getStorageKey(adminId));
    if (raw) {
      const parsed = JSON.parse(raw);
      state = {
        baselineAt: parsed.baselineAt || null,
        seenOrderIds: Array.isArray(parsed.seenOrderIds) ? parsed.seenOrderIds.map(String) : [],
        explicitUnseenOrderIds: Array.isArray(parsed.explicitUnseenOrderIds) ? parsed.explicitUnseenOrderIds.map(String) : [],
        seenNotifIds: Array.isArray(parsed.seenNotifIds) ? parsed.seenNotifIds.map(String) : []
      };
    }
  } catch (_) {}

  if (drainPendingQueue(state)) {
    saveState(adminId, state);
  }
  return state;
}

function saveState(adminId, state) {
  if (!adminId) return;
  try {
    const compact = {
      baselineAt: state.baselineAt || null,
      seenOrderIds: Array.from(new Set(state.seenOrderIds || [])).slice(-MAX_STORED_IDS),
      explicitUnseenOrderIds: Array.from(new Set(state.explicitUnseenOrderIds || [])).slice(-MAX_STORED_IDS),
      seenNotifIds: Array.from(new Set(state.seenNotifIds || [])).slice(-MAX_STORED_IDS)
    };
    localStorage.setItem(getStorageKey(adminId), JSON.stringify(compact));
  } catch (_) {}
}

function getWaCount() {
  const raw = parseInt(localStorage.getItem("wa_notif_count") || "0", 10);
  return Number.isFinite(raw) && raw > 0 ? raw : 0;
}

function applyHeaderAndDrawerBadges(unseenCount) {
  window.setAdminOrdersCount?.(unseenCount);
  const waCount = getWaCount();
  window.toggleGlobalNotificationDot?.(unseenCount > 0 || waCount > 0);
}

function dispatchUnseenUpdated(unseenSet) {
  const ids = Array.from(unseenSet);
  applyHeaderAndDrawerBadges(ids.length);
  document.dispatchEvent(
    new CustomEvent("orders:unseen-updated", {
      detail: { ids, count: ids.length }
    })
  );
}

export function enqueuePendingUnseenOrder(orderId) {
  if (!orderId) return;
  const oid = String(orderId);
  try {
    const raw = localStorage.getItem(PENDING_QUEUE_KEY);
    const list = raw ? JSON.parse(raw) : [];
    const next = Array.isArray(list) ? list.map(String) : [];
    if (!next.includes(oid)) {
      next.push(oid);
      localStorage.setItem(PENDING_QUEUE_KEY, JSON.stringify(next.slice(-100)));
    }
  } catch (_) {}
}

export function getUnseenOrderIds(adminId = getActiveAdminId()) {
  if (!adminId) return new Set();
  const state = loadState(adminId);
  const mem = memoryUnseenByAdmin.get(adminId);
  const seenSet = new Set(state.seenOrderIds);
  const result = new Set();

  if (mem) {
    mem.forEach((id) => {
      if (!seenSet.has(id)) result.add(id);
    });
  }
  state.explicitUnseenOrderIds.forEach((id) => {
    if (!seenSet.has(id)) result.add(id);
  });

  memoryUnseenByAdmin.set(adminId, result);
  return new Set(result);
}

export function markOrderUnseenLocal(orderId, adminId = getActiveAdminId()) {
  if (!orderId) return new Set();
  const oid = String(orderId);
  if (!adminId) {
    enqueuePendingUnseenOrder(oid);
    return new Set();
  }

  const state = loadState(adminId);
  state.seenOrderIds = state.seenOrderIds.filter((id) => id !== oid);
  if (!state.explicitUnseenOrderIds.includes(oid)) {
    state.explicitUnseenOrderIds.push(oid);
  }
  saveState(adminId, state);

  const unseen = getUnseenOrderIds(adminId);
  unseen.add(oid);
  memoryUnseenByAdmin.set(adminId, unseen);
  dispatchUnseenUpdated(unseen);
  return new Set(unseen);
}

async function ensureBaseline(sb, adminId, state) {
  if (state.baselineAt) return state.baselineAt;
  let baseline = new Date().toISOString();
  try {
    const { data, error } = await sb
      .from("orders")
      .select("created_at")
      .order("created_at", { ascending: false })
      .limit(1);
    if (!error && Array.isArray(data) && data.length > 0 && data[0]?.created_at) {
      baseline = data[0].created_at;
    }
  } catch (_) {}
  state.baselineAt = baseline;
  saveState(adminId, state);
  return baseline;
}

export async function syncUnseenOrders(sb, adminId = getActiveAdminId()) {
  if (!sb || !adminId) return new Set();

  const state = loadState(adminId);
  const baselineAt = await ensureBaseline(sb, adminId, state);

  const [ordersRes, notifsRes] = await Promise.all([
    sb
      .from("orders")
      .select("id, status, created_at")
      .gt("created_at", baselineAt),
    sb
      .from("notifications")
      .select("id, type, metadata, created_at")
      .in("type", ["new_order", "order_cancelled"])
      .gt("created_at", baselineAt)
  ]);

  // Recargar tras await para capturar marcas locales concurrentes
  const latestState = loadState(adminId);
  if (!latestState.baselineAt) latestState.baselineAt = baselineAt;

  const seenOrderSet = new Set(latestState.seenOrderIds);
  const seenNotifSet = new Set(latestState.seenNotifIds);
  const unseenSet = new Set();
  const notifMap = new Map();

  if (!ordersRes?.error && Array.isArray(ordersRes.data)) {
    ordersRes.data.forEach((o) => {
      if (!o?.id) return;
      const oid = String(o.id);
      if (!seenOrderSet.has(oid)) {
        unseenSet.add(oid);
      }
    });
  }

  latestState.explicitUnseenOrderIds.forEach((oid) => {
    if (!seenOrderSet.has(oid)) {
      unseenSet.add(oid);
    }
  });

  if (!notifsRes?.error && Array.isArray(notifsRes.data)) {
    notifsRes.data.forEach((n) => {
      if (!n?.id) return;
      const nid = String(n.id);
      const oid = n?.metadata?.order_id ? String(n.metadata.order_id) : null;
      if (!oid) return;

      if (!notifMap.has(oid)) notifMap.set(oid, new Set());
      notifMap.get(oid).add(nid);

      if (seenNotifSet.has(nid)) return;

      if (n.type === "order_cancelled") {
        // Si fue cancelado recientemente tras haberse visto antes, vuelve a requerir revisión
        if (latestState.seenOrderIds.includes(oid)) {
          latestState.seenOrderIds = latestState.seenOrderIds.filter((id) => id !== oid);
        }
        unseenSet.add(oid);
      } else if (n.type === "new_order" && !seenOrderSet.has(oid)) {
        unseenSet.add(oid);
      }
    });
  }

  if (unseenSet.size > 0) {
    try {
      const { data: existingRows, error: existErr } = await sb
        .from("orders")
        .select("id")
        .in("id", Array.from(unseenSet));
      if (!existErr && Array.isArray(existingRows)) {
        const existingSet = new Set(existingRows.map((r) => String(r.id)));
        Array.from(unseenSet).forEach((oid) => {
          if (!existingSet.has(oid)) {
            unseenSet.delete(oid);
            if (!latestState.seenOrderIds.includes(oid)) {
              latestState.seenOrderIds.push(oid);
            }
            latestState.explicitUnseenOrderIds = latestState.explicitUnseenOrderIds.filter((id) => id !== oid);
            const mappedNotifs = notifMap.get(oid);
            if (mappedNotifs) {
              mappedNotifs.forEach((nid) => {
                if (!latestState.seenNotifIds.includes(nid)) {
                  latestState.seenNotifIds.push(nid);
                }
              });
            }
          }
        });
      }
    } catch (_) {}
  }

  saveState(adminId, latestState);
  notifIdsByOrderByAdmin.set(adminId, notifMap);
  memoryUnseenByAdmin.set(adminId, unseenSet);
  dispatchUnseenUpdated(unseenSet);

  return new Set(unseenSet);
}

export async function markOrderSeen(sb, adminId = getActiveAdminId(), orderId) {
  if (!adminId || !orderId) return new Set();
  const oid = String(orderId);
  const state = loadState(adminId);

  if (!state.seenOrderIds.includes(oid)) {
    state.seenOrderIds.push(oid);
  }
  state.explicitUnseenOrderIds = state.explicitUnseenOrderIds.filter((id) => id !== oid);

  const notifMap = notifIdsByOrderByAdmin.get(adminId);
  const mappedNotifs = notifMap?.get(oid);
  if (mappedNotifs) {
    mappedNotifs.forEach((nid) => {
      if (!state.seenNotifIds.includes(nid)) {
        state.seenNotifIds.push(nid);
      }
    });
  }

  saveState(adminId, state);

  const unseen = getUnseenOrderIds(adminId);
  unseen.delete(oid);
  memoryUnseenByAdmin.set(adminId, unseen);
  dispatchUnseenUpdated(unseen);

  if (sb) {
    try {
      await sb
        .from("notifications")
        .update({ is_read: true })
        .eq("user_id", adminId)
        .eq("is_read", false)
        .filter("metadata->>order_id", "eq", oid);
    } catch (_) {}
  }

  return new Set(unseen);
}

window.addEventListener("storage", (e) => {
  const adminId = getActiveAdminId();
  if (!adminId) return;
  if (e.key === getStorageKey(adminId) || e.key === PENDING_QUEUE_KEY || e.key === "wa_notif_count") {
    const unseen = getUnseenOrderIds(adminId);
    dispatchUnseenUpdated(unseen);
  }
});

window.CorteroOrderBadges = {
  getActiveAdminId,
  getUnseenOrderIds,
  markOrderUnseenLocal,
  enqueuePendingUnseenOrder,
  syncUnseenOrders,
  markOrderSeen
};
