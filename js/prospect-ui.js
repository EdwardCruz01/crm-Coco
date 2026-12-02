import { crm, useCrm, flushCrm, waLink, DEFAULT_TEMPLATES, templateForStage } from "./store.js";
import { FIELDS, CHANNELS, makeProspect } from "./prospect-model.js";
import { buildProspectFile } from "./prospect-pdf.js";
import { uploadMedia, mediaUrl, mediaFile } from "./media.js";
const esc = (v) =>
  String(v ?? "").replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c],
  );
let dialog, previewUrl;
function getDialog() {
  if (!dialog) {
    dialog = document.createElement("dialog");
    dialog.className = "prospect-dialog";
    dialog.setAttribute("aria-label", "Prospecto de inscripción");
    document.body.append(dialog);
    dialog.addEventListener("close", () => {
      if (dialog.open) return;
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
        previewUrl = null;
      }
      dialog.innerHTML = "";
    });
  }
  if (dialog.open) dialog.close();
  if (previewUrl) {
    URL.revokeObjectURL(previewUrl);
    previewUrl = null;
  }
  return dialog;
}
function client(id) {
  const c = useCrm().clients.find((c) => c.id === id);
  if (!c) throw Error("Cliente no encontrado.");
  return c;
}
window.addEventListener("hashchange", () => {
  if (dialog?.open) dialog.close();
});
function inputField([key, label, type = "text", options], p) {
  if (type === "project") {
    options = useCrm().projects.map((p) => [p.id, p.name]);
    if (p.projectId && !options.some((x) => x[0] === p.projectId))
      options.push([p.projectId, p.projectName + " (proyecto anterior)"]);
  }
  const select = options
    ? `<select name="${key}"><option value=""></option>${options
        .map((o) => {
          const [value, label] = Array.isArray(o) ? o : [o, o];
          return `<option value="${esc(value)}" ${p[key] === value ? "selected" : ""}>${esc(label)}</option>`;
        })
        .join("")}</select>`
    : null;
  const control =
    select ??
    (type === "textarea"
      ? `<textarea name="${key}" maxlength="1000">${esc(p[key])}</textarea>`
      : `<input name="${key}" type="${type}" value="${esc(p[key])}" ${type === "number" ? 'min="0" step="any"' : ""} ${key === "dni" ? 'inputmode="numeric" maxlength="8"' : ""} ${type === "text" ? 'maxlength="1000"' : ""}>`);
  return `<label data-prospect-field="${key}" class="${type === "textarea" ? "wide" : ""}">${esc(label)}${control}</label>`;
}
export function openProspect(id) {
  const c = client(id),
    state = useCrm(),
    p = makeProspect(c, state.projects, state.advisors),
    d = getDialog();
  d.innerHTML = `<div class="heading"><div><small>COCO · ${esc(c.code)}</small><h2>Prospecto de inscripción</h2><p class="muted">Completa lo que tengas disponible. Los espacios vacíos se conservan en el documento.</p></div><button type="button" data-close aria-label="Cerrar prospecto">×</button></div><form id="prospect-form">${[
    ["01 · Datos del cliente", 0, 15],
    ["02 · Datos del proyecto", 15, 20],
    ["03 · Método de pago", 20, 37],
  ]
    .map(
      ([title, start, end]) =>
        `<fieldset class="prospect-section"><legend>${title}</legend><div class="fields">${FIELDS.slice(
          start,
          end,
        )
          .map((f) => inputField(f, p))
          .join("")}</div></fieldset>`,
    )
    .join(
      "",
    )}<fieldset class="prospect-section"><legend>04 · ¿Cómo se enteró del proyecto?</legend><div class="channel-grid">${CHANNELS.map((ch) => `<label><input type="checkbox" name="channels" value="${esc(ch)}" ${p.channels?.includes(ch) ? "checked" : ""}>${esc(ch)}</label>`).join("")}</div></fieldset><fieldset class="prospect-section"><legend>05 · Promotor y visita</legend><div class="fields">${FIELDS.slice(
    37,
    43,
  )
    .map((f) => inputField(f, p))
    .join(
      "",
    )}</div></fieldset><fieldset class="prospect-section"><legend>06 · Observación</legend><p class="muted">Indica algún caso especial. Es opcional y aparecerá encima de la nota legal del documento.</p><div class="fields">${inputField(FIELDS.find(([key]) => key === "observation"), p)}</div></fieldset><p class="muted">La nota de separaciones de la base COCO se incluye en todos los documentos, sin modificaciones.</p><p class="error" role="alert"></p><footer class="sticky-actions"><button type="button" data-close>Cancelar</button><button name="intent" value="save">Guardar cambios</button><button class="primary" name="intent" value="pdf">Guardar y ver prospecto</button></footer></form>`;
  d.showModal();
  d.querySelectorAll("[data-close]").forEach((b) => (b.onclick = () => d.close()));
  const form = d.querySelector("form");
  const sync = () => {
    form.querySelector('[data-prospect-field="jointName"]').hidden =
      form.elements.jointPurchase.value !== "Sí";
    form.querySelector('[data-prospect-field="level"]').hidden =
      form.elements.projectType.value !== "Departamento";
    for (const key of ["financeCount", "financeAmount", "financeStart", "rateType", "rate"])
      form.querySelector(`[data-prospect-field="${key}"]`).hidden = form.elements.financed.value !== "Sí";
  };
  form.elements.jointPurchase.onchange = sync;
  form.elements.projectType.onchange = sync;
  form.elements.financed.onchange = sync;
  sync();
  form.elements.projectId.onchange = () => {
    const project = state.projects.find((x) => x.id === form.elements.projectId.value);
    if (project) {
      for (const [key, value] of Object.entries({
        projectType: project.type,
        area: project.area,
        location: project.location,
        price: project.price,
      }))
        form.elements[key].value = value ?? "";
    }
    sync();
  };
  form.onsubmit = async (e) => {
    e.preventDefault();
    const buttons = [...form.querySelectorAll("button")];
    buttons.forEach((b) => (b.disabled = true));
    form.querySelector(".error").textContent = "";
    try {
      const fd = new FormData(form),
        values = Object.fromEntries(fd);
      values.channels = fd.getAll("channels");
      values.projectName =
        state.projects.find((x) => x.id === values.projectId)?.name ||
        (values.projectId === p.projectId ? p.projectName : "");
      crm.saveProspect(id, values);
      await flushCrm();
      if (e.submitter.value === "pdf") {
        await openProspectPreview(id);
      } else d.close();
    } catch (err) {
      form.querySelector(".error").textContent = err.message;
    } finally {
      buttons.forEach((b) => (b.disabled = false));
    }
  };
}
function download(file) {
  const url = URL.createObjectURL(file),
    a = document.createElement("a");
  a.href = url;
  a.download = file.name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
export async function openProspectPreview(id) {
  const c = client(id),
    p = makeProspect(c, useCrm().projects, useCrm().advisors);
  const file = await buildProspectFile(p, c.code),
    d = getDialog();
  previewUrl = URL.createObjectURL(file);
  d.innerHTML = `<div class="heading"><div><h2>Prospecto de ${esc(c.name)}</h2><small>Revisa el documento antes de compartirlo.</small></div><button data-close aria-label="Cerrar vista previa">×</button></div><div class="actions"><button data-edit>Editar prospecto</button><a class="button" href="${previewUrl}" target="_blank" rel="noopener">Abrir PDF</a><button class="primary" data-download>Descargar PDF</button><button data-share>Compartir archivo</button></div><p class="muted">Para enviarlo por WhatsApp: descarga el PDF, abre la conversación y adjúntalo como documento. Si tu dispositivo permite compartir archivos, puedes elegir WhatsApp en «Compartir archivo».</p><a class="button wa" data-chat href="${esc(waLink(c.phone, `Hola ${c.name}, te comparto tu prospecto de inscripción de COCO Inmobiliaria para que revises los datos.`))}" target="_blank" rel="noopener noreferrer">Abrir WhatsApp</a><iframe class="prospect-preview" src="${previewUrl}" title="Vista previa del prospecto PDF"></iframe><p class="error" role="alert"></p>`;
  d.showModal();
  d.querySelector("[data-close]").onclick = () => d.close();
  d.querySelector("[data-edit]").onclick = () => openProspect(id);
  d.querySelector("[data-download]").onclick = () => download(file);
  d.querySelector("[data-share]").onclick = async () => {
    try {
      if (!navigator.canShare?.({ files: [file] })) {
        download(file);
        d.querySelector(".error").textContent =
          "PDF descargado. Adjúntalo desde la conversación de WhatsApp.";
        return;
      }
      await navigator.share({ files: [file], title: "Prospecto COCO" });
    } catch (e) {
      if (e.name !== "AbortError")
        d.querySelector(".error").textContent =
          "No se pudo compartir. Descarga el PDF y adjúntalo desde WhatsApp.";
    }
  };
}
const templateText = (value) => typeof value === "string" ? value : value?.text || "";
export function openTemplateEditor(name = "") {
  const d = getDialog(), existing = useCrm().templates[name] || DEFAULT_TEMPLATES[name] || "";
  const images = useCrm().templates.__images || [];
  d.innerHTML = `<div class="heading"><div><h2>${name ? "Editar" : "Nuevo"} mensaje guardado</h2><small>Usa [nombre] para personalizar el saludo.</small></div><button data-close>×</button></div><form id="template-form"><div class="fields"><label>Nombre del mensaje<input name="name" maxlength="80" value="${esc(name)}" required ${name ? "readonly" : ""}></label><label>Imagen guardada<select name="imagePath"><option value="">Sin imagen</option>${images.map((i) => `<option value="${esc(i.path)}" ${i.path === existing?.imagePath ? "selected" : ""}>${esc(i.name)}</option>`).join("")}</select></label><label class="wide">Texto<textarea name="text" rows="6" maxlength="2000" required>${esc(templateText(existing))}</textarea></label><label class="wide">O subir imagen nueva<input name="image" type="file" accept="image/jpeg,image/png,image/webp"></label></div><p class="error" role="alert"></p><footer><button type="button" data-close>Cancelar</button><button class="primary">Guardar mensaje</button></footer></form>`;
  d.showModal();
  d.querySelectorAll("[data-close]").forEach((b) => b.onclick = () => d.close());
  d.querySelector("form").onsubmit = async (event) => {
    event.preventDefault();
    const button = event.submitter, fd = new FormData(event.target);
    button.disabled = true;
    try {
      let imagePath = fd.get("imagePath");
      const file = fd.get("image");
      if (file?.size) {
        imagePath = await uploadMedia(file, "messages", "library");
        crm.saveMessageImage({ name: file.name, path: imagePath });
      }
      crm.setTemplate(String(fd.get("name")).trim(), { text: String(fd.get("text")).trim(), imagePath });
      await flushCrm();
      d.close();
    } catch (error) { d.querySelector(".error").textContent = error.message; }
    finally { button.disabled = false; }
  };
}
export function openContact(id) {
  const c = client(id), d = getDialog();
  const templates = Object.fromEntries(Object.entries({ ...DEFAULT_TEMPLATES, ...useCrm().templates }).filter(([k]) => !k.startsWith("__")));
  const images = useCrm().templates.__images || [];
  d.classList.add("contact-dialog");
  d.innerHTML = `<div class="heading"><div><h2>Contactar a ${esc(c.name)}</h2><small>Elige un mensaje y, si quieres, una imagen.</small></div><button data-close aria-label="Cerrar contacto">×</button></div><div class="actions"><button id="new-message" type="button">✍️ Nuevo mensaje guardado</button></div><label>Mensaje<select id="contact-choice">${Object.keys(templates).map((k) => `<option value="${esc(k)}" ${k === templateForStage(c.stage) ? "selected" : ""}>${esc(k)}</option>`).join("")}<option value="__prospect__">Enviar prospecto</option></select></label><div id="contact-message"><label>Texto del mensaje<textarea id="contact-text" rows="5"></textarea></label><div class="contact-media"><label>Imagen guardada<select id="contact-image"><option value="">Sin imagen</option>${images.map((i) => `<option value="${esc(i.path)}">${esc(i.name)}</option>`).join("")}</select></label><label>O subir una imagen<input id="contact-upload" type="file" accept="image/jpeg,image/png,image/webp"></label><img id="contact-image-preview" hidden alt="Vista previa de la imagen seleccionada"><div class="actions"><button id="save-contact-image" type="button">💾 Guardar imagen para después</button><button id="share-contact-image" type="button">🖼️ Enviar imagen</button></div></div><a class="button wa" id="contact-send" target="_blank" rel="noopener noreferrer">Abrir mensaje en WhatsApp</a><p class="muted">Si el dispositivo no permite compartir archivos, se descargará la imagen para adjuntarla en WhatsApp.</p></div><div id="contact-prospect" hidden><p>El prospecto se genera con la información guardada del cliente. Puedes completarlo o enviarlo con espacios vacíos.</p><div class="actions"><button data-edit>Completar / editar prospecto</button><button class="primary" data-preview>Ver y enviar prospecto</button></div></div><p class="error" role="alert"></p>`;
  d.showModal();
  d.addEventListener("close", () => d.classList.remove("contact-dialog"), { once: true });
  d.querySelector("[data-close]").onclick = () => d.close();
  const choice = d.querySelector("#contact-choice"), text = d.querySelector("#contact-text"),
    link = d.querySelector("#contact-send"), saved = d.querySelector("#contact-image"),
    upload = d.querySelector("#contact-upload"), preview = d.querySelector("#contact-image-preview"),
    error = d.querySelector(".error");
  let previewObjectUrl = "";
  d.addEventListener("close", () => { if (previewObjectUrl) URL.revokeObjectURL(previewObjectUrl); }, { once: true });
  async function syncImage() {
    if (previewObjectUrl) URL.revokeObjectURL(previewObjectUrl);
    previewObjectUrl = "";
    preview.hidden = !upload.files[0] && !saved.value;
    if (upload.files[0]) { previewObjectUrl = URL.createObjectURL(upload.files[0]); preview.src = previewObjectUrl; }
    else if (saved.value) preview.src = await mediaUrl(saved.value);
  }
  const sync = () => {
    const isProspect = choice.value === "__prospect__";
    d.querySelector("#contact-prospect").hidden = !isProspect;
    d.querySelector("#contact-message").hidden = isProspect;
    if (!isProspect) {
      const selected = templates[choice.value];
      text.value = templateText(selected).replaceAll("[nombre]", c.name);
      saved.value = typeof selected === "object" ? selected.imagePath || "" : "";
      upload.value = "";
      link.href = waLink(c.phone, text.value);
      syncImage().catch((e) => error.textContent = e.message);
    }
  };
  choice.onchange = sync;
  text.oninput = () => link.href = waLink(c.phone, text.value);
  saved.onchange = () => { upload.value = ""; syncImage().catch((e) => error.textContent = e.message); };
  upload.onchange = () => { saved.value = ""; syncImage().catch((e) => error.textContent = e.message); };
  sync();
  d.querySelector("#new-message").onclick = () => openTemplateEditor();
  d.querySelector("#save-contact-image").onclick = async (event) => {
    try {
      if (!upload.files[0]) throw Error("Selecciona primero una imagen nueva.");
      event.target.disabled = true;
      const path = await uploadMedia(upload.files[0], "messages", "library");
      crm.saveMessageImage({ name: upload.files[0].name, path });
      await flushCrm();
      saved.add(new Option(upload.files[0].name, path));
      saved.value = path;
      upload.value = "";
      await syncImage();
      error.textContent = "Imagen guardada para futuros mensajes.";
    } catch (e) { error.textContent = e.message; }
    finally { event.target.disabled = false; }
  };
  d.querySelector("#share-contact-image").onclick = async (event) => {
    try {
      if (!upload.files[0] && !saved.value) throw Error("Elige una imagen para enviar.");
      event.target.disabled = true;
      const file = upload.files[0] || await mediaFile(saved.value, images.find((i) => i.path === saved.value)?.name || "imagen.jpg");
      if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file], text: text.value, title: "COCO Inmobiliaria" });
      else { download(file); error.textContent = "Imagen descargada. Pulsa «Abrir mensaje en WhatsApp» y adjúntala en la conversación."; }
      crm.addInteraction(id, "WhatsApp", "Imagen preparada para compartir: " + file.name);
      await flushCrm();
    } catch (e) { if (e.name !== "AbortError") error.textContent = e.message; }
    finally { event.target.disabled = false; }
  };
  link.onclick = () => crm.addInteraction(id, "WhatsApp", "Mensaje abierto en WhatsApp: " + choice.value);
  d.querySelector("[data-edit]").onclick = () => openProspect(id);
  d.querySelector("[data-preview]").onclick = async (e) => {
    e.target.disabled = true;
    try { await openProspectPreview(id); }
    catch (err) { error.textContent = err.message; e.target.disabled = false; }
  };
}
