-- Event logging, task links, and private event attachments.

CREATE TABLE IF NOT EXISTS public.event_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL CHECK (char_length(title) BETWEEN 2 AND 180),
  event_date date NOT NULL,
  location text,
  experience text,
  created_by uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS event_logs_date_idx
  ON public.event_logs (event_date DESC, created_at DESC);
CREATE INDEX IF NOT EXISTS event_logs_creator_idx
  ON public.event_logs (created_by);

CREATE TABLE IF NOT EXISTS public.event_log_tasks (
  event_log_id uuid NOT NULL REFERENCES public.event_logs(id) ON DELETE CASCADE,
  task_id uuid NOT NULL REFERENCES public.tasks(id) ON DELETE CASCADE,
  linked_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (event_log_id, task_id)
);

CREATE INDEX IF NOT EXISTS event_log_tasks_task_idx
  ON public.event_log_tasks (task_id);

CREATE TABLE IF NOT EXISTS public.event_log_attachments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_log_id uuid NOT NULL REFERENCES public.event_logs(id) ON DELETE CASCADE,
  uploaded_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  file_name text NOT NULL,
  file_path text NOT NULL UNIQUE,
  content_type text,
  size_bytes bigint CHECK (size_bytes IS NULL OR size_bytes >= 0),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS event_log_attachments_event_idx
  ON public.event_log_attachments (event_log_id, created_at DESC);

CREATE OR REPLACE FUNCTION public.can_access_event_log(target_event_log_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT auth.uid() IS NOT NULL
    AND EXISTS (
      SELECT 1 FROM public.event_logs e WHERE e.id = target_event_log_id
    );
$$;

CREATE OR REPLACE FUNCTION public.can_manage_event_log(target_event_log_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT auth.uid() IS NOT NULL
    AND public.current_user_role() <> 'viewer'::public.app_role
    AND EXISTS (
      SELECT 1 FROM public.event_logs e
      WHERE e.id = target_event_log_id
        AND (e.created_by = auth.uid() OR public.is_admin_or_manager())
    );
$$;

DROP TRIGGER IF EXISTS event_logs_set_updated_at ON public.event_logs;
CREATE TRIGGER event_logs_set_updated_at
BEFORE UPDATE ON public.event_logs
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.event_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.event_log_tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.event_log_attachments ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS event_logs_select_authenticated ON public.event_logs;
CREATE POLICY event_logs_select_authenticated ON public.event_logs
  FOR SELECT TO authenticated USING (auth.uid() IS NOT NULL);

DROP POLICY IF EXISTS event_logs_insert_non_viewer ON public.event_logs;
CREATE POLICY event_logs_insert_non_viewer ON public.event_logs
  FOR INSERT TO authenticated
  WITH CHECK (
    created_by = auth.uid()
    AND public.current_user_role() <> 'viewer'::public.app_role
  );

DROP POLICY IF EXISTS event_logs_update_owner_or_manager ON public.event_logs;
CREATE POLICY event_logs_update_owner_or_manager ON public.event_logs
  FOR UPDATE TO authenticated
  USING (public.can_manage_event_log(id))
  WITH CHECK (public.can_manage_event_log(id));

DROP POLICY IF EXISTS event_logs_delete_owner_or_manager ON public.event_logs;
CREATE POLICY event_logs_delete_owner_or_manager ON public.event_logs
  FOR DELETE TO authenticated
  USING (public.can_manage_event_log(id));

DROP POLICY IF EXISTS event_log_tasks_select_accessible ON public.event_log_tasks;
CREATE POLICY event_log_tasks_select_accessible ON public.event_log_tasks
  FOR SELECT TO authenticated
  USING (
    public.can_manage_event_log(event_log_id)
    OR (
      public.can_access_event_log(event_log_id)
      AND public.can_access_task(task_id)
    )
  );

DROP POLICY IF EXISTS event_log_tasks_write_owner_or_manager ON public.event_log_tasks;
CREATE POLICY event_log_tasks_write_owner_or_manager ON public.event_log_tasks
  FOR ALL TO authenticated
  USING (public.can_manage_event_log(event_log_id))
  WITH CHECK (
    public.can_manage_event_log(event_log_id)
    AND public.can_access_task(task_id)
  );

DROP POLICY IF EXISTS event_log_attachments_select_authenticated ON public.event_log_attachments;
CREATE POLICY event_log_attachments_select_authenticated ON public.event_log_attachments
  FOR SELECT TO authenticated
  USING (public.can_access_event_log(event_log_id));

DROP POLICY IF EXISTS event_log_attachments_insert_owner_or_manager ON public.event_log_attachments;
CREATE POLICY event_log_attachments_insert_owner_or_manager ON public.event_log_attachments
  FOR INSERT TO authenticated
  WITH CHECK (
    public.can_manage_event_log(event_log_id)
    AND uploaded_by = auth.uid()
  );

DROP POLICY IF EXISTS event_log_attachments_delete_owner_or_manager ON public.event_log_attachments;
CREATE POLICY event_log_attachments_delete_owner_or_manager ON public.event_log_attachments
  FOR DELETE TO authenticated
  USING (public.can_manage_event_log(event_log_id));

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('event-attachments', 'event-attachments', false, 52428800, NULL)
ON CONFLICT (id) DO UPDATE SET
  public = false,
  file_size_limit = 52428800,
  allowed_mime_types = NULL;

DROP POLICY IF EXISTS event_attachments_bucket_read ON storage.objects;
CREATE POLICY event_attachments_bucket_read ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'event-attachments'
    AND CASE
      WHEN (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      THEN public.can_access_event_log(((storage.foldername(name))[1])::uuid)
      ELSE false
    END
  );

DROP POLICY IF EXISTS event_attachments_bucket_insert ON storage.objects;
CREATE POLICY event_attachments_bucket_insert ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'event-attachments'
    AND CASE
      WHEN (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      THEN public.can_manage_event_log(((storage.foldername(name))[1])::uuid)
      ELSE false
    END
  );

DROP POLICY IF EXISTS event_attachments_bucket_delete ON storage.objects;
CREATE POLICY event_attachments_bucket_delete ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id = 'event-attachments'
    AND CASE
      WHEN (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      THEN public.can_manage_event_log(((storage.foldername(name))[1])::uuid)
      ELSE false
    END
  );
