import { adminClient, headers } from "../_shared/auth.js";

const responseHeaders = { ...headers, "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" };
const reply = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: responseHeaders });
const tokenPattern = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const mediaPattern = /^projects\/[a-zA-Z0-9_-]+\/[a-f0-9-]+\.(?:jpg|jpeg|png|webp)$/i;

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response(null, { headers: responseHeaders });
  if (request.method !== "POST") return reply({ error: "Método inválido." }, 405);
  let token;
  try { token = (await request.json()).token; } catch { return reply({ error: "Solicitud inválida." }, 400); }
  if (typeof token !== "string" || !tokenPattern.test(token)) return reply({ error: "Enlace inválido." }, 400);
  try {
    const admin = adminClient();
    const { data, error } = await admin.from("crm_records")
      .select("payload").eq("kind", "projects").eq("payload->>shareToken", token).maybeSingle();
    if (error) throw error;
    const project = data?.payload;
    if (!project || project.shareEnabled === false) return reply({ error: "La presentación no está disponible." }, 404);
    const sign = async (path) => {
      if (typeof path !== "string" || !mediaPattern.test(path)) return null;
      const { data, error } = await admin.storage.from("coco-media").createSignedUrl(path, 3600);
      return error ? null : data.signedUrl;
    };
    const photos = Array.isArray(project.photos) ? project.photos.slice(0, 4) : [];
    const panoramas = Array.isArray(project.panoramas) ? project.panoramas.slice(0, 2) : [];
    const [cover, ...media] = await Promise.all([project.imagePath, ...photos, ...panoramas].map(sign));
    return reply({
      name: String(project.name || "Proyecto COCO").slice(0, 160),
      description: String(project.description || "").slice(0, 3000),
      type: String(project.type || "").slice(0, 80),
      location: String(project.location || "").slice(0, 160),
      area: Number(project.area) || 0,
      cover,
      photos: media.slice(0, photos.length).filter(Boolean),
      panoramas: media.slice(photos.length).filter(Boolean),
    });
  } catch {
    return reply({ error: "No se pudo cargar esta presentación." }, 500);
  }
});
