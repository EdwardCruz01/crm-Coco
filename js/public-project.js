import { config } from "./config.js";
import { loadPanoramaLibrary, PANORAMA_STRINGS } from "./project-media.js";

const root = document.querySelector("#presentation");
const token = new URLSearchParams(location.search).get("t") || "";
const validToken = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(token);
const make = (tag, className, text) => {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text != null) element.textContent = text;
  return element;
};

async function loadPresentation() {
  if (!validToken) throw Error("Este enlace no es válido.");
  if (!config.url || !config.key) {
    const demo = JSON.parse(localStorage.getItem("coco-crm-demo-v1") || "{}");
    const project = demo.projects?.find((p) => p.shareToken === token && p.shareEnabled !== false);
    if (!project) throw Error("La presentación no está disponible.");
    return { ...project, cover: project.imagePath, photos: project.photos || [], panoramas: project.panoramas || [] };
  }
  const response = await fetch(`${config.url}/functions/v1/project-presentation`, {
    method: "POST",
    headers: { "Content-Type": "application/json", apikey: config.key },
    body: JSON.stringify({ token }),
    cache: "no-store",
  });
  const payload = await response.json();
  if (!response.ok) throw Error(payload.error || "No se pudo cargar la presentación.");
  return payload;
}

function renderPresentation(project) {
  document.title = `${project.name} · COCO Inmobiliaria`;
  root.replaceChildren();
  const hero = make("section", "hero");
  if (project.cover) {
    const image = make("img"); image.src = project.cover; image.alt = `Imagen de ${project.name}`; hero.append(image);
  }
  const heroText = make("div", "hero-content");
  heroText.append(make("span", "eyebrow", "COCO INMOBILIARIA"), make("h1", "", project.name), make("p", "", project.location || "Descubre este proyecto"));
  hero.append(heroText); root.append(hero);

  const intro = make("section", "intro"), description = make("div", "intro-card"), facts = make("div", "facts");
  description.append(make("span", "section-label", "EL PROYECTO"), make("h2", "", "Un espacio para tu próximo capítulo"), make("p", "description", project.description || "Conoce los espacios y vistas de este proyecto COCO Inmobiliaria."));
  for (const [label, value] of [["Tipo", project.type], ["Ubicación", project.location], ["Área referencial", project.area ? `${project.area} m²` : ""]]) {
    if (!value) continue;
    const fact = make("div", "fact"); fact.append(make("small", "", label), make("strong", "", value)); facts.append(fact);
  }
  intro.append(description, facts); root.append(intro);

  const photos = [project.cover, ...(project.photos || [])].filter(Boolean);
  if (photos.length) {
    const section = make("section", "media-section"), grid = make("div", "photo-grid");
    section.append(make("span", "section-label", "GALERÍA"), make("h2", "", "Imágenes del proyecto"));
    photos.forEach((url, index) => {
      const button = make("button", "photo-button"); button.type = "button"; button.setAttribute("aria-label", `Ampliar imagen ${index + 1}`);
      const image = make("img"); image.src = url; image.alt = `Vista ${index + 1} de ${project.name}`; image.loading = "lazy";
      button.append(image, make("span", "", index === 0 ? "Portada" : `Vista ${index + 1}`));
      button.onclick = () => {
        const dialog = document.querySelector("#photo-dialog");
        const large = dialog.querySelector("img"); large.src = url; large.alt = image.alt; dialog.showModal();
      };
      grid.append(button);
    });
    section.append(grid); root.append(section);
  }

  const panoramas = project.panoramas || [];
  if (panoramas.length) {
    const section = make("section", "media-section"), tabs = make("div", "panorama-tabs"), viewer = make("div", "panorama-viewer");
    section.append(make("span", "section-label", "RECORRIDO VIRTUAL"), make("h2", "", "Explora en 360°"), make("p", "", "Arrastra la imagen o mueve tu teléfono para recorrer el espacio."));
    let activeViewer;
    panoramas.forEach((url, index) => {
      const button = make("button", "panorama-choice", `🌐 Vista 360 · ${index + 1}`);
      button.type = "button"; button.setAttribute("aria-pressed", "false");
      button.onclick = async () => {
        tabs.querySelectorAll("button").forEach((item) => item.setAttribute("aria-pressed", String(item === button)));
        try {
          const library = await loadPanoramaLibrary();
          activeViewer?.destroy(); viewer.replaceChildren();
          activeViewer = library.viewer(viewer, { type: "equirectangular", panorama: url, autoLoad: true, hfov: 100, crossOrigin: "anonymous", showFullscreenCtrl: true, strings: PANORAMA_STRINGS });
        } catch { viewer.textContent = "No se pudo abrir esta vista 360 en el dispositivo."; }
      };
      tabs.append(button);
    });
    viewer.append(make("p", "panorama-placeholder", "Selecciona una vista para iniciar el recorrido 360°."));
    section.append(tabs, viewer, make("p", "panorama-hint", "Imágenes panorámicas equirectangulares · proporción 2:1"));
    root.append(section);
  }
}

document.querySelector("#close-photo").onclick = () => document.querySelector("#photo-dialog").close();
document.querySelector("#photo-dialog").onclick = (event) => { if (event.target.id === "photo-dialog") event.target.close(); };
try { renderPresentation(await loadPresentation()); }
catch (error) {
  const panel = make("section", "unavailable");
  panel.append(make("h1", "", "Presentación no disponible"), make("p", "", error.message));
  root.replaceChildren(panel);
}
