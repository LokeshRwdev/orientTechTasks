-- Revocable bearer links for explicitly shared work notes.
CREATE TABLE IF NOT EXISTS public.work_note_public_links (
  note_id uuid PRIMARY KEY REFERENCES public.work_notes(id) ON DELETE CASCADE,
  token_hash text NOT NULL UNIQUE CHECK (char_length(token_hash) = 64),
  created_by uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.work_note_public_links ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS work_note_public_links_select_owner ON public.work_note_public_links;
CREATE POLICY work_note_public_links_select_owner ON public.work_note_public_links
  FOR SELECT TO authenticated USING (public.is_work_note_owner(note_id));
DROP POLICY IF EXISTS work_note_public_links_insert_owner ON public.work_note_public_links;
CREATE POLICY work_note_public_links_insert_owner ON public.work_note_public_links
  FOR INSERT TO authenticated WITH CHECK (
    created_by = auth.uid() AND public.is_work_note_owner(note_id)
  );
DROP POLICY IF EXISTS work_note_public_links_update_owner ON public.work_note_public_links;
CREATE POLICY work_note_public_links_update_owner ON public.work_note_public_links
  FOR UPDATE TO authenticated USING (public.is_work_note_owner(note_id))
  WITH CHECK (created_by = auth.uid() AND public.is_work_note_owner(note_id));
DROP POLICY IF EXISTS work_note_public_links_delete_owner ON public.work_note_public_links;
CREATE POLICY work_note_public_links_delete_owner ON public.work_note_public_links
  FOR DELETE TO authenticated USING (public.is_work_note_owner(note_id));

NOTIFY pgrst, 'reload schema';
