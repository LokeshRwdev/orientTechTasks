-- Per-member read sharing and private image/document attachments for work notes.

CREATE TABLE IF NOT EXISTS public.work_note_shares (
  note_id uuid NOT NULL REFERENCES public.work_notes(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  shared_by uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (note_id, user_id)
);

CREATE TABLE IF NOT EXISTS public.work_note_attachments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  note_id uuid NOT NULL REFERENCES public.work_notes(id) ON DELETE CASCADE,
  uploaded_by uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  file_name text NOT NULL,
  file_path text NOT NULL UNIQUE,
  content_type text NOT NULL,
  size_bytes bigint NOT NULL CHECK (size_bytes > 0 AND size_bytes <= 52428800),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS work_note_shares_user_idx ON public.work_note_shares(user_id, note_id);
CREATE INDEX IF NOT EXISTS work_note_attachments_note_idx ON public.work_note_attachments(note_id, created_at);

CREATE OR REPLACE FUNCTION public.can_access_work_note(target_note_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT auth.uid() IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.work_notes n
    WHERE n.id = target_note_id
      AND (n.owner_id = auth.uid() OR EXISTS (
        SELECT 1 FROM public.work_note_shares s
        WHERE s.note_id = n.id AND s.user_id = auth.uid()
      ))
  );
$$;

CREATE OR REPLACE FUNCTION public.is_work_note_owner(target_note_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT auth.uid() IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.work_notes n WHERE n.id = target_note_id AND n.owner_id = auth.uid()
  );
$$;

ALTER TABLE public.work_note_shares ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.work_note_attachments ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS work_notes_select_owner ON public.work_notes;
DROP POLICY IF EXISTS work_notes_select_shared ON public.work_notes;
CREATE POLICY work_notes_select_shared ON public.work_notes
  FOR SELECT TO authenticated USING (public.can_access_work_note(id));

DROP POLICY IF EXISTS work_note_shares_select ON public.work_note_shares;
CREATE POLICY work_note_shares_select ON public.work_note_shares
  FOR SELECT TO authenticated
  USING (
    user_id = auth.uid()
    OR public.is_work_note_owner(note_id)
  );
DROP POLICY IF EXISTS work_note_shares_insert_owner ON public.work_note_shares;
CREATE POLICY work_note_shares_insert_owner ON public.work_note_shares
  FOR INSERT TO authenticated
  WITH CHECK (
    shared_by = auth.uid()
    AND user_id <> auth.uid()
    AND public.is_work_note_owner(note_id)
  );
DROP POLICY IF EXISTS work_note_shares_delete_owner ON public.work_note_shares;
CREATE POLICY work_note_shares_delete_owner ON public.work_note_shares
  FOR DELETE TO authenticated
  USING (public.is_work_note_owner(note_id));

DROP POLICY IF EXISTS work_note_attachments_select_access ON public.work_note_attachments;
CREATE POLICY work_note_attachments_select_access ON public.work_note_attachments
  FOR SELECT TO authenticated USING (public.can_access_work_note(note_id));
DROP POLICY IF EXISTS work_note_attachments_insert_owner ON public.work_note_attachments;
CREATE POLICY work_note_attachments_insert_owner ON public.work_note_attachments
  FOR INSERT TO authenticated
  WITH CHECK (
    uploaded_by = auth.uid()
    AND public.is_work_note_owner(note_id)
  );
DROP POLICY IF EXISTS work_note_attachments_delete_owner ON public.work_note_attachments;
CREATE POLICY work_note_attachments_delete_owner ON public.work_note_attachments
  FOR DELETE TO authenticated
  USING (public.is_work_note_owner(note_id));

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('work-note-attachments', 'work-note-attachments', false, 52428800, NULL)
ON CONFLICT (id) DO UPDATE SET public = false, file_size_limit = 52428800, allowed_mime_types = NULL;

DROP POLICY IF EXISTS work_note_attachments_storage_read ON storage.objects;
CREATE POLICY work_note_attachments_storage_read ON storage.objects
  FOR SELECT TO authenticated USING (
    bucket_id = 'work-note-attachments'
    AND CASE WHEN (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      THEN public.can_access_work_note(((storage.foldername(name))[1])::uuid)
      ELSE false END
  );
DROP POLICY IF EXISTS work_note_attachments_storage_insert ON storage.objects;
CREATE POLICY work_note_attachments_storage_insert ON storage.objects
  FOR INSERT TO authenticated WITH CHECK (
    bucket_id = 'work-note-attachments'
    AND CASE WHEN (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      THEN public.is_work_note_owner(((storage.foldername(name))[1])::uuid)
      ELSE false END
  );
DROP POLICY IF EXISTS work_note_attachments_storage_delete ON storage.objects;
CREATE POLICY work_note_attachments_storage_delete ON storage.objects
  FOR DELETE TO authenticated USING (
    bucket_id = 'work-note-attachments'
    AND CASE WHEN (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      THEN public.is_work_note_owner(((storage.foldername(name))[1])::uuid)
      ELSE false END
  );

NOTIFY pgrst, 'reload schema';
