console.log("📦 admin-agregar-producto.js — FINAL ESTABLE");

/* ============================================================
   ESPERAR SUPABASE
============================================================ */
function esperarSupabase() {
  return new Promise(resolve => {
    if (window.supabaseClient) return resolve();
    const i = setInterval(() => {
      if (window.supabaseClient) {
        clearInterval(i);
        resolve();
      }
    }, 80);
  });
}

/* ============================================================
   CONTEXTO
============================================================ */
const params = new URLSearchParams(location.search);
let PRODUCT_ID = params.get("id");
const IS_EDIT = Boolean(PRODUCT_ID);
const IS_SHEET = document.body.classList.contains("product-editor-embedded");
let saving = false;
window.__isProductFormSaving = () => saving;

/* ============================================================
   ELEMENTOS
============================================================ */
const form = document.getElementById("producto-form");

const imagenInput = document.getElementById("imagen");
const nombreInput = document.getElementById("nombre");
const descInput = document.getElementById("descripcion");
function ajustarDescripcion() {
  descInput.style.height = "auto";
  descInput.style.height = `${descInput.scrollHeight + descInput.offsetHeight - descInput.clientHeight}px`;
}
descInput.addEventListener("input", ajustarDescripcion);
new ResizeObserver(() => {
  if (descInput.dataset.width !== String(descInput.clientWidth)) {
    descInput.dataset.width = String(descInput.clientWidth);
    ajustarDescripcion();
  }
}).observe(descInput);
requestAnimationFrame(ajustarDescripcion);
const categoriaSel = document.getElementById("categoria");
const tipoCafeSel = document.getElementById("tipoCafe");
const nivelTuesteSel = document.getElementById("nivelTueste");
const presentacion = document.getElementById("presentacion");
const precioInput = document.getElementById("precio");
const stockInput = document.getElementById("stock");
const descuentoInput = document.getElementById("descuento");

const fincaInput = document.getElementById("finca");
const altitudInput = document.getElementById("altitud");
const productorInput = document.getElementById("productor");
const origenInput = document.getElementById("origen");
const procesoInput = document.getElementById("proceso");
const perfilInput = document.getElementById("perfil");
const variedadInput = document.getElementById("variedad");
const fechaTuesteInput = document.getElementById("fecha_tueste");

const uploadBox = document.getElementById("uploadBox");
const imagePreview = document.getElementById("imagePreview");

const btnSubmit = document.getElementById("btn-submit");
const btnText = btnSubmit?.querySelector(".btn-text");

if (btnText) {
  btnText.textContent = IS_EDIT ? "Actualizar producto" : "Guardar producto";
}

const estadoToggle = document.getElementById("estadoToggle");
const estadoTexto = document.getElementById("estadoTexto");

function syncServiceMode() {
  const service = categoriaSel.value === "Servicios";
  form.classList.toggle("product-service-mode", service);
  document.getElementById("precioLabel").textContent = service ? "Precio por libra *" : "Precio *";
}

[presentacion, stockInput, descuentoInput].forEach(input => {
  input.closest(".m3-field").dataset.coffeeField = "";
});
if (params.get("service") === "1") categoriaSel.value = "Servicios";
categoriaSel.addEventListener("change", syncServiceMode);
syncServiceMode();

const dropdowns = [categoriaSel, presentacion, tipoCafeSel, nivelTuesteSel].map(input => {
  const field = input.closest(".m3-input");
  const trigger = field.querySelector(".editor-dropdown-trigger");
  const menu = field.querySelector(".editor-dropdown-menu");

  const setOpen = open => {
    trigger.setAttribute("aria-expanded", String(open));
    menu.hidden = !open;
  };
  const sync = () => {
    const options = [...menu.querySelectorAll("button")];
    const selected = options.find(option => option.dataset.value === input.value);
    trigger.firstElementChild.textContent = selected?.textContent || input.value;
    options.forEach(option => option.setAttribute("aria-current", String(option === selected)));
  };
  const open = () => {
    setOpen(true);
    (menu.querySelector('[aria-current="true"]') || menu.firstElementChild).focus();
  };

  trigger.addEventListener("click", () => menu.hidden ? open() : setOpen(false));
  trigger.addEventListener("keydown", event => {
    if (event.key !== "ArrowDown") return;
    event.preventDefault();
    open();
  });
  menu.addEventListener("click", event => {
    const option = event.target.closest("button[data-value]");
    if (!option) return;
    input.value = option.dataset.value;
    input.dispatchEvent(new Event("change", { bubbles: true }));
    setOpen(false);
    trigger.focus();
  });
  field.addEventListener("keydown", event => {
    if (menu.hidden) return;
    if (event.key === "Escape") {
      event.preventDefault();
      setOpen(false);
      trigger.focus();
      return;
    }
    const direction = { ArrowDown: "nextElementSibling", ArrowUp: "previousElementSibling" }[event.key];
    if (!direction || !menu.contains(event.target)) return;
    event.preventDefault();
    event.target[direction]?.focus();
  });
  field.addEventListener("focusout", event => {
    if (!field.contains(event.relatedTarget)) setOpen(false);
  });
  document.addEventListener("click", event => {
    if (!field.contains(event.target)) setOpen(false);
  });
  input.addEventListener("change", sync);
  return sync;
});

/* ============================================================
   SNACKBAR
============================================================ */
function showSnackbar(message, type = "success") {
  const bar = document.getElementById("snackbar");
  if (!bar) return;

  bar.textContent = message;
  bar.className = "snackbar show";
  if (type) bar.classList.add(type);

  setTimeout(() => {
    bar.classList.remove("show", "success", "error", "warn");
  }, 3500);
}

/* ============================================================
   FLOATING LABELS
============================================================ */
function syncFloatingLabels() {
  document.querySelectorAll(".m3-field").forEach(field => {
    const input = field.querySelector("input, textarea, select");
    if (!input || field.dataset.labelsBound) return;
    field.dataset.labelsBound = "true";

    const update = () => {
      const hasValue = input.value.trim() !== "";

      field.classList.toggle("filled", hasValue);
    };

    update();
    input.addEventListener("input", update);
    input.addEventListener("change", update);
  });
}

/* ============================================================
   VALIDACIÓN
============================================================ */
function validarFormulario() {
  const service = categoriaSel.value === "Servicios";
  const campos = [
    { el: nombreInput, msg: "El nombre es obligatorio" },
    { el: descInput, msg: "La descripción es obligatoria" },
    { el: categoriaSel, msg: "Selecciona una categoría" },
    { el: tipoCafeSel, msg: "Selecciona el tipo de café" },
    { el: presentacion, msg: "Selecciona la presentación" },
    { el: precioInput, msg: "El precio debe ser mayor a 0", numeric: true },
    { el: stockInput, msg: "Stock inválido", numeric: true },
    { el: fincaInput, msg: "La finca es obligatoria" },
    { el: altitudInput, msg: "La altitud es obligatoria" },
    { el: productorInput, msg: "El productor es obligatorio" },
    { el: origenInput, msg: "El origen es obligatorio" },
    { el: procesoInput, msg: "El proceso es obligatorio" },
    { el: variedadInput, msg: "La variedad es obligatoria" },
    { el: fechaTuesteInput, msg: "La fecha de tueste es obligatoria" }
  ];

  document.querySelectorAll(".m3-field").forEach(f => {
    f.classList.remove("error", "ok");
    const e = f.querySelector(".field-error");
    if (e) e.textContent = "";
  });

  if (!IS_EDIT && !service && !imagenInput.files.length) {
    const field = imagenInput.closest(".m3-field");
    field.classList.add("error");
    field.querySelector(".field-error").textContent =
      "La imagen es obligatoria";
    return false;
  }

  for (const c of campos) {
    if (service && ![nombreInput, descInput, categoriaSel, precioInput].includes(c.el)) continue;
    const value = c.el.value?.trim();
    const field = c.el.closest(".m3-field");
    const error = field.querySelector(".field-error");

    if (!value || (c.numeric && (c.el === stockInput ? Number(value) < 0 : Number(value) <= 0))) {
      field.classList.add("error");
      error.textContent = c.msg;
      (field.querySelector(".editor-dropdown-trigger") || c.el).focus();
      return false;
    }

    field.classList.add("ok");
  }

  return true;
}

/* ============================================================
   PREVIEW IMAGEN
============================================================ */
imagenInput.addEventListener("change", () => {
  const file = imagenInput.files[0];
  if (!file) return;

  if (!file.type.startsWith("image/")) {
    showSnackbar("Solo imágenes", "error");
    imagenInput.value = "";
    return;
  }

  if (file.size > 2 * 1024 * 1024) {
    showSnackbar("Máx. 2MB", "error");
    imagenInput.value = "";
    return;
  }

  imagePreview.src = URL.createObjectURL(file);
  imagePreview.classList.remove("hidden");
  uploadBox.classList.add("has-image");
});

/* ============================================================
   STORAGE — CREAR IMAGEN
============================================================ */
async function subirImagenProductoNueva() {
  const file = imagenInput.files[0];
  const ext = file.name.split(".").pop().toLowerCase();
  const path = `products/${PRODUCT_ID}.${ext}`;

  await window.supabaseClient.storage
    .from("product-images")
    .upload(path, file, { upsert: true });

  const { data } = window.supabaseClient.storage
    .from("product-images")
    .getPublicUrl(path);

  return data.publicUrl;
}

/* ============================================================
   STORAGE — REEMPLAZAR IMAGEN
============================================================ */
async function subirImagenProductoReemplazo() {
  const file = imagenInput.files[0];
  const ext = file.name.split(".").pop().toLowerCase();

  const { data: prod } = await window.supabaseClient
    .from("products")
    .select("image_url")
    .eq("id", PRODUCT_ID)
    .single();

  if (prod?.image_url) {
    let path = prod.image_url;
    if (path.startsWith("http")) {
      path = new URL(path).pathname.split("/product-images/")[1];
    }

    if (path) {
      await window.supabaseClient.storage
        .from("product-images")
        .remove([path]);
    }
  }

  const newPath = `products/${PRODUCT_ID}_${Date.now()}.${ext}`;

  await window.supabaseClient.storage
    .from("product-images")
    .upload(newPath, file, { upsert: true });

  const { data } = window.supabaseClient.storage
    .from("product-images")
    .getPublicUrl(newPath);

  return data.publicUrl;
}

/* ============================================================
   GUARDAR PRODUCTO
============================================================ */
async function guardarProducto() {
  const service = categoriaSel.value === "Servicios";
  const payload = {
    name: nombreInput.value.trim(),
    description: descInput.value.trim(),
    category: categoriaSel.value,
    price: Number(precioInput.value),
    currency: "HNL",
    status: estadoToggle.checked ? "activo" : "inactivo"
  };

  if (service && !IS_EDIT) Object.assign(payload, { stock: 999999, presentation: "1 lb" });
  if (!service) Object.assign(payload, {
    grind_type: tipoCafeSel.value,
    presentation: presentacion.value.trim(),
    stock: Number(stockInput.value),
    discount: Number(descuentoInput.value || 0),
    finca: fincaInput.value.trim(),
    altitud: altitudInput.value.trim(),
    productor: productorInput.value.trim(),
    origen: origenInput.value.trim(),
    proceso: procesoInput.value.trim(),
    perfil: perfilInput.value.trim(),
    preparation: [...document.querySelectorAll("#preparationChips input:checked")].map(cb => cb.value).join(", "),
    variedad: variedadInput.value.trim(),
    tueste: nivelTuesteSel?.value || null,
    fecha_tueste: fechaTuesteInput.value
  });

  /* =====================
     EDITAR
  ===================== */
  if (IS_EDIT) {
    if (imagenInput.files.length) {
      payload.image_url = await subirImagenProductoReemplazo();
    }

    const { error } = await window.supabaseClient
      .from("products")
      .update(payload)
      .eq("id", PRODUCT_ID)
      .select("id")
      .single();
    if (error) throw error;
    return;
  }

  /* =====================
     CREAR
  ===================== */
  const { data, error } = await window.supabaseClient
    .from("products")
    .insert(payload)
    .select("id")
    .single();

  if (error) throw error;
  PRODUCT_ID = data.id;

  if (imagenInput.files.length) {
    const imgUrl = await subirImagenProductoNueva();
    await window.supabaseClient
      .from("products")
      .update({ image_url: imgUrl })
      .eq("id", PRODUCT_ID);
  }
}

/* ============================================================
   CARGAR PRODUCTO
============================================================ */
async function cargarProducto() {
  const { data, error } = await window.supabaseClient
    .from("products")
    .select("*")
    .eq("id", PRODUCT_ID)
    .single();

  if (error) throw error;

  nombreInput.value = data.name || "";
  descInput.value = data.description || "";
  ajustarDescripcion();
  categoriaSel.value = data.category?.toLowerCase() === "servicios" || Number(data.stock) >= 900000
    ? "Servicios"
    : data.category || "";
  tipoCafeSel.value = data.grind_type || "";
  presentacion.value = data.presentation || "";
  precioInput.value = data.price != null ? Number(data.price).toFixed(2) : "";
  stockInput.value = data.stock ?? "";
  descuentoInput.value = data.discount ?? 0;

  fincaInput.value = data.finca || "La Rosa";
  altitudInput.value = data.altitud || "1100-1150 msnm";
  productorInput.value = data.productor || "Leonardo Antonio Sosa";
  origenInput.value = data.origen || "San Ramon, Santa María, Departamento del Paraíso, Honduras.";
  procesoInput.value = data.proceso || "Lavado, seco";
  perfilInput.value = data.perfil || "Miel, cítrico, chocolate";
  const prepValues = (data.preparation || "").split(",").map(s => s.trim()).filter(Boolean);
  document.querySelectorAll("#preparationChips input").forEach(cb => {
    cb.checked = prepValues.includes(cb.value);
  });
  variedadInput.value = data.variedad || "Parainema";
  if (nivelTuesteSel) nivelTuesteSel.value = data.tueste || "";
  fechaTuesteInput.value = data.fecha_tueste || "";

  estadoToggle.checked = data.status === "activo";
  estadoTexto.textContent = estadoToggle.checked ? "Activo" : "Inactivo";

  if (data.image_url) {
    imagePreview.src = data.image_url;
    imagePreview.classList.remove("hidden");
    uploadBox.classList.add("has-image");
  }

  syncFloatingLabels();
}

/* ============================================================
   CONTROL DE CAMBIOS SIN GUARDAR (DIRTY STATE)
============================================================ */
let initialFormData = null;
let formSavedSuccessfully = false;

function capturarEstadoFormulario() {
  const inputs = Array.from(form.querySelectorAll("input, textarea, select"));
  const obj = {};
  inputs.forEach((el, index) => {
    const key = el.id || el.name || `field_${index}`;
    if (el.type === "checkbox" || el.type === "radio") {
      obj[key] = el.checked;
    } else if (el.type === "file") {
      obj[key] = el.files && el.files.length > 0 ? el.files[0].name : "";
    } else {
      obj[key] = el.value;
    }
  });
  return JSON.stringify(obj);
}

window.__isProductFormDirty = function() {
  if (formSavedSuccessfully) return false;
  if (!initialFormData) return false;
  return capturarEstadoFormulario() !== initialFormData;
};

const snackbarUnsaved = document.getElementById("snackbar-unsaved");
const btnCancelLeave = document.getElementById("btnCancelLeave");
const btnConfirmLeave = document.getElementById("btnConfirmLeave");
let pendingRedirectUrl = null;

window.__showUnsavedDialog = function(redirectUrl) {
  pendingRedirectUrl = redirectUrl;
  if (snackbarUnsaved) {
    snackbarUnsaved.classList.add("show");
  }
};

btnCancelLeave?.addEventListener("click", () => {
  if (snackbarUnsaved) snackbarUnsaved.classList.remove("show");
  pendingRedirectUrl = null;
});

btnConfirmLeave?.addEventListener("click", () => {
  formSavedSuccessfully = true;
  if (snackbarUnsaved) snackbarUnsaved.classList.remove("show");
  if (typeof pendingRedirectUrl === "function") pendingRedirectUrl();
  else if (pendingRedirectUrl) location.href = pendingRedirectUrl;
});

/* ============================================================
   SUBMIT
============================================================ */
form.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (saving || !initialFormData || !validarFormulario()) return;

  saving = true;
  btnSubmit.classList.add("loading");
  btnSubmit.disabled = true;

  try {
    await guardarProducto();

    formSavedSuccessfully = true;
    initialFormData = capturarEstadoFormulario();

    if (IS_SHEET) {
      window.parent.onProductEditorSaved(PRODUCT_ID);
      return;
    }

    showSnackbar(
      IS_EDIT ? "Cambios guardados" : "Producto agregado",
      "success"
    );

    if (!IS_EDIT) {
      setTimeout(() => location.href = "/pages/admin/admin-productos.html", 1200);
    }

  } catch (err) {
    console.error(err);
    showSnackbar("Error al guardar", "error");
  } finally {
    saving = false;
    btnSubmit.disabled = false;
    btnSubmit.classList.remove("loading");
  }
});
/* ============================================================
   BOTÓN VOLVER ATRÁS
============================================================ */
document.querySelector(".back-btn")?.addEventListener("click", (e) => {
  const fallback = e.currentTarget.dataset.back;

  if (history.length > 1) {
    history.back();
  } else if (fallback) {
    location.href = fallback;
  }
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

  if (IS_EDIT) {
    document.title = "Editar café | Café Cortero";
    try {
      await cargarProducto();
    } catch (error) {
      console.error(error);
      showSnackbar("No se pudo cargar el producto", "error");
      return;
    }
  }
  syncServiceMode();
  dropdowns.forEach(sync => sync());
  initialFormData = capturarEstadoFormulario();
  syncFloatingLabels();
  [categoriaSel, presentacion, tipoCafeSel, nivelTuesteSel].forEach(input => {
    input.dispatchEvent(new Event("change"));
  });
})();
