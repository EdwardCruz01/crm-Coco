import { db, demo } from "./backend.js";

const bucket = "coco-media";
const images = new Set(["image/jpeg", "image/png", "image/webp"]);
const documents = new Set([...images, "application/pdf"]);

export async function uploadMedia(file, folder, ownerId) {
  const allowed = folder === "documents" ? documents : images;
  if (!file || !allowed.has(file.type))
    throw Error(folder === "documents" ? "Usa PDF, JPG, PNG o WEBP." : "Usa JPG, PNG o WEBP.");
  if (file.size > 8 * 1024 * 1024) throw Error("El archivo debe pesar como máximo 8 MB.");
  if (demo) {
    return await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(Error("No se pudo leer el archivo."));
      reader.readAsDataURL(file);
    });
  }
  if (!db) throw Error("Conecta Supabase para guardar archivos.");
  const ext = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "application/pdf": "pdf" }[file.type];
  const path = `${folder}/${ownerId}/${crypto.randomUUID()}.${ext}`;
  const { error } = await db.storage.from(bucket).upload(path, file, { contentType: file.type, upsert: false });
  if (error) throw error;
  return path;
}

export async function mediaUrl(path) {
  if (!path) return "";
  if (path.startsWith("data:")) return path;
  if (!db) throw Error("Archivo no disponible sin Supabase.");
  const { data, error } = await db.storage.from(bucket).createSignedUrl(path, 300);
  if (error) throw error;
  return data.signedUrl;
}

export async function mediaFile(path, filename = "imagen.jpg") {
  if (path.startsWith("data:")) {
    const response = await fetch(path);
    return new File([await response.blob()], filename, { type: response.headers.get("content-type") || "image/jpeg" });
  }
  const { data, error } = await db.storage.from(bucket).download(path);
  if (error) throw error;
  return new File([data], filename, { type: data.type });
}
