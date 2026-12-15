// =====================================================
// SOBRE NOSOTROS — CMS & EDITOR VISUAL INLINE (ADMIN)
// =====================================================

const BUCKET_NAME = "site-assets";

function getSupabase() {
  return window.supabaseClient || window.supabase || null;
}

function getCachedUserRole() {
  try {
    const raw = localStorage.getItem("cortero_user");
    const u = raw ? JSON.parse(raw) : null;
    return u?.rol || null;
  } catch (_) {
    return null;
  }
}

async function isAdminUser() {
  const sb = getSupabase();
  if (!sb) return getCachedUserRole() === "admin";
  try {
    const { data: auth } = await sb.auth.getUser();
    if (!auth?.user) return false;
    const { data: profile } = await sb
      .from("users")
      .select("rol")
      .eq("id", auth.user.id)
      .maybeSingle();
    return profile?.rol === "admin";
  } catch (_) {
    return getCachedUserRole() === "admin";
  }
}

async function compressToWebP(file, maxWidth = 1400, quality = 0.84) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        let w = img.width;
        let h = img.height;
        if (w > maxWidth) {
          h = Math.round((h * maxWidth) / w);
          w = maxWidth;
        }
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0, w, h);
        canvas.toBlob(
          (blob) => (blob ? resolve(blob) : reject(new Error("No se pudo comprimir la imagen"))),
          "image/webp",
          quality
        );
      };
      img.onerror = () => reject(new Error("Imagen inválida"));
      img.src = e.target.result;
    };
    reader.onerror = () => reject(new Error("Error al leer archivo"));
    reader.readAsDataURL(file);
  });
}

async function uploadImageToStorage(file, prefix = "sobre_nosotros") {
  const sb = getSupabase();
  if (!sb) throw new Error("Supabase no disponible");
  const blob = await compressToWebP(file);
  const fileName = `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}.webp`;
  const { error } = await sb.storage
    .from(BUCKET_NAME)
    .upload(fileName, blob, { contentType: "image/webp", upsert: true });
  if (error) throw error;
  const { data: pub } = sb.storage.from(BUCKET_NAME).getPublicUrl(fileName);
  return pub.publicUrl;
}

function showToast(msg, type = "info") {
  let toast = document.getElementById("ns-cms-toast");
  if (!toast) {
    toast = document.createElement("div");
    toast.id = "ns-cms-toast";
    toast.style.cssText =
      "position:fixed;bottom:84px;left:50%;transform:translateX(-50%);z-index:99999;padding:12px 20px;border-radius:14px;font-family:Poppins,sans-serif;font-size:13px;font-weight:600;color:#fff;box-shadow:0 8px 24px rgba(0,0,0,0.22);transition:opacity .2s ease;pointer-events:none;";
    document.body.appendChild(toast);
  }
  toast.style.background = type === "error" ? "#C62828" : type === "success" ? "#2E7D32" : "#2B2B2B";
  toast.textContent = msg;
  toast.style.opacity = "1";
  clearTimeout(toast._t);
  toast._t = setTimeout(() => {
    toast.style.opacity = "0";
  }, 3200);
}

export async function loadSobreNosotrosConfig() {
  try {
    let settings = null;
    if (typeof window.loadSiteSettings === "function") {
      settings = await Promise.race([
        window.loadSiteSettings(),
        new Promise((resolve) => setTimeout(() => resolve(null), 4000)),
      ]);
    }
    if (!settings && getSupabase()) {
      const { data } = await getSupabase()
        .from("site_settings")
        .select("sobre_nosotros_config")
        .eq("id", 1)
        .maybeSingle();
      settings = data || null;
    }
    const cfg = settings?.sobre_nosotros_config;
    return cfg && typeof cfg === "object" ? cfg : {};
  } catch (_) {
    return {};
  }
}

export function getGalleryItems(config, key, fallback) {
  const saved = config?.galleries?.[key];
  if (Array.isArray(saved) && saved.length > 0) {
    return saved.map((item) => ({ ...item }));
  }
  return fallback.map((item) => ({ ...item }));
}

export function applySobreNosotrosTextsAndImages(config) {
  if (!config || typeof config !== "object") return;
  const texts = config.texts || {};
  document.querySelectorAll("[data-cms-key]").forEach((el) => {
    const key = el.getAttribute("data-cms-key");
    if (key && typeof texts[key] === "string" && texts[key].trim() !== "") {
      el.textContent = texts[key];
    }
  });

  const images = config.images || {};
  const storyImg = document.querySelector("#story .ns-story-image-col img");
  if (storyImg && images.story) storyImg.src = images.story;

  const identityImg = document.querySelector("#identity .ns-image-card img");
  if (identityImg && images.identity) identityImg.src = images.identity;
}

function injectEditorStyles() {
  if (document.getElementById("ns-cms-styles")) return;
  const style = document.createElement("style");
  style.id = "ns-cms-styles";
  style.textContent = `
    .ns-cms-fab-wrap {
      position: fixed;
      right: 20px;
      bottom: 20px;
      z-index: 9500;
      display: flex;
      align-items: center;
      gap: 10px;
      font-family: 'Poppins', sans-serif;
    }
    .ns-cms-btn {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      height: 48px;
      padding: 0 20px;
      border-radius: 16px;
      border: none;
      cursor: pointer;
      font-family: 'Poppins', sans-serif;
      font-size: 14px;
      font-weight: 600;
      box-shadow: 0 6px 20px rgba(0,0,0,0.2);
      transition: transform .15s ease, background .15s ease;
    }
    .ns-cms-btn:active { transform: scale(0.97); }
    .ns-cms-btn-primary { background: #377b4c; color: #fff; }
    .ns-cms-btn-secondary { background: #fff; color: #2B2B2B; border: 1.5px solid #D5DFD8; }
    .ns-cms-btn-danger { background: #C62828; color: #fff; }
    .ns-cms-editing [data-cms-key] {
      outline: 2px dashed rgba(55, 123, 76, 0.75);
      outline-offset: 4px;
      border-radius: 6px;
      cursor: text;
      pointer-events: auto !important;
      user-select: text !important;
      -webkit-user-select: text !important;
      position: relative;
      z-index: 15;
      transition: outline-color .15s ease, background .15s ease;
    }
    .ns-cms-editing .ns-hero [data-cms-key],
    .ns-cms-editing .ns-land-v2 [data-cms-key],
    .ns-cms-editing .ns-process-section [data-cms-key],
    .ns-cms-editing .ns-section-cta [data-cms-key] {
      outline-color: rgba(255, 255, 255, 0.85);
    }
    .ns-cms-editing [data-cms-key]:focus {
      outline-style: solid;
      background: rgba(55, 123, 76, 0.12);
    }
    .ns-cms-img-overlay {
      position: absolute;
      inset: 0;
      display: flex;
      align-items: center;
      justify-content: center;
      background: rgba(0, 0, 0, 0.36);
      border-radius: inherit;
      z-index: 25;
    }
    .ns-cms-gallery-btn {
      position: absolute;
      top: 14px;
      right: 14px;
      z-index: 40;
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 8px 14px;
      border-radius: 999px;
      border: 1.5px solid rgba(255,255,255,0.85);
      background: rgba(55, 123, 76, 0.94);
      color: #fff;
      font-family: 'Poppins', sans-serif;
      font-size: 12px;
      font-weight: 600;
      cursor: pointer;
      box-shadow: 0 4px 14px rgba(0,0,0,0.25);
    }
    .ns-cms-editing .ns-hero .ns-cms-gallery-btn {
      top: 76px;
      right: 16px;
    }
    .ns-cms-modal-backdrop {
      position: fixed;
      inset: 0;
      background: rgba(0,0,0,0.52);
      z-index: 9800;
      display: flex;
      align-items: flex-end;
      justify-content: center;
      padding: 0;
    }
    @media (min-width: 769px) {
      .ns-cms-modal-backdrop { align-items: center; padding: 24px; }
    }
    .ns-cms-modal {
      width: 100%;
      max-width: 680px;
      max-height: 90dvh;
      background: #fff;
      border-radius: 28px 28px 0 0;
      display: flex;
      flex-direction: column;
      overflow: hidden;
      font-family: 'Poppins', sans-serif;
      box-shadow: 0 18px 48px rgba(0,0,0,0.28);
    }
    @media (min-width: 769px) {
      .ns-cms-modal { border-radius: 24px; max-height: 85vh; }
    }
    .ns-cms-modal-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 16px 20px;
      border-bottom: 1px solid #EAEFED;
    }
    .ns-cms-modal-head h3 {
      margin: 0;
      font-size: 16px;
      font-weight: 700;
      color: #512615;
    }
    .ns-cms-modal-close {
      width: 36px;
      height: 36px;
      border-radius: 50%;
      border: none;
      background: #F5F7F6;
      color: #2B2B2B;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      justify-content: center;
    }
    .ns-cms-modal-body {
      padding: 16px 20px;
      overflow-y: auto;
      display: flex;
      flex-direction: column;
      gap: 12px;
    }
    .ns-cms-gal-item {
      display: flex;
      align-items: center;
      gap: 12px;
      padding: 10px;
      border: 1.5px solid #EAEFED;
      border-radius: 16px;
      background: #fff;
    }
    .ns-cms-gal-item img {
      width: 64px;
      height: 64px;
      border-radius: 12px;
      object-fit: cover;
      flex-shrink: 0;
    }
    .ns-cms-gal-fields {
      flex: 1;
      min-width: 0;
      display: flex;
      flex-direction: column;
      gap: 6px;
    }
    .ns-cms-gal-fields input {
      width: 100%;
      height: 38px;
      padding: 0 12px;
      border-radius: 10px;
      border: 1.5px solid #D5DFD8;
      font-family: 'Poppins', sans-serif;
      font-size: 13px;
      color: #2B2B2B;
      box-sizing: border-box;
    }
    .ns-cms-gal-fields input:focus {
      outline: none;
      border-color: #377b4c;
    }
    .ns-cms-gal-del {
      width: 36px;
      height: 36px;
      border-radius: 10px;
      border: none;
      background: rgba(198, 40, 40, 0.1);
      color: #C62828;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
    }
    .ns-cms-modal-foot {
      padding: 14px 20px;
      border-top: 1px solid #EAEFED;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      background: #fff;
    }
  `;
  document.head.appendChild(style);
}

export async function initSobreNosotrosAdminEditor(initialConfig, galleryRegistry) {
  const wantsEdit = new URLSearchParams(window.location.search).get("edit") === "1";
  if (!wantsEdit) return;

  const isAdmin = await isAdminUser();
  if (!isAdmin) return;

  injectEditorStyles();

  const workingConfig = {
    texts: { ...(initialConfig?.texts || {}) },
    images: { ...(initialConfig?.images || {}) },
    galleries: { ...(initialConfig?.galleries || {}) },
  };

  Object.keys(galleryRegistry).forEach((key) => {
    if (!Array.isArray(workingConfig.galleries[key])) {
      workingConfig.galleries[key] = galleryRegistry[key].items.map((item) => ({ ...item }));
    }
  });

  let isEditing = false;
  const fabWrap = document.createElement("div");
  fabWrap.className = "ns-cms-fab-wrap";
  document.body.appendChild(fabWrap);

  function openGalleryModal(galKey) {
    const reg = galleryRegistry[galKey];
    if (!reg) return;
    const list = workingConfig.galleries[galKey] || [];

    const backdrop = document.createElement("div");
    backdrop.className = "ns-cms-modal-backdrop";

    const renderModal = () => {
      backdrop.innerHTML = `
        <div class="ns-cms-modal" role="dialog" aria-modal="true">
          <div class="ns-cms-modal-head">
            <h3>${reg.label} (${list.length})</h3>
            <button type="button" class="ns-cms-modal-close" aria-label="Cerrar">
              <span class="material-symbols-outlined">close</span>
            </button>
          </div>
          <div class="ns-cms-modal-body">
            ${list.map((item, idx) => {
              const imgSrc = item[reg.imgField] || "";
              const titleVal = reg.titleField ? (item[reg.titleField] || "") : "";
              const descVal = reg.descField ? (item[reg.descField] || "") : "";
              return `
                <div class="ns-cms-gal-item" data-idx="${idx}">
                  <img src="${imgSrc}" alt="">
                  <div class="ns-cms-gal-fields">
                    ${reg.titleField ? `<input type="text" data-field="title" placeholder="Título" value="${String(titleVal).replace(/"/g, "&quot;")}">` : ""}
                    ${reg.descField ? `<input type="text" data-field="desc" placeholder="Descripción" value="${String(descVal).replace(/"/g, "&quot;")}">` : ""}
                    ${!reg.titleField && !reg.descField ? `<input type="text" data-field="alt" placeholder="Descripción breve (alt)" value="${String(item.alt || "").replace(/"/g, "&quot;")}">` : ""}
                  </div>
                  <button type="button" class="ns-cms-gal-del" title="Eliminar foto">
                    <span class="material-symbols-outlined">delete</span>
                  </button>
                </div>
              `;
            }).join("")}
          </div>
          <div class="ns-cms-modal-foot">
            <label class="ns-cms-btn ns-cms-btn-secondary" style="height:42px;padding:0 16px;">
              <span class="material-symbols-outlined" style="font-size:18px;">add_photo_alternate</span>
              Agregar fotos
              <input type="file" accept="image/jpeg,image/png,image/webp" multiple hidden>
            </label>
            <button type="button" class="ns-cms-btn ns-cms-btn-primary js-modal-done" style="height:42px;padding:0 18px;">
              Listo
            </button>
          </div>
        </div>
      `;

      backdrop.querySelector(".ns-cms-modal-close")?.addEventListener("click", () => backdrop.remove());
      backdrop.querySelector(".js-modal-done")?.addEventListener("click", () => {
        updateGalleryCounts();
        backdrop.remove();
        showToast("Galería actualizada. Pulsa Guardar cambios para publicar.", "info");
      });

      backdrop.querySelectorAll(".ns-cms-gal-item").forEach((row) => {
        const idx = Number(row.dataset.idx);
        row.querySelectorAll("input").forEach((inp) => {
          inp.addEventListener("input", () => {
            const f = inp.dataset.field;
            if (f === "title" && reg.titleField) list[idx][reg.titleField] = inp.value;
            else if (f === "desc" && reg.descField) list[idx][reg.descField] = inp.value;
            else if (f === "alt") list[idx].alt = inp.value;
          });
        });
        row.querySelector(".ns-cms-gal-del")?.addEventListener("click", () => {
          list.splice(idx, 1);
          renderModal();
        });
      });

      const fileInput = backdrop.querySelector('input[type="file"]');
      fileInput?.addEventListener("change", async (e) => {
        const files = Array.from(e.target.files || []);
        if (!files.length) return;
        showToast("Subiendo imágenes...", "info");
        try {
          for (const f of files) {
            const url = await uploadImageToStorage(f, `sn_${galKey}`);
            const newItem = { [reg.imgField]: url };
            if (reg.imgField !== "alt") newItem.alt = reg.label;
            if (reg.titleField) newItem[reg.titleField] = "Nuevo elemento";
            if (reg.descField) newItem[reg.descField] = "";
            if (reg.defaults) Object.assign(newItem, reg.defaults);
            if (galKey === "valuesMasonry") newItem.id = String(Date.now() + Math.random());
            list.push(newItem);
          }
          renderModal();
          showToast("Fotos agregadas", "success");
        } catch (err) {
          console.error(err);
          showToast(err.message || "Error al subir imagen", "error");
        }
      });
    };

    backdrop.addEventListener("click", (e) => {
      if (e.target === backdrop) backdrop.remove();
    });
    renderModal();
    document.body.appendChild(backdrop);
  }

  function updateGalleryCounts() {
    document.querySelectorAll(".ns-cms-gallery-btn").forEach((btn) => {
      const k = btn.dataset.galKey;
      const n = (workingConfig.galleries[k] || []).length;
      const lbl = galleryRegistry[k]?.label || "Galería";
      btn.querySelector(".js-gal-label").textContent = `${lbl} (${n})`;
    });
  }

  function attachSingleImageOverlay(selector, imageKey) {
    const img = document.querySelector(selector);
    const wrap = img?.parentElement;
    if (!img || !wrap) return;
    if (getComputedStyle(wrap).position === "static") wrap.style.position = "relative";
    const overlay = document.createElement("div");
    overlay.className = "ns-cms-img-overlay";
    overlay.innerHTML = `
      <label class="ns-cms-btn ns-cms-btn-secondary" style="height:40px;padding:0 16px;">
        <span class="material-symbols-outlined" style="font-size:18px;">photo_camera</span>
        Cambiar imagen
        <input type="file" accept="image/jpeg,image/png,image/webp" hidden>
      </label>
    `;
    overlay.querySelector("input")?.addEventListener("change", async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      showToast("Subiendo imagen...", "info");
      try {
        const url = await uploadImageToStorage(file, `sn_${imageKey}`);
        img.src = url;
        workingConfig.images[imageKey] = url;
        showToast("Imagen lista. Pulsa Guardar cambios.", "success");
      } catch (err) {
        console.error(err);
        showToast(err.message || "Error al subir imagen", "error");
      }
    });
    wrap.appendChild(overlay);
  }

  function attachGalleryButtons() {
    Object.entries(galleryRegistry).forEach(([key, reg]) => {
      const host = document.getElementById(reg.hostId);
      const container = host?.closest("section") || host?.parentElement;
      if (!container) return;
      if (getComputedStyle(container).position === "static") container.style.position = "relative";
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "ns-cms-gallery-btn";
      btn.dataset.galKey = key;
      const count = (workingConfig.galleries[key] || []).length;
      btn.innerHTML = `
        <span class="material-symbols-outlined" style="font-size:16px;">collections</span>
        <span class="js-gal-label">${reg.label} (${count})</span>
      `;
      btn.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        openGalleryModal(key);
      });
      container.appendChild(btn);
    });
  }

  function enterEditMode() {
    if (isEditing) return;
    isEditing = true;
    document.body.classList.add("ns-cms-editing");
    document.querySelectorAll("[data-cms-key]").forEach((el) => {
      el.setAttribute("contenteditable", "true");
    });
    attachSingleImageOverlay("#story .ns-story-image-col img", "story");
    attachSingleImageOverlay("#identity .ns-image-card img", "identity");
    attachGalleryButtons();
    renderFab();
  }

  function exitEditMode(reload = false) {
    isEditing = false;
    document.body.classList.remove("ns-cms-editing");
    document.querySelectorAll("[data-cms-key]").forEach((el) => {
      el.removeAttribute("contenteditable");
    });
    document.querySelectorAll(".ns-cms-img-overlay, .ns-cms-gallery-btn").forEach((el) => el.remove());
    if (reload) {
      window.location.href = window.location.pathname;
      return;
    }
    renderFab();
  }

  async function saveAllChanges() {
    const sb = getSupabase();
    if (!sb) return showToast("Supabase no disponible", "error");

    document.querySelectorAll("[data-cms-key]").forEach((el) => {
      const key = el.getAttribute("data-cms-key");
      if (key) workingConfig.texts[key] = el.textContent.trim();
    });

    showToast("Guardando cambios...", "info");
    try {
      const { error } = await sb
        .from("site_settings")
        .upsert(
          {
            id: 1,
            sobre_nosotros_config: workingConfig,
            updated_at: new Date().toISOString(),
          },
          { onConflict: "id" }
        );
      if (error) throw error;
      showToast("✅ Cambios guardados correctamente", "success");
      setTimeout(() => exitEditMode(true), 700);
    } catch (err) {
      console.error("❌ Error guardando Sobre nosotros:", err);
      showToast(err.message || "Error al guardar cambios", "error");
    }
  }

  function renderFab() {
    if (!isEditing) {
      fabWrap.innerHTML = `
        <button type="button" class="ns-cms-btn ns-cms-btn-primary js-enter-edit">
          <span class="material-symbols-outlined" style="font-size:20px;">edit</span>
          Editar página
        </button>
      `;
      fabWrap.querySelector(".js-enter-edit")?.addEventListener("click", enterEditMode);
    } else {
      fabWrap.innerHTML = `
        <button type="button" class="ns-cms-btn ns-cms-btn-secondary js-cancel-edit">
          Cancelar
        </button>
        <button type="button" class="ns-cms-btn ns-cms-btn-primary js-save-edit">
          <span class="material-symbols-outlined" style="font-size:20px;">save</span>
          Guardar cambios
        </button>
      `;
      fabWrap.querySelector(".js-cancel-edit")?.addEventListener("click", () => exitEditMode(true));
      fabWrap.querySelector(".js-save-edit")?.addEventListener("click", saveAllChanges);
    }
  }

  enterEditMode();
}
