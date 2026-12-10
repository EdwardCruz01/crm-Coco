BEGIN;
CREATE TABLE public.personal_notes (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  body text NOT NULL DEFAULT '' CHECK (length(body) <= 2000),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.personal_notes TO authenticated;
GRANT ALL ON public.personal_notes TO service_role;
ALTER TABLE public.personal_notes ENABLE ROW LEVEL SECURITY;
CREATE POLICY personal_notes_read ON public.personal_notes FOR SELECT TO authenticated
USING (user_id = auth.uid());
CREATE POLICY personal_notes_insert ON public.personal_notes FOR INSERT TO authenticated
WITH CHECK (user_id = auth.uid());
CREATE POLICY personal_notes_update ON public.personal_notes FOR UPDATE TO authenticated
USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
COMMIT;
