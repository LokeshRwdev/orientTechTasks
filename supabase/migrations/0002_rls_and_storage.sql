-- OTgrip Tasks — Team Task & Responsibility Hub
-- Migration 0002: Helper Functions, Row Level Security (RLS), Realtime, and Storage Policies

-- ---------------------------------------------------------------------------
-- 1. Security Helper Functions
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.current_user_role()
RETURNS public.app_role
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(
    (SELECT r.slug
     FROM public.profiles p
     JOIN public.roles r ON r.id = p.role_id
     WHERE p.id = auth.uid()),
    'viewer'::public.app_role
  );
$$;

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.current_user_role() = 'admin'::public.app_role;
$$;

CREATE OR REPLACE FUNCTION public.is_admin_or_manager()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.current_user_role() IN ('admin'::public.app_role, 'manager'::public.app_role, 'team_lead'::public.app_role);
$$;

CREATE OR REPLACE FUNCTION public.is_team_member(target_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = target_user_id
      AND (p.manager_id = auth.uid() OR p.id = auth.uid())
  );
$$;

CREATE OR REPLACE FUNCTION public.can_access_task(target_task_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT CASE
    WHEN public.current_user_role() IN ('admin'::public.app_role, 'viewer'::public.app_role) THEN true
    WHEN public.current_user_role() IN ('manager'::public.app_role, 'team_lead'::public.app_role) THEN (
      EXISTS (
        SELECT 1 FROM public.tasks t
        WHERE t.id = target_task_id
          AND (
            t.created_by = auth.uid()
            OR t.reviewer_id = auth.uid()
            OR EXISTS (SELECT 1 FROM public.task_assignees ta WHERE ta.task_id = t.id AND (ta.user_id = auth.uid() OR public.is_team_member(ta.user_id)))
            OR public.is_team_member(t.created_by)
          )
      )
      -- Allow managers/leads to view unassigned tasks in their workspace too
      OR NOT EXISTS (SELECT 1 FROM public.task_assignees ta WHERE ta.task_id = target_task_id)
    )
    ELSE EXISTS (
      SELECT 1 FROM public.tasks t
      WHERE t.id = target_task_id
        AND (
          t.created_by = auth.uid()
          OR t.reviewer_id = auth.uid()
          OR EXISTS (SELECT 1 FROM public.task_assignees ta WHERE ta.task_id = t.id AND ta.user_id = auth.uid())
        )
    )
  END;
$$;

CREATE OR REPLACE FUNCTION public.can_edit_task(target_task_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT CASE
    WHEN public.current_user_role() = 'admin'::public.app_role THEN true
    WHEN public.current_user_role() = 'viewer'::public.app_role THEN false
    WHEN public.current_user_role() IN ('manager'::public.app_role, 'team_lead'::public.app_role) THEN public.can_access_task(target_task_id)
    ELSE EXISTS (
      SELECT 1 FROM public.tasks t
      WHERE t.id = target_task_id
        AND (
          t.created_by = auth.uid()
          OR EXISTS (SELECT 1 FROM public.task_assignees ta WHERE ta.task_id = t.id AND ta.user_id = auth.uid())
        )
    )
  END;
$$;

-- ---------------------------------------------------------------------------
-- 2. Enable RLS on all tables
-- ---------------------------------------------------------------------------
ALTER TABLE public.roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.responsibilities ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.task_assignees ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subtasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.comments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.activity_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tags ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.task_tags ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.time_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.task_attachments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.workspace_settings ENABLE ROW LEVEL SECURITY;

-- ---------------------------------------------------------------------------
-- 3. Policies
-- ---------------------------------------------------------------------------

-- ROLES
CREATE POLICY "roles_select_authenticated" ON public.roles
  FOR SELECT TO authenticated USING (true);
CREATE POLICY "roles_admin_all" ON public.roles
  FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

-- PROFILES
CREATE POLICY "profiles_select_authenticated" ON public.profiles
  FOR SELECT TO authenticated USING (true);
CREATE POLICY "profiles_update_self_or_manager_or_admin" ON public.profiles
  FOR UPDATE TO authenticated
  USING (
    public.is_admin()
    OR id = auth.uid()
    OR (public.current_user_role() = 'manager'::public.app_role AND manager_id = auth.uid())
  )
  WITH CHECK (
    public.is_admin()
    OR id = auth.uid()
    OR (public.current_user_role() = 'manager'::public.app_role AND manager_id = auth.uid())
  );
CREATE POLICY "profiles_insert_admin" ON public.profiles
  FOR INSERT TO authenticated WITH CHECK (public.is_admin() OR id = auth.uid());
CREATE POLICY "profiles_delete_admin" ON public.profiles
  FOR DELETE TO authenticated USING (public.is_admin());

-- RESPONSIBILITIES
CREATE POLICY "responsibilities_select_authenticated" ON public.responsibilities
  FOR SELECT TO authenticated USING (true);
CREATE POLICY "responsibilities_write_admin_manager" ON public.responsibilities
  FOR ALL TO authenticated
  USING (
    public.is_admin()
    OR (
      public.current_user_role() = 'manager'::public.app_role
      AND (user_id IS NULL OR public.is_team_member(user_id))
    )
  )
  WITH CHECK (
    public.is_admin()
    OR (
      public.current_user_role() = 'manager'::public.app_role
      AND (user_id IS NULL OR public.is_team_member(user_id))
    )
  );

-- PROJECTS
CREATE POLICY "projects_select_authenticated" ON public.projects
  FOR SELECT TO authenticated USING (true);
CREATE POLICY "projects_write_admin_manager" ON public.projects
  FOR ALL TO authenticated
  USING (public.is_admin_or_manager())
  WITH CHECK (public.is_admin_or_manager());

-- TASKS
CREATE POLICY "tasks_select_by_role" ON public.tasks
  FOR SELECT TO authenticated USING (public.can_access_task(id));
CREATE POLICY "tasks_insert_non_viewer" ON public.tasks
  FOR INSERT TO authenticated
  WITH CHECK (public.current_user_role() <> 'viewer'::public.app_role);
CREATE POLICY "tasks_update_editable" ON public.tasks
  FOR UPDATE TO authenticated
  USING (public.can_edit_task(id))
  WITH CHECK (public.can_edit_task(id));
CREATE POLICY "tasks_delete_admin_manager_creator" ON public.tasks
  FOR DELETE TO authenticated
  USING (
    public.is_admin()
    OR (public.is_admin_or_manager() AND public.can_access_task(id))
    OR created_by = auth.uid()
  );

-- TASK ASSIGNEES
CREATE POLICY "task_assignees_select" ON public.task_assignees
  FOR SELECT TO authenticated USING (public.can_access_task(task_id));
CREATE POLICY "task_assignees_write" ON public.task_assignees
  FOR ALL TO authenticated
  USING (
    public.is_admin()
    OR public.is_admin_or_manager()
    OR EXISTS (SELECT 1 FROM public.tasks t WHERE t.id = task_id AND t.created_by = auth.uid())
  )
  WITH CHECK (
    public.is_admin()
    OR public.is_admin_or_manager()
    OR EXISTS (SELECT 1 FROM public.tasks t WHERE t.id = task_id AND t.created_by = auth.uid())
  );

-- SUBTASKS
CREATE POLICY "subtasks_select" ON public.subtasks
  FOR SELECT TO authenticated USING (public.can_access_task(task_id));
CREATE POLICY "subtasks_write" ON public.subtasks
  FOR ALL TO authenticated
  USING (public.can_edit_task(task_id))
  WITH CHECK (public.can_edit_task(task_id));

-- COMMENTS
CREATE POLICY "comments_select" ON public.comments
  FOR SELECT TO authenticated USING (public.can_access_task(task_id));
CREATE POLICY "comments_insert" ON public.comments
  FOR INSERT TO authenticated
  WITH CHECK (
    public.current_user_role() <> 'viewer'::public.app_role
    AND public.can_access_task(task_id)
    AND user_id = auth.uid()
  );
CREATE POLICY "comments_delete_own_or_admin" ON public.comments
  FOR DELETE TO authenticated
  USING (public.is_admin() OR user_id = auth.uid());

-- ACTIVITY LOGS
CREATE POLICY "activity_logs_select" ON public.activity_logs
  FOR SELECT TO authenticated USING (public.can_access_task(task_id));
CREATE POLICY "activity_logs_insert" ON public.activity_logs
  FOR INSERT TO authenticated
  WITH CHECK (public.current_user_role() <> 'viewer'::public.app_role);

-- TAGS & TASK_TAGS
CREATE POLICY "tags_select_authenticated" ON public.tags
  FOR SELECT TO authenticated USING (true);
CREATE POLICY "tags_write_non_viewer" ON public.tags
  FOR ALL TO authenticated
  USING (public.current_user_role() <> 'viewer'::public.app_role)
  WITH CHECK (public.current_user_role() <> 'viewer'::public.app_role);

CREATE POLICY "task_tags_select" ON public.task_tags
  FOR SELECT TO authenticated USING (public.can_access_task(task_id));
CREATE POLICY "task_tags_write" ON public.task_tags
  FOR ALL TO authenticated
  USING (public.can_edit_task(task_id))
  WITH CHECK (public.can_edit_task(task_id));

-- TIME ENTRIES
CREATE POLICY "time_entries_select" ON public.time_entries
  FOR SELECT TO authenticated USING (public.can_access_task(task_id));
CREATE POLICY "time_entries_insert" ON public.time_entries
  FOR INSERT TO authenticated
  WITH CHECK (
    public.current_user_role() <> 'viewer'::public.app_role
    AND public.can_edit_task(task_id)
    AND user_id = auth.uid()
  );
CREATE POLICY "time_entries_update_delete_own_or_admin" ON public.time_entries
  FOR ALL TO authenticated
  USING (public.is_admin() OR user_id = auth.uid())
  WITH CHECK (public.is_admin() OR user_id = auth.uid());

-- TASK ATTACHMENTS
CREATE POLICY "task_attachments_select" ON public.task_attachments
  FOR SELECT TO authenticated USING (public.can_access_task(task_id));
CREATE POLICY "task_attachments_insert" ON public.task_attachments
  FOR INSERT TO authenticated
  WITH CHECK (public.can_edit_task(task_id) AND user_id = auth.uid());
CREATE POLICY "task_attachments_delete" ON public.task_attachments
  FOR DELETE TO authenticated
  USING (public.is_admin() OR user_id = auth.uid());

-- NOTIFICATIONS
CREATE POLICY "notifications_select_own" ON public.notifications
  FOR SELECT TO authenticated USING (user_id = auth.uid() OR public.is_admin());
CREATE POLICY "notifications_update_own" ON public.notifications
  FOR UPDATE TO authenticated
  USING (user_id = auth.uid() OR public.is_admin())
  WITH CHECK (user_id = auth.uid() OR public.is_admin());
CREATE POLICY "notifications_insert_admin_or_self" ON public.notifications
  FOR INSERT TO authenticated
  WITH CHECK (public.is_admin_or_manager() OR user_id = auth.uid());

-- WORKSPACE SETTINGS
CREATE POLICY "workspace_settings_select_authenticated" ON public.workspace_settings
  FOR SELECT TO authenticated USING (true);
CREATE POLICY "workspace_settings_write_admin" ON public.workspace_settings
  FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

-- ---------------------------------------------------------------------------
-- 4. Realtime Publication
-- ---------------------------------------------------------------------------
DO $$ BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.tasks;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.subtasks;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.comments;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- ---------------------------------------------------------------------------
-- 5. Storage Buckets & Policies
-- ---------------------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public)
VALUES ('avatars', 'avatars', true)
ON CONFLICT (id) DO NOTHING;

INSERT INTO storage.buckets (id, name, public)
VALUES ('task-attachments', 'task-attachments', false)
ON CONFLICT (id) DO NOTHING;

-- Avatars bucket policies
CREATE POLICY "avatars_public_read" ON storage.objects
  FOR SELECT USING (bucket_id = 'avatars');

CREATE POLICY "avatars_authenticated_upload" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'avatars'
    AND (
      public.is_admin()
      OR (storage.foldername(name))[1] = auth.uid()::text
    )
  );

CREATE POLICY "avatars_owner_or_admin_update" ON storage.objects
  FOR UPDATE TO authenticated
  USING (
    bucket_id = 'avatars'
    AND (
      public.is_admin()
      OR (storage.foldername(name))[1] = auth.uid()::text
    )
  )
  WITH CHECK (
    bucket_id = 'avatars'
    AND (
      public.is_admin()
      OR (storage.foldername(name))[1] = auth.uid()::text
    )
  );

CREATE POLICY "avatars_owner_or_admin_update_delete" ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id = 'avatars'
    AND (
      public.is_admin()
      OR (storage.foldername(name))[1] = auth.uid()::text
    )
  );

-- Task attachments bucket policies (folder structure: <task_id>/<filename>)
CREATE POLICY "task_attachments_bucket_read" ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'task-attachments'
    AND (
      public.is_admin()
      OR CASE
        WHEN (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
        THEN public.can_access_task(((storage.foldername(name))[1])::uuid)
        ELSE false
      END
    )
  );

CREATE POLICY "task_attachments_bucket_insert" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'task-attachments'
    AND (
      public.is_admin()
      OR CASE
        WHEN (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
        THEN public.can_edit_task(((storage.foldername(name))[1])::uuid)
        ELSE false
      END
    )
  );

CREATE POLICY "task_attachments_bucket_delete" ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id = 'task-attachments'
    AND (
      public.is_admin()
      OR CASE
        WHEN (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
        THEN public.can_edit_task(((storage.foldername(name))[1])::uuid)
        ELSE false
      END
    )
  );
