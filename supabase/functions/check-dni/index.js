import { authorize, headers, reply } from '../_shared/auth.js';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers });
  if (req.method !== 'POST') return reply({ error: 'Método inválido' }, 405);
  try { await authorize(req); } catch { return reply({ error: 'Sin autorización' }, 403); }
  return reply({ error: '🔒 Verificación: próximamente.' }, 503);
});
