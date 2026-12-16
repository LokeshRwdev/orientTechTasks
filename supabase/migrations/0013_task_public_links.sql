-- Revocable public task links, following the work-note link model.
CREATE TABLE IF NOT EXISTS public.task_public_links (
  task_id uuid PRIMARY KEY REFERENCES public.tasks(id) ON DELETE CASCADE,
  token_hash text NOT NULL UNIQUE CHECK (char_length(token_hash) = 64),
  token_ciphertext text,
  created_by uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE OR REPLACE FUNCTION public.can_share_task(target_task_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT auth.uid() IS NOT NULL
    AND public.current_user_role() <> 'viewer'::public.app_role
    AND public.can_access_task(target_task_id)
    AND EXISTS (
      SELECT 1 FROM public.tasks t
      WHERE t.id = target_task_id AND NOT t.archived
    );
$$;

ALTER TABLE public.task_public_links ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS task_public_links_select_access ON public.task_public_links;
CREATE POLICY task_public_links_select_access ON public.task_public_links
  FOR SELECT TO authenticated USING (public.can_share_task(task_id));
DROP POLICY IF EXISTS task_public_links_insert_access ON public.task_public_links;
CREATE POLICY task_public_links_insert_access ON public.task_public_links
  FOR INSERT TO authenticated WITH CHECK (
    created_by = auth.uid() AND public.can_share_task(task_id)
  );
DROP POLICY IF EXISTS task_public_links_update_access ON public.task_public_links;
CREATE POLICY task_public_links_update_access ON public.task_public_links
  FOR UPDATE TO authenticated USING (public.can_share_task(task_id))
  WITH CHECK (created_by = auth.uid() AND public.can_share_task(task_id));
DROP POLICY IF EXISTS task_public_links_delete_access ON public.task_public_links;
CREATE POLICY task_public_links_delete_access ON public.task_public_links
  FOR DELETE TO authenticated USING (public.can_share_task(task_id));

NOTIFY pgrst, 'reload schema';
