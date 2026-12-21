console.log("⚙️ admin-configuracion.js");

/* ============================================================
   LIMPIAR URL LOCALHOST (datos corruptos)
   ============================================================ */
function urlValida(url) {
  if (!url) return "";
  if (/localhost|127\.0\.0\.1/.test(url)) return "";
  return url;
}

/* ============================================================
   ESPERAR SUPABASE
   ============================================================ */
function esperarSupabase() {
  return new Promise(resolve => {
    if (window.supabaseClient) return resolve();
    const i = setInterval(() => {
      if (window.supabaseClient) { clearInterval(i); resolve(); }
    }, 80);
  });
}

/* ============================================================
   ELEMENTOS
   ============================================================ */
const form = document.getElementById("configForm");
// Conserva los controles originales y sus eventos dentro del campo delineado.
form.querySelectorAll("input.config-input, textarea.config-input").forEach(control => {
  const label = form.querySelector(`label[for="${control.id}"]`);
  if (!label) return;
  control.placeholder = " ";
  const field = document.createElement("div");
  field.className = "slide-text-field config-material-field";
  control.before(field);
  field.append(control, label);
});
const slidesContainer = document.getElementById("slides-container");
const btnAddSlide = document.getElementById("btnAddSlide");
const slideUploadInput = document.getElementById("slideUploadInput");

const historiaTitulo = document.getElementById("historia_titulo");
const historiaSubtitulo = document.getElementById("historia_subtitulo");
const historiaLead = document.getElementById("historia_lead");
const historiaBody = document.getElementById("historia_body");
function ajustarTextoHistoria() {
  document.querySelectorAll("textarea.config-textarea").forEach(field => {
    if (!field || !field.getClientRects().length) return;
    field.style.height = "auto";
    const border = field.offsetHeight - field.clientHeight;
    field.style.height = `${field.scrollHeight + border}px`;
    field.style.overflowY = "hidden";
  });
}
document.querySelectorAll("textarea.config-textarea").forEach(field => field.addEventListener("input", ajustarTextoHistoria));
window.addEventListener("resize", ajustarTextoHistoria);
const historiaPreview = document.getElementById("historiaPreview");
const historiaImgUpload = document.getElementById("historiaImgUpload");
const historiaImgInput = document.getElementById("historiaImgInput");

const whatsappNumero = document.getElementById("whatsapp_numero");
const whatsappNumero2 = document.getElementById("whatsapp_numero2");
const facebookUrl = document.getElementById("facebook_url");
const instagramUrl = document.getElementById("instagram_url");


// Logo y footer
const logoInput = document.getElementById("logoInput");
const logoPreview = document.getElementById("logoPreview");
const btnUploadLogo = document.getElementById("btnUploadLogo");
const btnRestoreLogo = document.getElementById("btnRestoreLogo");
const logoInputSec = document.getElementById("logoInputSec");
const logoSecPreview = document.getElementById("logoSecPreview");
const btnUploadLogoSec = document.getElementById("btnUploadLogoSec");
const btnRestoreLogoSec = document.getElementById("btnRestoreLogoSec");
const footerTextInput = document.getElementById("footerTextInput");

// Reseñas
const reviewsAdminList = document.getElementById("reviewsAdminList");

let logoBlob = null;
let logoSecBlob = null;
let originalLogoUrl = "";
let originalLogoSecUrl = "";
let originalHistoriaImgUrl = "";

// Páginas legales
const privacyEditor = document.getElementById("privacyEditor");
const termsEditor = document.getElementById("termsEditor");

const BUCKET = "site-assets";
const STORAGE_URL = "https://eaipcuvvddyrqkbmjmvw.supabase.co/storage/v1/object/public";

let slides = [];
let historiaImagenBlob = null;
let pendingSlideUploads = []; // índices de slides con nuevas imágenes por subir
let slidesDirty = false;

function syncSlidesActionButtons() {
  const sheetDone = sectionSheetEl?.querySelector(".side-sheet-done");
  if (sheetDone && sectionSheetEl?._section?.scope === "slides") {
    sheetDone.textContent = slidesDirty ? "Guardar cambios" : "Agregar imagen";
  }
  if (btnDesktopSave && activeDesktopSection?.scope === "slides") {
    btnDesktopSave.textContent = slidesDirty ? "Guardar cambios" : "Agregar imagen";
  }
}

function markSlidesDirty() {
  slidesDirty = true;
  syncSlidesActionButtons();
}

/* ============================================================
   COMPRIMIR IMAGEN (max 1920px, WebP/JPEG)
   ============================================================ */
function comprimirImagen(file, maxWidth = 1920, quality = 0.82) {
  return new Promise(resolve => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement("canvas");
      let w = img.width, h = img.height;
      if (w > maxWidth) { h = h * maxWidth / w; w = maxWidth; }
      canvas.width = w; canvas.height = h;
      const ctx = canvas.getContext("2d");
      ctx.drawImage(img, 0, 0, w, h);
      canvas.toBlob(blob => resolve(blob), "image/webp", quality);
    };
    img.src = URL.createObjectURL(file);
  });
}

/* ============================================================
   SUBIR ARCHIVO AL BUCKET
   ============================================================ */
async function subirArchivo(blob, fileName) {
  const { data, error } = await window.supabaseClient
    .storage
    .from(BUCKET)
    .upload(fileName, blob, { upsert: true, contentType: "image/webp" });
  if (error) throw error;
  return `${STORAGE_URL}/${BUCKET}/${fileName}`;
}

/* ============================================================
   GENERAR NOMBRE ÚNICO
   ============================================================ */
function generarNombre() {
  return `slide_${Date.now()}_${Math.random().toString(36).slice(2, 8)}.webp`;
}

/* ============================================================
   RENDERIZAR SLIDES
   ============================================================ */
function renderSlides() {
  slidesContainer.classList.add("slides-masonry");
  slidesContainer.innerHTML = "";
  slides.forEach((slide, i) => {
    if (slide._draft && !slide.url && !slide._blob) return;
    const div = document.createElement("div");
    div.className = "slide-item slide-masonry-card";
    div.style.setProperty("--m-idx", String(Math.min(i, 18)));
    div.draggable = true;
    div.tabIndex = 0;
    div.setAttribute("role", "button");
    div.setAttribute("aria-label", `Editar imagen ${i + 1}`);

    const hasSrc = Boolean(slide.url || slide._blob);
    const thumbHtml = hasSrc
      ? `<img class="slide-thumb" src="${slideImgSrc(slide)}" alt="Imagen ${i + 1}" draggable="false">`
      : `<span class="material-symbols-outlined slide-thumb-empty">image</span>`;
    const subText = slide.titulo ? escapeHtml(slide.titulo) : "Toca para cambiar";

    div.innerHTML = `
      <div class="slide-masonry-media">
        ${thumbHtml}
        <span class="slide-masonry-badge">#${i + 1}</span>
        <span class="material-symbols-outlined slide-drag-handle slide-masonry-drag" aria-hidden="true" title="Arrastrar para reordenar">drag_indicator</span>
        <button type="button" class="slide-row-delete slide-masonry-delete" aria-label="Eliminar imagen ${i + 1}" title="Eliminar imagen">
          <span class="material-symbols-outlined">delete</span>
        </button>
        <div class="slide-masonry-caption">
          <strong>Imagen ${i + 1}</strong>
          <span>${subText}</span>
        </div>
      </div>
    `;

    // Click en la imagen: abre el bottom sheet de edición del slide
    div._slide = slide;
    const delBtn = div.querySelector(".slide-row-delete");
    delBtn?.addEventListener("click", (e) => {
      e.stopPropagation();
      const idx = slides.indexOf(slide);
      if (idx > -1) slides.splice(idx, 1);
      markSlidesDirty();
      renderSlides();
    });

    let holdTimer, draggingTouch = false, startX = 0, startY = 0;
    let suppressClickUntil = 0;
    const finishTouch = (cancelled = false) => {
      clearTimeout(holdTimer);
      if (!draggingTouch) return;
      draggingTouch = false;
      suppressClickUntil = Date.now() + 700;
      slidesContainer.dataset.suppressClickUntil = suppressClickUntil;
      div.classList.remove("touch-reordering");
      if (!cancelled) {
        slides = Array.from(slidesContainer.children).map(item => item._slide).filter(Boolean);
        markSlidesDirty();
      }
      renderSlides();
    };
    div.addEventListener("touchstart", e => {
      if (e.target.closest(".slide-row-delete")) return;
      if (e.touches.length !== 1) { finishTouch(true); return; }
      startX = e.touches[0].clientX;
      startY = e.touches[0].clientY;
      const delay = e.target.closest(".slide-drag-handle") ? 110 : 400;
      holdTimer = setTimeout(() => {
        draggingTouch = true;
        suppressClickUntil = Date.now() + 60000;
        div.classList.add("touch-reordering");
      }, delay);
    }, { passive: true });
    div.addEventListener("touchmove", e => {
      if (e.touches.length !== 1) { finishTouch(true); return; }
      const touch = e.touches[0];
      if (!draggingTouch) {
        if (Math.hypot(touch.clientX - startX, touch.clientY - startY) > 8) clearTimeout(holdTimer);
        return;
      }
      if (e.cancelable) e.preventDefault();
      const target = document.elementFromPoint(touch.clientX, touch.clientY)?.closest(".slide-item");
      if (!target || target === div || target.parentElement !== slidesContainer) return;
      const items = Array.from(slidesContainer.children);
      if (items.indexOf(div) < items.indexOf(target)) target.after(div);
      else target.before(div);
    }, { passive: false });
    div.addEventListener("touchend", () => finishTouch(), { passive: true });
    div.addEventListener("touchcancel", () => finishTouch(true), { passive: true });
    div.addEventListener("contextmenu", e => e.preventDefault());
    div.addEventListener("click", e => {
      if (e.target.closest(".slide-row-delete")) return;
      if (Date.now() < Math.max(suppressClickUntil, Number(slidesContainer.dataset.suppressClickUntil) || 0)) { e.preventDefault(); return; }
      abrirSlideSheet(slide);
    });
    div.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") { e.preventDefault(); abrirSlideSheet(slide); }
    });

    // Drag & Drop para reordenar
    div.addEventListener("dragstart", (e) => {
      e.dataTransfer.effectAllowed = "move";
      e.dataTransfer.setData("text/plain", i);
      div.classList.add("dragging");
    });
    div.addEventListener("dragend", () => {
      div.classList.remove("dragging");
      slidesContainer.querySelectorAll(".slide-item").forEach(el => el.classList.remove("drag-over"));
    });
    div.addEventListener("dragover", (e) => {
      e.preventDefault();
      e.dataTransfer.dropEffect = "move";
      slidesContainer.querySelectorAll(".slide-item").forEach(el => el.classList.remove("drag-over"));
      div.classList.add("drag-over");
    });
    div.addEventListener("dragleave", () => div.classList.remove("drag-over"));
    div.addEventListener("drop", (e) => {
      e.preventDefault();
      div.classList.remove("drag-over");
      const from = parseInt(e.dataTransfer.getData("text/plain"));
      if (from !== i) {
        const [moved] = slides.splice(from, 1);
        slides.splice(i, 0, moved);
        renderSlides();
      }
    });

    slidesContainer.appendChild(div);
  });
  document.getElementById("slides-empty").hidden = slidesContainer.childElementCount > 0;
}

function slideImgSrc(slide) {
  return slide._blob ? URL.createObjectURL(slide._blob) : slide.url || "/imagenes/no-image.png";
}

/* ============================================================
   BOTTOM SHEETS: SECCIONES + DETALLE DE SLIDE
   ============================================================ */
let sectionSheetEl = null;
let slideSheetEl = null;

function bindSheetSwipeClose(handle, onClose) {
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
}

function lockPageBehindSheet(sheet) {
  sheet._returnFocus = document.activeElement;
  sheet._background = document.querySelector(".admin-config-container");
  sheet._wasInert = sheet._background?.inert;
  sheet._overflow = [document.documentElement.style.overflow, document.body.style.overflow];
  if (sheet._background) sheet._background.inert = true;
  document.documentElement.style.overflow = "hidden";
  document.body.style.overflow = "hidden";
}

function unlockPageBehindSheet(sheet) {
  if (sectionSheetEl?.classList.contains("open") && sheet !== sectionSheetEl) return;
  if (sheet._background) sheet._background.inert = sheet._wasInert;
  if (Array.isArray(sheet._overflow)) {
    document.documentElement.style.overflow = sheet._overflow[0];
    document.body.style.overflow = sheet._overflow[1];
  } else {
    document.documentElement.style.overflow = "";
    document.body.style.overflow = "";
  }
}

function crearSectionSheet() {
  const wrap = document.createElement("div");
  wrap.className = "side-sheet-root section-sheet-root";
  wrap.innerHTML = `
    <div class="side-sheet-scrim"></div>
    <aside class="side-sheet" role="dialog" aria-modal="true" aria-labelledby="sectionSheetTitle">
      <div class="bottom-sheet-drag-handle sheet-drag-handle-always" aria-hidden="true"></div>
      <header class="side-sheet-header">
        <h2 id="sectionSheetTitle">Configuración</h2>
        <button type="button" class="side-sheet-close" aria-label="Cerrar">
          <span class="material-symbols-outlined">close</span>
        </button>
      </header>
      <div class="side-sheet-body section-sheet-body">
        <p class="section-sheet-desc" id="sectionSheetDesc"></p>
      </div>
      <footer class="side-sheet-footer">
        <button type="button" class="side-sheet-done">Guardar cambios</button>
      </footer>
    </aside>`;
  document.body.appendChild(wrap);
  wrap.inert = true;
  sectionSheetEl = wrap;

  wrap.querySelector(".side-sheet-scrim").addEventListener("click", cerrarSectionSheet);
  wrap.querySelector(".side-sheet-close").addEventListener("click", cerrarSectionSheet);
  bindSheetSwipeClose(wrap.querySelector(".bottom-sheet-drag-handle"), cerrarSectionSheet);

  wrap.querySelector(".side-sheet-done").addEventListener("click", async (e) => {
    const scope = wrap._section?.scope || "slides";
    if (scope === "reviews") { cerrarSectionSheet(); return; }
    if (scope === "slides" && !slidesDirty) {
      slideUploadInput.click();
      return;
    }
    if (await guardarConfiguracion(e, scope, e.currentTarget)) cerrarSectionSheet();
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && sectionSheetEl.classList.contains("open") && !slideSheetEl?.classList.contains("open")) {
      cerrarSectionSheet();
    }
  });
  return wrap;
}

function cerrarSectionSheet() {
  const sheet = sectionSheetEl;
  if (!sheet?.classList.contains("open")) return;
  if (slideSheetEl?.classList.contains("open")) cerrarSlideSheet();
  sheet.classList.remove("open");
  sheet.inert = true;
  if (sheet._section) {
    const state = sheet._section;
    state.marker.replaceWith(state.content);
    sheet._section = null;
  }
  unlockPageBehindSheet(sheet);
  if (sheet._returnFocus?.isConnected) sheet._returnFocus.focus({ preventScroll: true });
}

function crearSlideSheet() {
  const wrap = document.createElement("div");
  wrap.className = "side-sheet-root slide-detail-root";
  wrap.innerHTML = `
    <div class="side-sheet-scrim"></div>
    <aside class="side-sheet" role="dialog" aria-modal="true" aria-labelledby="slideSheetTitle">
      <div class="bottom-sheet-drag-handle sheet-drag-handle-always" aria-hidden="true"></div>
      <header class="side-sheet-header slide-detail-header">
        <button type="button" class="side-sheet-nav side-sheet-prev" aria-label="Imagen anterior">
          <span class="material-symbols-outlined">arrow_back</span>
        </button>
        <h2 id="slideSheetTitle">Imagen <span class="side-sheet-pos">1 / 1</span></h2>
        <button type="button" class="side-sheet-nav side-sheet-next" aria-label="Imagen siguiente">
          <span class="material-symbols-outlined">arrow_forward</span>
        </button>
        <button type="button" class="side-sheet-close" aria-label="Cerrar">
          <span class="material-symbols-outlined">close</span>
        </button>
      </header>
      <div class="side-sheet-body">
        <img class="side-sheet-img" alt="Imagen del carrusel">
        <button type="button" class="side-sheet-replace">
          <span class="material-symbols-outlined">image</span> Reemplazar imagen
        </button>
        <input type="file" accept="image/jpeg,image/png,image/webp" hidden>
        <div class="slide-text-field">
          <input id="slideSheetTitleInput" type="text" placeholder=" " aria-describedby="slideTitleHint">
          <label for="slideSheetTitleInput">Título</label>
        </div>
        <span class="slide-field-hint" id="slideTitleHint">Opcional</span>
        <div class="slide-text-field">
          <input id="slideSheetSubtitleInput" type="text" placeholder=" " aria-describedby="slideSubtitleHint">
          <label for="slideSheetSubtitleInput">Subtítulo</label>
        </div>
        <span class="slide-field-hint" id="slideSubtitleHint">Opcional</span>
      </div>
      <footer class="side-sheet-footer">
        <button type="button" class="side-sheet-delete" aria-label="Eliminar imagen" title="Eliminar imagen">
          <span class="material-symbols-outlined" aria-hidden="true">delete</span>
        </button>
        <button type="button" class="side-sheet-done">Listo</button>
      </footer>
    </aside>`;
  document.body.appendChild(wrap);
  wrap.inert = true;
  slideSheetEl = wrap;

  wrap.querySelector(".side-sheet-scrim").addEventListener("click", cerrarSlideSheet);
  wrap.querySelector(".side-sheet-close").addEventListener("click", cerrarSlideSheet);
  bindSheetSwipeClose(wrap.querySelector(".bottom-sheet-drag-handle"), cerrarSlideSheet);
  wrap.querySelector(".side-sheet-done").addEventListener("click", () => {
    const s = wrap._slide;
    if (s && (s.url || s._blob)) {
      delete s._draft;
    }
    renderSlides();
    cerrarSlideSheet();
  });
  wrap.querySelector(".side-sheet-prev").addEventListener("click", () => navegarSlideSheet(-1));
  wrap.querySelector(".side-sheet-next").addEventListener("click", () => navegarSlideSheet(1));
  document.addEventListener("keydown", (e) => {
    if (!slideSheetEl.classList.contains("open")) return;
    if (e.key === "Escape") cerrarSlideSheet();
    if (e.target.matches("input, textarea")) return;
    if (e.key === "ArrowLeft") navegarSlideSheet(-1);
    if (e.key === "ArrowRight") navegarSlideSheet(1);
  });
  return wrap;
}

function abrirSlideSheet(slide) {
  const sheet = slideSheetEl || crearSlideSheet();
  sheet._slide = slide;
  sheet.querySelector(".side-sheet-done").textContent = "Listo";
  const img = sheet.querySelector(".side-sheet-img");
  const titleIn = sheet.querySelector("#slideSheetTitleInput");
  const subIn = sheet.querySelector("#slideSheetSubtitleInput");
  const fileIn = sheet.querySelector("input[type=file]");
  const replaceBtn = sheet.querySelector(".side-sheet-replace");
  const delBtn = sheet.querySelector(".side-sheet-delete");

  const pos = slides.indexOf(slide);
  sheet.querySelector(".side-sheet-pos").textContent = `${pos + 1} / ${slides.length}`;
  sheet.querySelector(".side-sheet-prev").disabled = pos <= 0;
  const nextBtn = sheet.querySelector(".side-sheet-next");
  nextBtn.disabled = !!slide._draft && pos === slides.length - 1;
  nextBtn.setAttribute("aria-label", pos === slides.length - 1 && !slide._draft ? "Agregar nueva imagen" : "Imagen siguiente");
  nextBtn.title = pos === slides.length - 1 && !slide._draft ? "Agregar nueva imagen" : "Imagen siguiente";
  img.hidden = !slide.url && !slide._blob;
  img.src = slideImgSrc(slide);
  replaceBtn.lastChild.textContent = slide._draft ? " Seleccionar imagen" : " Reemplazar imagen";
  titleIn.value = slide.titulo || "";
  subIn.value = slide.subtitulo || "";

  // oninput/onclick/onchange reemplazan los handlers del slide anterior
  titleIn.oninput = () => { slide.titulo = titleIn.value; markSlidesDirty(); renderSlides(); };
  subIn.oninput = () => { slide.subtitulo = subIn.value; };
  replaceBtn.onclick = () => fileIn.click();
  fileIn.value = "";
  fileIn.onchange = async () => {
    const file = fileIn.files[0];
    if (!file) return;
    slide._blob = file;
    slide._dirty = true;
    delete slide._draft;
    img.hidden = false;
    img.src = URL.createObjectURL(file);
    markSlidesDirty();
    renderSlides();
    try {
      slide._blob = await comprimirImagen(file);
    } catch (_) {}
  };
  delBtn.onclick = () => {
    const idx = slides.indexOf(slide);
    if (idx > -1) slides.splice(idx, 1);
    markSlidesDirty();
    renderSlides();
    cerrarSlideSheet();
  };

  mostrarConfigSheet(sheet);
}

function mostrarConfigSheet(sheet) {
  if (!sheet.classList.contains("open")) {
    lockPageBehindSheet(sheet);
  }
  sheet.inert = false;
  if (sheet === slideSheetEl && sectionSheetEl?.classList.contains("open")) sectionSheetEl.inert = true;
  sheet.classList.add("open");
  sheet.querySelector(".side-sheet-body").scrollTop = 0;
  sheet.querySelector(".side-sheet-close")?.focus({ preventScroll: true });
}

function navegarSlideSheet(dir) {
  const cur = slideSheetEl && slideSheetEl._slide;
  const idx = slides.indexOf(cur) + dir;
  if (idx >= 0 && idx < slides.length) abrirSlideSheet(slides[idx]);
  else if (dir === 1 && idx === slides.length && cur && !cur._draft) {
    const draft = { url: "", titulo: "", subtitulo: "", _draft: true };
    slides.push(draft);
    abrirSlideSheet(draft);
  }
}

function cerrarSlideSheet() {
  const sheet = slideSheetEl;
  if (!sheet?.classList.contains("open")) return;
  sheet.classList.remove("open");
  sheet.inert = true;
  if (slides.some(slide => slide._draft && !slide.url && !slide._blob)) {
    slides = slides.filter(slide => !(slide._draft && !slide.url && !slide._blob));
    renderSlides();
  }
  unlockPageBehindSheet(sheet);
  if (sectionSheetEl?.classList.contains("open")) sectionSheetEl.inert = false;
  if (sheet._returnFocus?.isConnected) sheet._returnFocus.focus({ preventScroll: true });
  else sectionSheetEl?.querySelector(".side-sheet-close").focus({ preventScroll: true });
}
function escapeHtml(str) {
  const d = document.createElement("div");
  d.textContent = str;
  return d.innerHTML;
}

/* ============================================================
   CARGAR CONFIGURACIÓN DESDE SUPABASE
   ============================================================ */
async function cargarConfiguracion() {
  const { data, error } = await window.supabaseClient
    .from("site_settings")
    .select("*")
    .eq("id", 1)
    .single();

  if (error || !data) {
    console.warn("⚠️ No se pudo cargar site_settings, usando defaults");
    slides = [
      { url: "/imagenes/origen1.jpg", orden: 0, titulo: "La esencia de Honduras en cada sorbo", subtitulo: "Café de altura cultivado a 1100 msnm, fresco y directo de la finca." },
      { url: "/imagenes/origen2.jpg", orden: 1, titulo: "", subtitulo: "" },
      { url: "/imagenes/origen3.jpg", orden: 2, titulo: "", subtitulo: "" },
      { url: "/imagenes/cosecha1.jpg", orden: 3, titulo: "", subtitulo: "" },
      { url: "/imagenes/cosecha2.jpg", orden: 4, titulo: "", subtitulo: "" },
      { url: "/imagenes/cosecha3.jpg", orden: 5, titulo: "", subtitulo: "" },
      { url: "/imagenes/cosecha4.jpg", orden: 6, titulo: "", subtitulo: "" },
      { url: "/imagenes/cosecha5.jpg", orden: 7, titulo: "", subtitulo: "" },
      { url: "/imagenes/tostado1.jpg", orden: 8, titulo: "", subtitulo: "" },
      { url: "/imagenes/tostado2.jpg", orden: 9, titulo: "", subtitulo: "" },
      { url: "/imagenes/tostado3.jpg", orden: 10, titulo: "", subtitulo: "" },
      { url: "/imagenes/tostado4.jpg", orden: 11, titulo: "", subtitulo: "" }
    ];
    historiaTitulo.value = "Nuestra historia";
    historiaSubtitulo.value = "Sobre Café Cortero";
    historiaLead.value = "Café Cortero es un proyecto familiar nacido del amor por la tierra y el café bien hecho. Cada grano refleja nuestro compromiso con la calidad, el respeto al entorno y el orgullo de producir café hondureño.";
    historiaBody.value = "Desde la siembra hasta el tostado, cuidamos cada etapa de forma artesanal, combinando tradición, dedicación y experiencia para que disfrutes en cada taza un café honesto y lleno de sabor.";
    historiaPreview.src = "/imagenes/nosotros.jpg";
    whatsappNumero.value = "50496670613";
    whatsappNumero2.value = "50498675101";
    facebookUrl.value = "https://www.facebook.com/share/1FsrT4DYrU/";
    instagramUrl.value = "https://www.instagram.com/TU_USUARIO";
    logoPreview.src = "/imagenes/logo.png";
    logoSecPreview.src = "/imagenes/logo_secundario.png";
    footerTextInput.value = "2026 Café Cortero. Todos los derechos reservados.";

    renderSlides();
    syncDesktopPreviews();
    return;
  }

  historiaTitulo.value = data.historia_titulo || "";
  historiaSubtitulo.value = data.historia_subtitulo || "";
  historiaLead.value = data.historia_lead || "";
  historiaBody.value = data.historia_body || "";
  historiaPreview.src = urlValida(data.historia_imagen_url) || "/imagenes/nosotros.jpg";
  originalHistoriaImgUrl = urlValida(data.historia_imagen_url);
  whatsappNumero.value = data.whatsapp_numero || "";
  whatsappNumero2.value = data.whatsapp_numero2 || "";
  facebookUrl.value = data.facebook_url || "";
  instagramUrl.value = data.instagram_url || "";
  logoPreview.src = urlValida(data.logo_url) || "/imagenes/logo.png";
  originalLogoUrl = urlValida(data.logo_url);
  logoSecPreview.src = urlValida(data.logo_secundario_url) || "/imagenes/logo_secundario.png";
  originalLogoSecUrl = urlValida(data.logo_secundario_url);
  footerTextInput.value = data.footer_text || "2026 Café Cortero. Todos los derechos reservados.";
  if (privacyEditor) privacyEditor.innerHTML = data.privacy_content || "";
  if (termsEditor) termsEditor.innerHTML = data.terms_content || "";

  slides = (data.hero_slides || []).map(s => ({ ...s }));
  renderSlides();
  syncDesktopPreviews();
}

/* ============================================================
   GUARDAR CONFIGURACIÓN (UPSERT)
   ============================================================ */
async function guardarConfiguracion(e, scope = "slides", btnSave = e.currentTarget) {
  e.preventDefault();
  if (btnSave.disabled) return false;
  btnSave.disabled = true;
  btnSave.classList.add("loading");
  btnSave.textContent = "Guardando...";

  try {
    // 1. Subir imágenes pendientes de slides
    if (scope === "slides" && slides.some(s => !s.url && !s._blob)) {
      throw new Error("Selecciona una imagen antes de guardar");
    }
    for (let i = 0; scope === "slides" && i < slides.length; i++) {
      const slide = slides[i];
      if (slide._blob) {
        const fileName = generarNombre();
        const url = await subirArchivo(slide._blob, fileName);
        slide.url = url;
        delete slide._blob;
        delete slide._dirty;
      }
    }

    // 2. Subir imagen de historia si cambió
    let historiaImagenUrl = originalHistoriaImgUrl;
    if (scope === "history" && historiaImagenBlob) {
      const fileName = `historia_${Date.now()}.webp`;
      historiaImagenUrl = await subirArchivo(historiaImagenBlob, fileName);
      historiaPreview.src = historiaImagenUrl;
      originalHistoriaImgUrl = historiaImagenUrl;
      historiaImagenBlob = null;
    }

    // 2b. Subir logo principal si cambió
    let logoUrl = originalLogoUrl;
    if (scope === "branding" && logoBlob) {
      const fileName = `logo_${Date.now()}.webp`;
      logoUrl = await subirArchivo(logoBlob, fileName);
      logoPreview.src = logoUrl;
      originalLogoUrl = logoUrl;
      logoBlob = null;
    }

    // 2c. Subir logo secundario si cambió
    let logoSecUrl = originalLogoSecUrl;
    if (scope === "branding" && logoSecBlob) {
      const fileName = `logo_sec_${Date.now()}.webp`;
      logoSecUrl = await subirArchivo(logoSecBlob, fileName);
      logoSecPreview.src = logoSecUrl;
      originalLogoSecUrl = logoSecUrl;
      logoSecBlob = null;
    }

    // 3. Construir payload
    const payload = {
      id: 1,
      hero_slides: slides.map((s, i) => ({
        url: s.url,
        orden: i,
        titulo: s.titulo || "",
        subtitulo: s.subtitulo || ""
      })),
      historia_titulo: historiaTitulo.value.trim(),
      historia_subtitulo: historiaSubtitulo.value.trim(),
      historia_lead: historiaLead.value.trim(),
      historia_body: historiaBody.value.trim(),
      historia_imagen_url: historiaImagenUrl,
      whatsapp_numero: whatsappNumero.value.trim(),
      whatsapp_numero2: whatsappNumero2.value.trim(),
      facebook_url: facebookUrl.value.trim(),
      instagram_url: instagramUrl.value.trim(),
      logo_url: logoUrl,
      logo_secundario_url: logoSecUrl,
      footer_text: footerTextInput.value.trim(),
      privacy_content: privacyEditor ? privacyEditor.innerHTML.trim() : "",
      terms_content: termsEditor ? termsEditor.innerHTML.trim() : "",
      updated_at: new Date().toISOString()
    };

    const scopeFields = {
      slides: ["hero_slides"],
      history: ["historia_titulo", "historia_subtitulo", "historia_lead", "historia_body", "historia_imagen_url"],
      contact: ["whatsapp_numero", "whatsapp_numero2", "facebook_url", "instagram_url"],
      branding: ["logo_url", "logo_secundario_url", "footer_text"],
      legal: ["privacy_content", "terms_content"]
    };
    const allowed = new Set(["id", "updated_at", ...(scopeFields[scope] || [])]);
    Object.keys(payload).forEach(key => { if (!allowed.has(key)) delete payload[key]; });
    // Solo persiste los campos de la sección activa.
    const { error } = await window.supabaseClient
      .from("site_settings")
      .upsert(payload, { onConflict: "id" });

    if (error) throw error;

    if (scope === "slides") {
      slides.forEach(slide => { delete slide._draft; });
      slidesDirty = false;
      syncSlidesActionButtons();
    }
    showSnackbar("✅ Cambios de la sección guardados", "success");
    renderSlides();
    return true;
  } catch (err) {
    console.error("❌ Error al guardar:", err);
    showSnackbar(err.message || "Error al guardar la sección", "error");
    return false;
  } finally {
    btnSave.disabled = false;
    btnSave.classList.remove("loading");
    btnSave.textContent = "Guardar cambios";
  }
}

/* ============================================================
   AGREGAR SLIDE
   ============================================================ */
btnAddSlide?.addEventListener("click", () => {
  const slide = { url: "", titulo: "", subtitulo: "", _draft: true };
  slides.push(slide);
  abrirSlideSheet(slide);
});


slideUploadInput.addEventListener("change", async () => {
  const files = Array.from(slideUploadInput.files);
  if (!files.length) return;
  slideUploadInput.value = "";
  const pending = files.map((file) => {
    const item = {
      url: URL.createObjectURL(file),
      orden: slides.length,
      titulo: "",
      subtitulo: "",
      _blob: file,
      _dirty: true
    };
    slides.push(item);
    return { file, item };
  });
  markSlidesDirty();
  renderSlides();

  for (const { file, item } of pending) {
    try {
      item._blob = await comprimirImagen(file);
    } catch (_) {}
  }
});

/* ============================================================
   SUBIR IMAGEN DE HISTORIA
   ============================================================ */
historiaImgUpload.addEventListener("click", () => historiaImgInput.click());
document.getElementById("btnHistoriaCambiar")?.addEventListener("click", () => historiaImgInput.click());

historiaImgInput.addEventListener("change", async () => {
  const file = historiaImgInput.files[0];
  if (!file) return;
  historiaImagenBlob = await comprimirImagen(file);
  historiaPreview.src = URL.createObjectURL(historiaImagenBlob);
});

/* ============================================================
   WORKSPACE MAESTRO-DETALLE EN PC (>= 960px) Y PREVIEWS EN VIVO
   ============================================================ */
const desktopPanel = document.getElementById("desktopConfigPanel");
const desktopPanelTitle = document.getElementById("desktopPanelTitle");
const desktopPanelDesc = document.getElementById("desktopPanelDesc");
const desktopPanelBody = document.getElementById("desktopPanelBody");
const btnDesktopDiscard = document.getElementById("btnDesktopDiscard");
const btnDesktopSave = document.getElementById("btnDesktopSave");

let activeDesktopSection = null;
const isDesktopConfig = () => window.innerWidth >= 960;

function syncDesktopPreviews() {
  const footerPrev = document.getElementById("footerLivePreview");
  if (footerPrev) {
    footerPrev.textContent = (footerTextInput?.value || "").trim() || "2026 Café Cortero. Todos los derechos reservados.";
  }

  const prevWa = document.getElementById("previewContactWa");
  const prevIg = document.getElementById("previewContactIg");
  const prevFb = document.getElementById("previewContactFb");
  const hasWa = Boolean((whatsappNumero?.value || "").trim() || (whatsappNumero2?.value || "").trim());
  const hasIg = Boolean((instagramUrl?.value || "").trim());
  const hasFb = Boolean((facebookUrl?.value || "").trim());
  if (prevWa) prevWa.hidden = !hasWa;
  if (prevIg) prevIg.hidden = !hasIg;
  if (prevFb) prevFb.hidden = !hasFb;
}

[whatsappNumero, whatsappNumero2, instagramUrl, facebookUrl, footerTextInput].forEach(el => {
  el?.addEventListener("input", syncDesktopPreviews);
});

document.querySelectorAll(".legal-pc-tabs .legal-pc-tab").forEach(tab => {
  tab.addEventListener("click", () => {
    const target = tab.dataset.legalTab || "privacy";
    document.querySelectorAll(".legal-pc-tabs .legal-pc-tab").forEach(btn => {
      const isSelected = btn === tab;
      btn.classList.toggle("active", isSelected);
      btn.setAttribute("aria-selected", isSelected ? "true" : "false");
    });
    document.querySelectorAll("[data-legal-pane]").forEach(pane => {
      pane.classList.toggle("hidden-pane", pane.dataset.legalPane !== target);
    });
  });
});

function unmountDesktopSection() {
  if (!activeDesktopSection) return;
  const { card, content, marker } = activeDesktopSection;
  if (marker?.parentNode) marker.replaceWith(content);
  card?.classList.remove("desktop-active");
  activeDesktopSection = null;
  if (desktopPanelBody) delete desktopPanelBody.dataset.scope;
}

function selectDesktopSection(card) {
  if (!card || !desktopPanelBody) return;
  if (activeDesktopSection?.card === card) return;

  unmountDesktopSection();

  const content = card.querySelector(".config-card-body");
  if (!content) return;

  const scope = card.dataset.scope || "slides";
  const marker = document.createComment("desktop-section-slot");
  content.replaceWith(marker);
  desktopPanelBody.replaceChildren(content);
  desktopPanelBody.dataset.scope = scope;
  desktopPanelBody.scrollTop = 0;

  card.classList.add("desktop-active");
  activeDesktopSection = { card, scope, content, marker };

  if (desktopPanelTitle) {
    desktopPanelTitle.textContent = card.querySelector(".config-row-title")?.textContent || "Configuración";
  }
  if (desktopPanelDesc) {
    desktopPanelDesc.textContent = card.dataset.sheetDesc || "";
  }

  const isReviews = scope === "reviews";
  if (btnDesktopDiscard) btnDesktopDiscard.hidden = isReviews;
  if (btnDesktopSave) {
    btnDesktopSave.textContent = isReviews ? "Listo" : (scope === "slides" && !slidesDirty ? "Agregar imagen" : "Guardar cambios");
  }

  requestAnimationFrame(ajustarTextoHistoria);
}

btnDesktopSave?.addEventListener("click", async (e) => {
  const scope = activeDesktopSection?.scope || "slides";
  if (scope === "reviews") {
    showSnackbar("✓ Cambios aplicados", "success");
    return;
  }
  if (scope === "slides" && !slidesDirty) {
    slideUploadInput.click();
    return;
  }
  await guardarConfiguracion(e, scope, btnDesktopSave);
});

btnDesktopDiscard?.addEventListener("click", async () => {
  const scope = activeDesktopSection?.scope || "slides";
  historiaImagenBlob = null;
  logoBlob = null;
  logoSecBlob = null;
  slidesDirty = false;
  await cargarConfiguracion();
  syncSlidesActionButtons();
  if (scope === "reviews") await cargarReviewsAdmin();
  requestAnimationFrame(ajustarTextoHistoria);
  showSnackbar("Cambios descartados", "warn");
});

window.addEventListener("resize", () => {
  if (isDesktopConfig()) {
    if (sectionSheetEl?.classList.contains("open")) {
      const targetScope = sectionSheetEl._section?.scope || "slides";
      cerrarSectionSheet();
      const card = document.querySelector(`.config-card[data-scope="${targetScope}"]`) || document.querySelector(".config-card");
      if (card) selectDesktopSection(card);
    } else if (!activeDesktopSection) {
      const firstCard = document.querySelector('.config-card[data-scope="slides"]') || document.querySelector(".config-card");
      if (firstCard) selectDesktopSection(firstCard);
    }
  } else if (activeDesktopSection) {
    unmountDesktopSection();
  }
});

/* ============================================================
   APERTURA DE CADA SECCIÓN (PC PANEL / MÓVIL BOTTOM SHEET M3)
   ============================================================ */
document.addEventListener("click", (e) => {
  const header = e.target.closest(".card-header-stitch");
  if (!header) return;
  const card = header.closest(".config-card");
  if (!card) return;
  if (isDesktopConfig()) {
    selectDesktopSection(card);
    return;
  }
  abrirSeccionSheet(card);
});

function abrirSeccionSheet(card) {
  if (activeDesktopSection) unmountDesktopSection();
  const sheet = sectionSheetEl || crearSectionSheet();
  if (sheet.classList.contains("open")) cerrarSectionSheet();
  const content = card.querySelector(".config-card-body");
  if (!content) return;
  const marker = document.createComment("section-sheet-placeholder");
  const titleEl = sheet.querySelector("#sectionSheetTitle");
  const descEl = sheet.querySelector("#sectionSheetDesc");
  const body = sheet.querySelector(".section-sheet-body");
  const scope = card.dataset.scope || "slides";
  sheet._section = { content, marker, body, scope };
  sheet.querySelector(".side-sheet-done").textContent = scope === "reviews" ? "Listo" : (scope === "slides" && !slidesDirty ? "Agregar imagen" : "Guardar cambios");
  content.replaceWith(marker);
  // Mantiene la asociación con configForm aun fuera del formulario.
  content.querySelectorAll("input, textarea, select, button").forEach(el => {
    if (!el.hasAttribute("form")) el.setAttribute("form", "configForm");
  });
  body.appendChild(content);
  if (titleEl) titleEl.textContent = card.querySelector(".config-row-title").textContent;
  if (descEl) {
    const desc = card.dataset.sheetDesc || "";
    descEl.textContent = desc;
    descEl.hidden = !desc;
  }
  mostrarConfigSheet(sheet);
  requestAnimationFrame(ajustarTextoHistoria);
}

/* ============================================================
   CARGAR RESEÑAS (ADMIN)
   ============================================================ */
async function cargarReviewsAdmin() {
  reviewsAdminList.innerHTML = '<div class="reviews-admin-loading">Cargando reseñas...</div>';

  const { data: reviews, error } = await window.supabaseClient
    .from("reviews")
    .select("id, rating, comment, user_id, hidden, created_at")
    .order("created_at", { ascending: false });

  if (error || !reviews?.length) {
    reviewsAdminList.innerHTML = '<div class="reviews-admin-empty">No hay reseñas registradas aún.</div>';
    return;
  }

  const userIds = [...new Set(reviews.map(r => r.user_id))];
  const { data: users } = await window.supabaseClient
    .from("users")
    .select("id, name, photo_url")
    .in("id", userIds);

  const userMap = Object.fromEntries((users || []).map(u => [u.id, u]));
  const userPhoto = u => {
    const url = userMap[u]?.photo_url;
    return url ? `<img src="${url}" alt="" class="reviews-admin-avatar" onerror="this.style.display='none'">` : '<span class="reviews-admin-avatar-placeholder">👤</span>';
  };

  reviewsAdminList.innerHTML = reviews.map(r => {
    const hidden = r.hidden === true;
    return `
    <div class="reviews-admin-item" data-id="${r.id}">
      <div class="reviews-admin-item-left">
        ${userPhoto(r.user_id)}
        <div class="reviews-admin-item-info">
          <div class="reviews-admin-item-name">${userMap[r.user_id]?.name || "Cliente"}</div>
          <div class="reviews-admin-item-stars">${Array(5).fill(0).map((_, i) => `<span class="star${i < r.rating ? ' active' : ''}">★</span>`).join('')}</div>
          <div class="reviews-admin-item-comment">"${(r.comment || 'Sin comentario')}"</div>
        </div>
      </div>
      <label class="toggle-switch">
        <input type="checkbox" class="review-toggle" ${!hidden ? 'checked' : ''} />
        <span class="toggle-slider"></span>
      </label>
    </div>`;
  }).join("");

  // Toggle directo
  reviewsAdminList.querySelectorAll(".review-toggle").forEach(toggle => {
    toggle.addEventListener("change", async () => {
      const item = toggle.closest(".reviews-admin-item");
      const id = item.dataset.id;
      const newHidden = !toggle.checked;
      const prevState = toggle.checked;

      const { error } = await window.supabaseClient
        .from("reviews")
        .update({ hidden: newHidden })
        .eq("id", id);

      if (error) {
        toggle.checked = prevState;
        showSnackbar("❌ Error al actualizar la reseña", "error");
      } else {
        showSnackbar(newHidden ? "🔇 Reseña ocultada" : "🔊 Reseña visible", "success");
      }
    });
  });
}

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

/* ============================================================
   DEFAULT LEGAL CONTENT
   ============================================================ */
function getDefaultPrivacyContent() {
  return `<h2>Datos que recopilamos</h2>
<ul>
  <li>Correo electrónico y nombre básico (si inicias sesión con Google).</li>
  <li>Datos necesarios para operar tu cuenta dentro de la aplicación.</li>
</ul>
<h2>Cómo usamos tus datos</h2>
<p>Usamos esta información únicamente para autenticarte y gestionar tu cuenta dentro de Café Cortero. No vendemos tus datos.</p>
<h2>Google Sign-In</h2>
<p>No almacenamos tu contraseña de Google. El acceso se gestiona mediante OAuth y tokens de sesión.</p>
<h2>Compartición con terceros</h2>
<p>No compartimos información personal con terceros, salvo cuando sea necesario para el funcionamiento del inicio de sesión (por ejemplo, el proveedor de autenticación).</p>
<h2>Contacto</h2>
<p class="contacto">Si tienes preguntas, escríbenos a: <a href="mailto:cafecortero@gmail.com"><strong>cafecortero@gmail.com</strong></a></p>`;
}

function getDefaultTermsContent() {
  return `<p>Al utilizar Café Cortero aceptas los presentes Términos del Servicio.</p>
<h2>Uso del servicio</h2>
<p>El servicio se proporciona "tal cual", sin garantías de disponibilidad continua ni ausencia de errores.</p>
<h2>Responsabilidad del usuario</h2>
<p>El uso de la aplicación es responsabilidad exclusiva del usuario, quien se compromete a utilizarla de forma lícita y adecuada.</p>
<h2>Modificaciones</h2>
<p>Café Cortero se reserva el derecho de modificar estos términos en cualquier momento. Las modificaciones entrarán en vigor una vez publicadas.</p>`;
}

/* ============================================================
   LOGO UPLOAD / RESTORE
   ============================================================ */
function setupLogoUpload(btn, input, preview, blobVarSetter) {
  btn.addEventListener("click", () => input.click());
  input.addEventListener("change", async () => {
    const file = input.files[0];
    if (!file) return;
    const blob = await comprimirImagen(file);
    blobVarSetter(blob);
    preview.src = URL.createObjectURL(blob);
  });
}

setupLogoUpload(btnUploadLogo, logoInput, logoPreview, b => { logoBlob = b; });
setupLogoUpload(btnUploadLogoSec, logoInputSec, logoSecPreview, b => { logoSecBlob = b; });

btnRestoreLogo.addEventListener("click", () => {
  logoBlob = null;
  logoPreview.src = "/imagenes/logo.png";
});

btnRestoreLogoSec.addEventListener("click", () => {
  logoSecBlob = null;
  logoSecPreview.src = "/imagenes/logo_secundario.png";
});

/* ============================================================
   INIT
   ============================================================ */
(async function init() {
  await esperarSupabase();

  if (localStorage.getItem("cortero_logged") !== "1") {
    location.href = "/pages/auth/login.html";
    return;
  }

  try {
    const user = JSON.parse(localStorage.getItem("cortero_user"));
    if (user?.rol !== "admin") {
      location.href = "/pages/home/index.html";
      return;
    }
  } catch { location.href = "/pages/auth/login.html"; return; }

  form.addEventListener("submit", e => e.preventDefault());

  await cargarConfiguracion();
  cargarReviewsAdmin();

  if (isDesktopConfig()) {
    const firstCard = document.querySelector('.config-card[data-scope="slides"]') || document.querySelector(".config-card");
    if (firstCard) selectDesktopSection(firstCard);
  }
})();
