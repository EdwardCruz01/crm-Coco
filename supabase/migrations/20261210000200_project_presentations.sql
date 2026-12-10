BEGIN;
UPDATE public.crm_records
SET payload = jsonb_set(jsonb_set(payload, '{shareToken}', to_jsonb(gen_random_uuid()::text), true), '{shareEnabled}', 'true'::jsonb, true)
WHERE kind = 'projects' AND COALESCE(payload->>'shareToken', '') = '';

CREATE UNIQUE INDEX IF NOT EXISTS crm_project_share_token_unique
ON public.crm_records ((payload->>'shareToken'))
WHERE kind = 'projects' AND COALESCE(payload->>'shareToken', '') <> '';
COMMIT;
