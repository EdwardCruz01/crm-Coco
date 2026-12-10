const accepted = new Set(["image/jpeg", "image/png", "image/webp"]);
export const MAX_PROJECT_PHOTOS = 4;
export const MAX_PROJECT_PANORAMAS = 2;
export function assertProjectMediaLimits(photoCount, panoramaCount) {
  if (photoCount > MAX_PROJECT_PHOTOS) throw Error("El proyecto admite como máximo 4 fotos adicionales.");
  if (panoramaCount > MAX_PROJECT_PANORAMAS) throw Error("El proyecto admite como máximo 2 imágenes 360.");
}
export const PANORAMA_STRINGS = {
  loadButtonLabel: "Abrir panorama",
  loadingLabel: "Cargando vista 360…",
  bylineLabel: "por %s",
  noPanoramaError: "No hay una imagen 360 disponible.",
  fileAccessError: "No se pudo abrir la imagen 360.",
  malformedURLError: "La dirección de la imagen 360 no es válida.",
  genericWebGLError: "Este navegador no admite la vista 360.",
  textureSizeError: "Esta imagen es demasiado grande para el dispositivo.",
  unknownError: "No se pudo mostrar la vista 360.",
};

export function isPanoramaRatio(width, height) {
  return width > 0 && height > 0 && Math.abs(width / height - 2) <= 0.08;
}

export function validateProjectFile(file) {
  if (!file || !accepted.has(file.type)) throw Error("Usa imágenes JPG, PNG o WEBP.");
  if (file.size > 32 * 1024 * 1024) throw Error("La imagen original debe pesar 32 MB como máximo.");
}

function decodeImage(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file), image = new Image();
    image.onload = () => { URL.revokeObjectURL(url); resolve(image); };
    image.onerror = () => { URL.revokeObjectURL(url); reject(Error("No se pudo abrir la imagen.")); };
    image.src = url;
  });
}

function canvasBlob(canvas, type, quality) {
  return new Promise((resolve) => canvas.toBlob(resolve, type, quality));
}

export async function validatePanoramaImage(file) {
  validateProjectFile(file);
  const image = await decodeImage(file);
  if (!isPanoramaRatio(image.naturalWidth, image.naturalHeight))
    throw Error("La imagen 360 debe ser panorámica equirectangular con proporción 2:1.");
}

export async function optimizeProjectImage(file, panorama = false) {
  validateProjectFile(file);
  const image = await decodeImage(file);
  if (panorama && !isPanoramaRatio(image.naturalWidth, image.naturalHeight))
    throw Error("La imagen 360 debe ser panorámica equirectangular con proporción 2:1.");
  const maxWidth = panorama ? 4096 : 1800;
  if (image.naturalWidth <= maxWidth && file.size <= 1.5 * 1024 * 1024) return file;
  let width = Math.min(maxWidth, image.naturalWidth);
  let blob;
  for (let attempt = 0; attempt < 3; attempt++) {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = Math.max(1, Math.round(width * image.naturalHeight / image.naturalWidth));
    const context = canvas.getContext("2d");
    if (!context) throw Error("Este dispositivo no puede optimizar imágenes.");
    context.fillStyle = "#fff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    blob = await canvasBlob(canvas, "image/webp", attempt ? 0.72 : 0.84);
    if (!blob || blob.type !== "image/webp") blob = await canvasBlob(canvas, "image/jpeg", 0.82);
    if (!blob) throw Error("No se pudo optimizar la imagen.");
    if (blob.size <= 8 * 1024 * 1024) break;
    width = Math.max(1024, Math.round(width * 0.75));
  }
  if (blob.size > 8 * 1024 * 1024) throw Error("La imagen optimizada supera 8 MB.");
  const extension = blob.type === "image/webp" ? "webp" : "jpg";
  return new File([blob], `proyecto-${crypto.randomUUID()}.${extension}`, { type: blob.type });
}

let pannellumPromise;
export function loadPanoramaLibrary() {
  if (window.pannellum) return Promise.resolve(window.pannellum);
  if (!pannellumPromise) {
    pannellumPromise = new Promise((resolve, reject) => {
      if (!document.querySelector('link[data-pannellum]')) {
        const css = document.createElement("link");
        css.rel = "stylesheet";
        css.href = "/vendor/pannellum.css";
        css.dataset.pannellum = "";
        document.head.append(css);
      }
      const script = document.createElement("script");
      script.src = "/vendor/pannellum.js";
      script.onload = () => window.pannellum ? resolve(window.pannellum) : reject(Error("No se pudo iniciar el visor 360."));
      script.onerror = () => reject(Error("No se pudo cargar el visor 360."));
      document.head.append(script);
    }).catch((error) => { pannellumPromise = null; throw error; });
  }
  return pannellumPromise;
}
