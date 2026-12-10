BEGIN;
-- La función se usa en RLS y no debe permitir consultar asignaciones de otro usuario.
CREATE OR REPLACE FUNCTION public.crm_can_access_client(_client_id text, _user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT _user_id = auth.uid() AND EXISTS (
    SELECT 1 FROM public.crm_records
    WHERE kind = 'clients' AND id = _client_id
      AND (payload->>'advisorId' = _user_id::text OR payload->>'createdBy' = _user_id::text)
  );
$$;

-- Las instalaciones anteriores guardaban al administrador en la lista de
-- asesores. Se conserva para mostrar autoría histórica, sin ofrecerlo como
-- destino de asignación ni como cuenta de asesor gestionable.
UPDATE public.crm_records AS record
SET payload = record.payload || jsonb_build_object('role', role.role::text)
FROM public.user_roles AS role
WHERE record.kind = 'advisors' AND record.id = role.user_id::text;

UPDATE public.crm_records AS record
SET payload = record.payload || jsonb_build_object('createdBy', record.payload->>'advisorId')
WHERE record.kind = 'clients' AND coalesce(record.payload->>'createdBy','') = ''
  AND EXISTS (SELECT 1 FROM public.user_roles AS role
    WHERE role.role = 'admin' AND role.user_id::text = record.payload->>'advisorId');
COMMIT;
