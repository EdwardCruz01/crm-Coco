BEGIN;
INSERT INTO storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
VALUES ('coco-media','coco-media',false,8388608,ARRAY['image/jpeg','image/png','image/webp','application/pdf'])
ON CONFLICT (id) DO UPDATE SET public=false,file_size_limit=8388608,allowed_mime_types=EXCLUDED.allowed_mime_types;

CREATE POLICY coco_media_read ON storage.objects FOR SELECT TO authenticated
USING (bucket_id='coco-media' AND (public.has_role(auth.uid(),'admin') OR public.has_role(auth.uid(),'asesor')));
CREATE POLICY coco_media_insert ON storage.objects FOR INSERT TO authenticated
WITH CHECK (bucket_id='coco-media' AND (public.has_role(auth.uid(),'admin') OR public.has_role(auth.uid(),'asesor'))
  AND (storage.foldername(name))[1] IN ('projects','messages','documents')
  AND (storage.foldername(name))[2] <> '');
CREATE POLICY coco_media_delete ON storage.objects FOR DELETE TO authenticated
USING (bucket_id='coco-media' AND public.has_role(auth.uid(),'admin'));

DROP POLICY records_insert ON public.crm_records;
DROP POLICY records_update ON public.crm_records;
CREATE POLICY records_insert ON public.crm_records FOR INSERT TO authenticated
WITH CHECK (public.has_role(auth.uid(),'admin') OR (public.has_role(auth.uid(),'asesor') AND kind IN ('clients','visits','verifications','savedFilters','templates')));
CREATE POLICY records_update ON public.crm_records FOR UPDATE TO authenticated
USING (public.has_role(auth.uid(),'admin') OR (public.has_role(auth.uid(),'asesor') AND kind IN ('clients','visits','verifications','savedFilters','templates')))
WITH CHECK (public.has_role(auth.uid(),'admin') OR (public.has_role(auth.uid(),'asesor') AND kind IN ('clients','visits','verifications','savedFilters','templates')));
COMMIT;
