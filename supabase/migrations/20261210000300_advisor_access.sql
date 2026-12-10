BEGIN;

ALTER TABLE public.user_roles ADD COLUMN active boolean NOT NULL DEFAULT true;

CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role public.app_role)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles
    WHERE user_id = _user_id AND role = _role AND active);
$$;

CREATE OR REPLACE FUNCTION public.crm_can_access_client(_client_id text, _user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT EXISTS (SELECT 1 FROM public.crm_records
    WHERE kind = 'clients' AND id = _client_id
      AND (payload->>'advisorId' = _user_id::text OR payload->>'createdBy' = _user_id::text));
$$;
REVOKE ALL ON FUNCTION public.crm_can_access_client(text,uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.crm_can_access_client(text,uuid) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.crm_guard_advisor_assignment()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF public.has_role(auth.uid(), 'asesor') AND NEW.kind = 'clients' THEN
    IF NEW.payload->>'advisorId' IS DISTINCT FROM OLD.payload->>'advisorId'
      OR NEW.payload->>'createdBy' IS DISTINCT FROM OLD.payload->>'createdBy' THEN
      RAISE EXCEPTION 'Solo administración puede cambiar la asignación del cliente';
    END IF;
  END IF;
  IF public.has_role(auth.uid(), 'asesor') AND NEW.kind IN ('visits','followUps') THEN
    IF NEW.payload->>'advisorId' IS DISTINCT FROM OLD.payload->>'advisorId'
      OR NEW.payload->>'clientId' IS DISTINCT FROM OLD.payload->>'clientId' THEN
      RAISE EXCEPTION 'Solo administración puede reasignar actividades';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER crm_guard_advisor_assignment BEFORE UPDATE ON public.crm_records
FOR EACH ROW EXECUTE FUNCTION public.crm_guard_advisor_assignment();

DROP POLICY records_read ON public.crm_records;
DROP POLICY records_insert ON public.crm_records;
DROP POLICY records_update ON public.crm_records;
DROP POLICY records_delete ON public.crm_records;

CREATE POLICY records_read ON public.crm_records FOR SELECT TO authenticated USING (
  public.has_role(auth.uid(),'admin') OR
  (public.has_role(auth.uid(),'asesor') AND (
    (kind = 'clients' AND (payload->>'advisorId' = auth.uid()::text OR payload->>'createdBy' = auth.uid()::text)) OR
    (kind IN ('visits','followUps') AND public.crm_can_access_client(payload->>'clientId', auth.uid())) OR
    kind IN ('projects','advisors','savedFilters','templates')
  ))
);
CREATE POLICY records_insert ON public.crm_records FOR INSERT TO authenticated WITH CHECK (
  public.has_role(auth.uid(),'admin') OR
  (public.has_role(auth.uid(),'asesor') AND (
    (kind = 'clients' AND payload->>'advisorId' = auth.uid()::text AND payload->>'createdBy' = auth.uid()::text) OR
    (kind IN ('visits','followUps') AND payload->>'advisorId' = auth.uid()::text AND public.crm_can_access_client(payload->>'clientId', auth.uid())) OR
    kind IN ('savedFilters','templates')
  ))
);
CREATE POLICY records_update ON public.crm_records FOR UPDATE TO authenticated
USING (public.has_role(auth.uid(),'admin') OR (public.has_role(auth.uid(),'asesor') AND (
  (kind = 'clients' AND (payload->>'advisorId' = auth.uid()::text OR payload->>'createdBy' = auth.uid()::text)) OR
  (kind IN ('visits','followUps') AND payload->>'advisorId' = auth.uid()::text AND public.crm_can_access_client(payload->>'clientId', auth.uid())) OR
  kind IN ('savedFilters','templates')
)))
WITH CHECK (public.has_role(auth.uid(),'admin') OR (public.has_role(auth.uid(),'asesor') AND (
  (kind = 'clients' AND (payload->>'advisorId' = auth.uid()::text OR payload->>'createdBy' = auth.uid()::text)) OR
  (kind IN ('visits','followUps') AND payload->>'advisorId' = auth.uid()::text AND public.crm_can_access_client(payload->>'clientId', auth.uid())) OR
  kind IN ('savedFilters','templates')
)));
CREATE POLICY records_delete ON public.crm_records FOR DELETE TO authenticated USING (
  public.has_role(auth.uid(),'admin') OR
  (public.has_role(auth.uid(),'asesor') AND kind = 'savedFilters')
);

-- UPDATE primero: ON CONFLICT comprueba también la política INSERT y bloquearía
-- la edición legítima de un cliente asignado por administración.
CREATE OR REPLACE FUNCTION public.apply_crm_changes(changes jsonb) RETURNS void
LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
DECLARE change jsonb;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'No autenticado'; END IF;
  IF jsonb_typeof(changes) <> 'array' OR jsonb_array_length(changes) > 200 THEN RAISE EXCEPTION 'Lote inválido'; END IF;
  FOR change IN SELECT * FROM jsonb_array_elements(changes) LOOP
    IF change->>'operation' = 'delete' THEN
      DELETE FROM public.crm_records WHERE kind = change->>'kind' AND id = change->>'id';
      IF NOT FOUND THEN RAISE EXCEPTION 'Registro no accesible'; END IF;
    ELSIF change->>'operation' = 'save' THEN
      UPDATE public.crm_records SET payload = change->'payload'
      WHERE kind = change->>'kind' AND id = change->>'id';
      IF NOT FOUND THEN
        INSERT INTO public.crm_records(kind,id,payload)
        VALUES(change->>'kind',change->>'id',change->'payload');
      END IF;
    ELSE RAISE EXCEPTION 'Operación inválida'; END IF;
  END LOOP;
END;
$$;

DROP POLICY coco_media_read ON storage.objects;
DROP POLICY coco_media_insert ON storage.objects;
CREATE POLICY coco_media_read ON storage.objects FOR SELECT TO authenticated USING (
  bucket_id = 'coco-media' AND (
    public.has_role(auth.uid(),'admin') OR
    (public.has_role(auth.uid(),'asesor') AND ((storage.foldername(name))[1] <> 'documents'
      OR public.crm_can_access_client((storage.foldername(name))[2], auth.uid())))
  )
);
CREATE POLICY coco_media_insert ON storage.objects FOR INSERT TO authenticated WITH CHECK (
  bucket_id = 'coco-media' AND
  (storage.foldername(name))[1] IN ('projects','messages','documents') AND
  (storage.foldername(name))[2] <> '' AND
  (public.has_role(auth.uid(),'admin') OR
    (public.has_role(auth.uid(),'asesor') AND ((storage.foldername(name))[1] <> 'documents'
      OR public.crm_can_access_client((storage.foldername(name))[2], auth.uid()))))
);

DROP POLICY profiles_update ON public.profiles;
CREATE POLICY profiles_update ON public.profiles FOR UPDATE TO authenticated
USING (id = auth.uid() AND (public.has_role(auth.uid(),'admin') OR public.has_role(auth.uid(),'asesor')))
WITH CHECK (id = auth.uid() AND (public.has_role(auth.uid(),'admin') OR public.has_role(auth.uid(),'asesor')));

DROP POLICY personal_notes_read ON public.personal_notes;
DROP POLICY personal_notes_insert ON public.personal_notes;
DROP POLICY personal_notes_update ON public.personal_notes;
CREATE POLICY personal_notes_read ON public.personal_notes FOR SELECT TO authenticated
USING (user_id = auth.uid() AND (public.has_role(auth.uid(),'admin') OR public.has_role(auth.uid(),'asesor')));
CREATE POLICY personal_notes_insert ON public.personal_notes FOR INSERT TO authenticated
WITH CHECK (user_id = auth.uid() AND (public.has_role(auth.uid(),'admin') OR public.has_role(auth.uid(),'asesor')));
CREATE POLICY personal_notes_update ON public.personal_notes FOR UPDATE TO authenticated
USING (user_id = auth.uid() AND (public.has_role(auth.uid(),'admin') OR public.has_role(auth.uid(),'asesor')))
WITH CHECK (user_id = auth.uid() AND (public.has_role(auth.uid(),'admin') OR public.has_role(auth.uid(),'asesor')));

COMMIT;
