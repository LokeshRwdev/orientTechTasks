-- Private work notes with an optional link to an unfinished task.
CREATE TABLE IF NOT EXISTS public.work_notes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  title text CHECK (title IS NULL OR char_length(title) <= 160),
  content text NOT NULL CHECK (char_length(content) BETWEEN 1 AND 20000),
  task_id uuid REFERENCES public.tasks(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS work_notes_owner_updated_idx
  ON public.work_notes (owner_id, updated_at DESC);
CREATE INDEX IF NOT EXISTS work_notes_task_idx
  ON public.work_notes (task_id)
  WHERE task_id IS NOT NULL;

CREATE OR REPLACE FUNCTION public.can_link_open_work_note_task(target_task_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT auth.uid() IS NOT NULL
    AND public.can_access_task(target_task_id)
    AND EXISTS (
      SELECT 1
      FROM public.tasks t
      WHERE t.id = target_task_id
        AND t.status <> 'done'::public.task_status
        AND NOT t.archived
    );
$$;

CREATE OR REPLACE FUNCTION public.can_preserve_work_note_task(
  target_note_id uuid,
  target_task_id uuid
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.can_link_open_work_note_task(target_task_id)
    OR EXISTS (
      SELECT 1
      FROM public.work_notes n
      WHERE n.id = target_note_id
        AND n.owner_id = auth.uid()
        AND n.task_id = target_task_id
    );
$$;

DROP TRIGGER IF EXISTS work_notes_set_updated_at ON public.work_notes;
CREATE TRIGGER work_notes_set_updated_at
BEFORE UPDATE ON public.work_notes
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.work_notes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS work_notes_select_owner ON public.work_notes;
CREATE POLICY work_notes_select_owner ON public.work_notes
  FOR SELECT TO authenticated
  USING (owner_id = auth.uid());

DROP POLICY IF EXISTS work_notes_insert_owner ON public.work_notes;
CREATE POLICY work_notes_insert_owner ON public.work_notes
  FOR INSERT TO authenticated
  WITH CHECK (
    owner_id = auth.uid()
    AND (task_id IS NULL OR public.can_link_open_work_note_task(task_id))
  );

DROP POLICY IF EXISTS work_notes_update_owner ON public.work_notes;
CREATE POLICY work_notes_update_owner ON public.work_notes
  FOR UPDATE TO authenticated
  USING (owner_id = auth.uid())
  WITH CHECK (
    owner_id = auth.uid()
    AND (task_id IS NULL OR public.can_preserve_work_note_task(id, task_id))
  );

DROP POLICY IF EXISTS work_notes_delete_owner ON public.work_notes;
CREATE POLICY work_notes_delete_owner ON public.work_notes
  FOR DELETE TO authenticated
  USING (owner_id = auth.uid());

NOTIFY pgrst, 'reload schema';
