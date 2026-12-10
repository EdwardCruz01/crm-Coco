import { authorize, adminClient, headers, reply } from '../_shared/auth.js';

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers });
  if (req.method !== 'POST') return reply({ error: 'Método inválido' }, 405);
  try { await authorize(req, true); } catch { return reply({ error: 'Solo administración puede gestionar asesores.' }, 403); }

  let body;
  try { body = await req.json(); } catch { return reply({ error: 'JSON inválido' }, 400); }
  const { action, advisorId } = body || {};
  if (!['password', 'pause', 'resume', 'delete'].includes(action) || !uuid.test(advisorId || ''))
    return reply({ error: 'Solicitud inválida' }, 400);
  if (action === 'password' && (typeof body.password !== 'string' || body.password.length < 10 || body.password.length > 256))
    return reply({ error: 'La contraseña debe tener entre 10 y 256 caracteres.' }, 400);

  const admin = adminClient();
  const [role, record] = await Promise.all([
    admin.from('user_roles').select('role,active').eq('user_id', advisorId).maybeSingle(),
    admin.from('crm_records').select('payload').eq('kind', 'advisors').eq('id', advisorId).maybeSingle(),
  ]);
  if (role.error || record.error || role.data?.role !== 'asesor' || !record.data || record.data.payload?.status === 'deleted')
    return reply({ error: 'Asesor no encontrado o cuenta eliminada.' }, 404);

  try {
    if (action === 'password') {
      const { error } = await admin.auth.admin.updateUserById(advisorId, { password: body.password });
      if (error) throw error;
      return reply({ ok: true });
    }
    if (action === 'pause') {
      if (record.data.payload.status === 'paused') return reply({ ok: true });
      const ban = await admin.auth.admin.updateUserById(advisorId, { ban_duration: '876000h' });
      if (ban.error) throw ban.error;
      const disable = await admin.from('user_roles').update({ active: false }).eq('user_id', advisorId);
      if (disable.error) { await admin.auth.admin.updateUserById(advisorId, { ban_duration: 'none' }); throw disable.error; }
      const marked = await admin.from('crm_records').update({ payload: { ...record.data.payload, status: 'paused' } }).eq('kind', 'advisors').eq('id', advisorId);
      if (marked.error) throw marked.error;
      return reply({ ok: true });
    }
    if (action === 'resume') {
      if (record.data.payload.status !== 'paused') return reply({ error: 'La cuenta no está pausada.' }, 400);
      const unban = await admin.auth.admin.updateUserById(advisorId, { ban_duration: 'none' });
      if (unban.error) throw unban.error;
      const enable = await admin.from('user_roles').update({ active: true }).eq('user_id', advisorId);
      if (enable.error) { await admin.auth.admin.updateUserById(advisorId, { ban_duration: '876000h' }); throw enable.error; }
      const marked = await admin.from('crm_records').update({ payload: { ...record.data.payload, status: 'active' } }).eq('kind', 'advisors').eq('id', advisorId);
      if (marked.error) throw marked.error;
      return reply({ ok: true });
    }
    // Se preserva el registro del asesor para atribución histórica.
    const ban = await admin.auth.admin.updateUserById(advisorId, { ban_duration: '876000h' });
    if (ban.error) throw ban.error;
    const disable = await admin.from('user_roles').update({ active: false }).eq('user_id', advisorId);
    if (disable.error) throw disable.error;
    const marked = await admin.from('crm_records').update({ payload: { ...record.data.payload, status: 'deleted' } }).eq('kind', 'advisors').eq('id', advisorId);
    if (marked.error) throw marked.error;
    // Se elimina su acceso al CRM. La identidad queda bloqueada en Auth para
    // conservar las notas privadas y archivos asociados a su identificador.
    return reply({ ok: true });
  } catch (error) {
    return reply({ error: error?.message || 'No se pudo gestionar la cuenta.' }, 500);
  }
});
