-- OTgrip Tasks â€” Team Task & Responsibility Hub
-- Migration 0001: Enums, Tables, Indexes, Triggers, Views, and Functions

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ---------------------------------------------------------------------------
-- 1. Enums
-- ---------------------------------------------------------------------------
DO $$ BEGIN
  CREATE TYPE public.task_status AS ENUM ('todo', 'in_progress', 'in_review', 'blocked', 'done');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.task_priority AS ENUM ('low', 'medium', 'high', 'urgent');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.user_status AS ENUM ('active', 'inactive');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.app_role AS ENUM ('admin', 'manager', 'team_lead', 'member', 'viewer');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- ---------------------------------------------------------------------------
-- 2. Tables
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE,
  slug public.app_role NOT NULL DEFAULT 'member',
  description text,
  permissions jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name text NOT NULL,
  email text NOT NULL UNIQUE,
  avatar_url text,
  department text,
  phone text,
  joined_on date NOT NULL DEFAULT CURRENT_DATE,
  status public.user_status NOT NULL DEFAULT 'active',
  role_id uuid REFERENCES public.roles(id) ON DELETE SET NULL,
  manager_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  capacity_limit integer NOT NULL DEFAULT 5 CHECK (capacity_limit > 0 AND capacity_limit <= 50),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.responsibilities (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  description text,
  role_id uuid REFERENCES public.roles(id) ON DELETE CASCADE,
  user_id uuid REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT responsibilities_owner_check CHECK (role_id IS NOT NULL OR user_id IS NOT NULL)
);

CREATE TABLE IF NOT EXISTS public.projects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE,
  description text,
  color text NOT NULL DEFAULT '#A33E00',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE SEQUENCE IF NOT EXISTS public.task_key_seq START WITH 101;

CREATE TABLE IF NOT EXISTS public.tasks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  task_key text NOT NULL UNIQUE DEFAULT ('CAD-' || nextval('public.task_key_seq')::text),
  title text NOT NULL,
  description text,
  priority public.task_priority NOT NULL DEFAULT 'medium',
  status public.task_status NOT NULL DEFAULT 'todo',
  progress integer NOT NULL DEFAULT 0 CHECK (progress >= 0 AND progress <= 100),
  start_date date DEFAULT CURRENT_DATE,
  due_date date,
  completed_at timestamptz,
  estimated_hours numeric(6, 2) NOT NULL DEFAULT 0 CHECK (estimated_hours >= 0),
  project_id uuid REFERENCES public.projects(id) ON DELETE SET NULL,
  responsibility_id uuid REFERENCES public.responsibilities(id) ON DELETE SET NULL,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  reviewer_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  archived boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.task_assignees (
  task_id uuid NOT NULL REFERENCES public.tasks(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  assigned_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (task_id, user_id)
);

CREATE TABLE IF NOT EXISTS public.subtasks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id uuid NOT NULL REFERENCES public.tasks(id) ON DELETE CASCADE,
  title text NOT NULL,
  is_done boolean NOT NULL DEFAULT false,
  position integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.comments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id uuid NOT NULL REFERENCES public.tasks(id) ON DELETE CASCADE,
  user_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  body text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.activity_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id uuid NOT NULL REFERENCES public.tasks(id) ON DELETE CASCADE,
  user_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  action text NOT NULL,
  from_value text,
  to_value text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.tags (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE,
  color text DEFAULT '#E3E2E6'
);

CREATE TABLE IF NOT EXISTS public.task_tags (
  task_id uuid NOT NULL REFERENCES public.tasks(id) ON DELETE CASCADE,
  tag_id uuid NOT NULL REFERENCES public.tags(id) ON DELETE CASCADE,
  PRIMARY KEY (task_id, tag_id)
);

CREATE TABLE IF NOT EXISTS public.time_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id uuid NOT NULL REFERENCES public.tasks(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  started_at timestamptz NOT NULL DEFAULT now(),
  ended_at timestamptz,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT time_entries_order_check CHECK (ended_at IS NULL OR ended_at >= started_at)
);

CREATE TABLE IF NOT EXISTS public.task_attachments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id uuid NOT NULL REFERENCES public.tasks(id) ON DELETE CASCADE,
  user_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  file_name text NOT NULL,
  file_path text NOT NULL,
  content_type text,
  size_bytes bigint,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  type text NOT NULL,
  message text NOT NULL,
  task_id uuid REFERENCES public.tasks(id) ON DELETE CASCADE,
  is_read boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.workspace_settings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_name text NOT NULL DEFAULT 'OTgrip Tasks',
  default_capacity integer NOT NULL DEFAULT 5 CHECK (default_capacity > 0 AND default_capacity <= 50),
  warn_approaching_hours integer NOT NULL DEFAULT 48 CHECK (warn_approaching_hours >= 1),
  notify_approaching boolean NOT NULL DEFAULT true,
  notify_overdue boolean NOT NULL DEFAULT true,
  notify_overload boolean NOT NULL DEFAULT true,
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------------------
-- 3. Indexes
-- ---------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_profiles_role_id ON public.profiles(role_id);
CREATE INDEX IF NOT EXISTS idx_profiles_manager_id ON public.profiles(manager_id);
CREATE INDEX IF NOT EXISTS idx_profiles_status ON public.profiles(status);

CREATE INDEX IF NOT EXISTS idx_responsibilities_role_id ON public.responsibilities(role_id);
CREATE INDEX IF NOT EXISTS idx_responsibilities_user_id ON public.responsibilities(user_id);

CREATE INDEX IF NOT EXISTS idx_tasks_status ON public.tasks(status);
CREATE INDEX IF NOT EXISTS idx_tasks_priority ON public.tasks(priority);
CREATE INDEX IF NOT EXISTS idx_tasks_due_date ON public.tasks(due_date);
CREATE INDEX IF NOT EXISTS idx_tasks_status_due_date ON public.tasks(status, due_date);
CREATE INDEX IF NOT EXISTS idx_tasks_project_id ON public.tasks(project_id);
CREATE INDEX IF NOT EXISTS idx_tasks_created_by ON public.tasks(created_by);
CREATE INDEX IF NOT EXISTS idx_tasks_reviewer_id ON public.tasks(reviewer_id);
CREATE INDEX IF NOT EXISTS idx_tasks_archived ON public.tasks(archived);

CREATE INDEX IF NOT EXISTS idx_task_assignees_user_id ON public.task_assignees(user_id);
CREATE INDEX IF NOT EXISTS idx_subtasks_task_id ON public.subtasks(task_id);
CREATE INDEX IF NOT EXISTS idx_comments_task_id ON public.comments(task_id);
CREATE INDEX IF NOT EXISTS idx_activity_logs_task_id_created ON public.activity_logs(task_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_time_entries_task_id ON public.time_entries(task_id);
CREATE INDEX IF NOT EXISTS idx_time_entries_user_id ON public.time_entries(user_id);
CREATE INDEX IF NOT EXISTS idx_notifications_user_unread ON public.notifications(user_id, is_read, created_at DESC);

-- Recent activity spans tasks, while the existing index starts with task_id.
CREATE INDEX IF NOT EXISTS idx_activity_logs_recent
  ON public.activity_logs (created_at DESC, task_id);

-- The notification menu reads the latest 20 across both read states.
CREATE INDEX IF NOT EXISTS idx_notifications_user_recent
  ON public.notifications (user_id, created_at DESC);

-- Match the unread alert lookup in generate_deadline_notifications().
CREATE INDEX IF NOT EXISTS idx_notifications_pending_deadline
  ON public.notifications (user_id, task_id, type)
  WHERE is_read = false;

-- ---------------------------------------------------------------------------
-- 4. Triggers & Functions
-- ---------------------------------------------------------------------------

-- Generic updated_at trigger
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_roles_updated_at ON public.roles;
CREATE TRIGGER trg_roles_updated_at BEFORE UPDATE ON public.roles
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_profiles_updated_at ON public.profiles;
CREATE TRIGGER trg_profiles_updated_at BEFORE UPDATE ON public.profiles
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_responsibilities_updated_at ON public.responsibilities;
CREATE TRIGGER trg_responsibilities_updated_at BEFORE UPDATE ON public.responsibilities
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_projects_updated_at ON public.projects;
CREATE TRIGGER trg_projects_updated_at BEFORE UPDATE ON public.projects
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_tasks_updated_at ON public.tasks;
CREATE TRIGGER trg_tasks_updated_at BEFORE UPDATE ON public.tasks
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_subtasks_updated_at ON public.subtasks;
CREATE TRIGGER trg_subtasks_updated_at BEFORE UPDATE ON public.subtasks
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_workspace_settings_updated_at ON public.workspace_settings;
CREATE TRIGGER trg_workspace_settings_updated_at BEFORE UPDATE ON public.workspace_settings
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Auto-create profile when a new auth.users row is created
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  default_role_id uuid;
BEGIN
  SELECT id INTO default_role_id FROM public.roles WHERE slug = 'member' LIMIT 1;
  IF default_role_id IS NULL THEN
    RAISE EXCEPTION 'The Member role must exist before Auth users can be created.';
  END IF;

  INSERT INTO public.profiles (
    id,
    full_name,
    email,
    avatar_url,
    department,
    phone,
    role_id
  )
  VALUES (
    NEW.id,
    COALESCE(NULLIF(NEW.raw_user_meta_data ->> 'full_name', ''), split_part(NEW.email, '@', 1)),
    NEW.email,
    NEW.raw_user_meta_data ->> 'avatar_url',
    NEW.raw_user_meta_data ->> 'department',
    NEW.raw_user_meta_data ->> 'phone',
    default_role_id
  )
  ON CONFLICT (id) DO NOTHING;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
AFTER INSERT ON auth.users
FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Recalculate task progress when subtasks change
CREATE OR REPLACE FUNCTION public.recalculate_task_progress()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  target_task_id uuid;
  total_count integer;
  done_count integer;
  new_progress integer;
BEGIN
  target_task_id := COALESCE(NEW.task_id, OLD.task_id);

  SELECT COUNT(*), COUNT(*) FILTER (WHERE is_done)
  INTO total_count, done_count
  FROM public.subtasks
  WHERE task_id = target_task_id;

  IF total_count > 0 THEN
    new_progress := ROUND((done_count::numeric / total_count::numeric) * 100)::integer;
    UPDATE public.tasks
    SET progress = new_progress
    WHERE id = target_task_id AND status <> 'done';
  END IF;

  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS trg_subtasks_recalc_progress ON public.subtasks;
CREATE TRIGGER trg_subtasks_recalc_progress
AFTER INSERT OR UPDATE OF is_done OR DELETE ON public.subtasks
FOR EACH ROW EXECUTE FUNCTION public.recalculate_task_progress();

-- Handle completed_at and activity logs on task changes
CREATE OR REPLACE FUNCTION public.handle_task_before_update()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.status = 'done' AND OLD.status IS DISTINCT FROM 'done' THEN
    NEW.completed_at := now();
    NEW.progress := 100;
  ELSIF NEW.status <> 'done' AND OLD.status = 'done' THEN
    NEW.completed_at := NULL;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_tasks_before_update ON public.tasks;
CREATE TRIGGER trg_tasks_before_update
BEFORE UPDATE ON public.tasks
FOR EACH ROW EXECUTE FUNCTION public.handle_task_before_update();

CREATE OR REPLACE FUNCTION public.log_task_changes()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  actor_id uuid;
BEGIN
  actor_id := COALESCE(auth.uid(), NEW.created_by);

  IF TG_OP = 'INSERT' THEN
    INSERT INTO public.activity_logs (task_id, user_id, action, to_value)
    VALUES (NEW.id, actor_id, 'created task', NEW.task_key);
    RETURN NEW;
  END IF;

  IF OLD.status IS DISTINCT FROM NEW.status THEN
    INSERT INTO public.activity_logs (task_id, user_id, action, from_value, to_value)
    VALUES (NEW.id, actor_id, 'changed status', OLD.status::text, NEW.status::text);
  END IF;

  IF OLD.priority IS DISTINCT FROM NEW.priority THEN
    INSERT INTO public.activity_logs (task_id, user_id, action, from_value, to_value)
    VALUES (NEW.id, actor_id, 'changed priority', OLD.priority::text, NEW.priority::text);
  END IF;

  IF OLD.due_date IS DISTINCT FROM NEW.due_date THEN
    INSERT INTO public.activity_logs (task_id, user_id, action, from_value, to_value)
    VALUES (
      NEW.id,
      actor_id,
      'updated due date',
      COALESCE(OLD.due_date::text, 'none'),
      COALESCE(NEW.due_date::text, 'none')
    );
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_tasks_activity_log ON public.tasks;
CREATE TRIGGER trg_tasks_activity_log
AFTER INSERT OR UPDATE ON public.tasks
FOR EACH ROW EXECUTE FUNCTION public.log_task_changes();

CREATE OR REPLACE FUNCTION public.log_assignee_changes()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  actor_id uuid;
  assignee_name text;
  task_exists boolean;
BEGIN
  actor_id := auth.uid();

  IF TG_OP = 'INSERT' THEN
    SELECT full_name INTO assignee_name FROM public.profiles WHERE id = NEW.user_id;
    INSERT INTO public.activity_logs (task_id, user_id, action, to_value)
    VALUES (NEW.task_id, actor_id, 'assigned member', COALESCE(assignee_name, NEW.user_id::text));
    RETURN NEW;
  ELSIF TG_OP = 'DELETE' THEN
    SELECT EXISTS(SELECT 1 FROM public.tasks WHERE id = OLD.task_id) INTO task_exists;
    IF task_exists THEN
      SELECT full_name INTO assignee_name FROM public.profiles WHERE id = OLD.user_id;
      INSERT INTO public.activity_logs (task_id, user_id, action, from_value)
      VALUES (OLD.task_id, actor_id, 'unassigned member', COALESCE(assignee_name, OLD.user_id::text));
    END IF;
    RETURN OLD;
  END IF;
  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS trg_task_assignees_log ON public.task_assignees;
CREATE TRIGGER trg_task_assignees_log
AFTER INSERT OR DELETE ON public.task_assignees
FOR EACH ROW EXECUTE FUNCTION public.log_assignee_changes();

-- ---------------------------------------------------------------------------
-- 5. Deadline Detection View & Notification Generator
-- ---------------------------------------------------------------------------
CREATE OR REPLACE VIEW public.task_deadline_alerts AS
SELECT
  t.id,
  t.task_key,
  t.title,
  t.status,
  t.due_date,
  CASE
    WHEN t.status = 'done' THEN 'completed'
    WHEN t.due_date IS NULL THEN 'no_due_date'
    WHEN t.due_date < CURRENT_DATE THEN 'overdue'
    WHEN t.due_date <= CURRENT_DATE + INTERVAL '2 days' THEN 'due_soon'
    ELSE 'on_track'
  END AS deadline_state,
  COALESCE((t.due_date - CURRENT_DATE), 0) AS days_delta
FROM public.tasks t
WHERE t.archived = false;

CREATE OR REPLACE FUNCTION public.generate_deadline_notifications()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  inserted_count integer := 0;
  rec record;
BEGIN
  FOR rec IN
    SELECT
      t.id AS task_id,
      t.task_key,
      t.title,
      ta.user_id,
      CASE
        WHEN t.due_date < CURRENT_DATE THEN 'overdue'
        ELSE 'due_soon'
      END AS alert_type,
      CASE
        WHEN t.due_date < CURRENT_DATE THEN
          t.task_key || ' (' || t.title || ') is ' || (CURRENT_DATE - t.due_date)::text || ' day(s) overdue'
        WHEN t.due_date = CURRENT_DATE THEN
          t.task_key || ' (' || t.title || ') is due today'
        ELSE
          t.task_key || ' (' || t.title || ') is due in ' || (t.due_date - CURRENT_DATE)::text || ' day(s)'
      END AS alert_message
    FROM public.tasks t
    JOIN public.task_assignees ta ON ta.task_id = t.id
    WHERE t.archived = false
      AND t.status <> 'done'
      AND t.due_date IS NOT NULL
      AND t.due_date <= CURRENT_DATE + INTERVAL '2 days'
  LOOP
    IF NOT EXISTS (
      SELECT 1 FROM public.notifications n
      WHERE n.user_id = rec.user_id
        AND n.task_id = rec.task_id
        AND n.type = rec.alert_type
        AND n.is_read = false
    ) THEN
      INSERT INTO public.notifications (user_id, type, message, task_id)
      VALUES (rec.user_id, rec.alert_type, rec.alert_message, rec.task_id);
      inserted_count := inserted_count + 1;
    END IF;
  END LOOP;

  RETURN inserted_count;
END;
$$;

-- OTgrip Tasks â€” Team Task & Responsibility Hub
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

-- OTgrip Tasks â€” Team Task & Responsibility Hub
-- Seed Data: Roles, Responsibilities, Workspace Settings, 8 People, 3 Projects, 25 Tasks, Subtasks, Comments, Time Entries & Notifications

-- ---------------------------------------------------------------------------
-- 1. Workspace Settings
-- ---------------------------------------------------------------------------
INSERT INTO public.workspace_settings (id, company_name, default_capacity, warn_approaching_hours, notify_approaching, notify_overdue, notify_overload)
VALUES (
  '00000000-0000-0000-0000-000000000001',
  'OTgrip Tasks',
  5,
  48,
  true,
  true,
  true
)
ON CONFLICT (id) DO NOTHING;

-- ---------------------------------------------------------------------------
-- 2. Roles
-- ---------------------------------------------------------------------------
INSERT INTO public.roles (id, name, slug, description, permissions)
VALUES
  ('10000000-0000-0000-0000-000000000001', 'Admin', 'admin', 'Full workspace access across people, roles, tasks, and settings.', '["manage_users","manage_roles","manage_team_tasks","edit_own_tasks","manage_duties","read_only"]'::jsonb),
  ('10000000-0000-0000-0000-000000000002', 'Manager', 'manager', 'Manage people, assignments, and deliverables within their department.', '["manage_team_tasks","edit_own_tasks","manage_duties","read_only"]'::jsonb),
  ('10000000-0000-0000-0000-000000000003', 'Team Lead', 'team_lead', 'Coordinate sprint execution, technical reviews, and task assignments.', '["manage_team_tasks","edit_own_tasks","read_only"]'::jsonb),
  ('10000000-0000-0000-0000-000000000004', 'Member', 'member', 'View assigned tasks and update status, subtasks, comments, and time entries.', '["edit_own_tasks","read_only"]'::jsonb),
  ('10000000-0000-0000-0000-000000000005', 'Viewer', 'viewer', 'Read-only visibility into dashboards, workload, and progress reports.', '["read_only"]'::jsonb)
ON CONFLICT (name) DO NOTHING;

-- ---------------------------------------------------------------------------
-- 3. Role Responsibilities
-- ---------------------------------------------------------------------------
INSERT INTO public.responsibilities (id, title, description, role_id)
VALUES
  ('20000000-0000-0000-0000-000000000001', 'Approve workspace-wide security & RBAC changes', 'Audit permissions and role assignments monthly.', '10000000-0000-0000-0000-000000000001'),
  ('20000000-0000-0000-0000-000000000002', 'Maintain quarterly capacity thresholds', 'Ensure squad task limits stay calibrated.', '10000000-0000-0000-0000-000000000001'),
  ('20000000-0000-0000-0000-000000000003', 'Balance weekly team workload under capacity limits', 'Redistribute work when overloaded badges appear.', '10000000-0000-0000-0000-000000000002'),
  ('20000000-0000-0000-0000-000000000004', 'Review blocked or overdue deliverables', 'Unblock cross-team dependencies during daily standup.', '10000000-0000-0000-0000-000000000002'),
  ('20000000-0000-0000-0000-000000000005', 'Triage incoming technical tasks', 'Assign priority, estimates, and reviewers.', '10000000-0000-0000-0000-000000000003'),
  ('20000000-0000-0000-0000-000000000006', 'Sign off on In Review deliverables', 'Verify acceptance criteria and test coverage.', '10000000-0000-0000-0000-000000000003'),
  ('20000000-0000-0000-0000-000000000007', 'Keep assigned task progress and timers current', 'Update subtasks and log time daily.', '10000000-0000-0000-0000-000000000004'),
  ('20000000-0000-0000-0000-000000000008', 'Flag blockers 48 hours before due dates', 'Escalate risks early in task comments.', '10000000-0000-0000-0000-000000000004'),
  ('20000000-0000-0000-0000-000000000009', 'Monitor executive cycle completion metrics', 'Track SLA adherence across active projects.', '10000000-0000-0000-0000-000000000005')
ON CONFLICT (id) DO NOTHING;

-- ---------------------------------------------------------------------------
-- 4. Projects (3 core projects)
-- ---------------------------------------------------------------------------
INSERT INTO public.projects (id, name, description, color)
VALUES
  ('30000000-0000-0000-0000-000000000001', 'Platform Core', 'API reliability, billing infrastructure, and database performance.', '#A33E00'),
  ('30000000-0000-0000-0000-000000000002', 'Design System', 'OTgrip Tasks UI tokens, accessibility, and web app components.', '#0F766E'),
  ('30000000-0000-0000-0000-000000000003', 'Security & Ops', 'SOC2 compliance, SSO, cloud autoscaling, and people operations.', '#BB0013')
ON CONFLICT (name) DO NOTHING;

-- ---------------------------------------------------------------------------
-- 5. Tags
-- ---------------------------------------------------------------------------
INSERT INTO public.tags (id, name, color)
VALUES
  ('40000000-0000-0000-0000-000000000001', 'api', '#CCFBF1'),
  ('40000000-0000-0000-0000-000000000002', 'q4-launch', '#FFDBCD'),
  ('40000000-0000-0000-0000-000000000003', 'security', '#FEE2E2'),
  ('40000000-0000-0000-0000-000000000004', 'a11y', '#DCFCE7'),
  ('40000000-0000-0000-0000-000000000005', 'frontend', '#E3E2E6'),
  ('40000000-0000-0000-0000-000000000006', 'devops', '#FEF3C7'),
  ('40000000-0000-0000-0000-000000000007', 'ops', '#EFEDF1')
ON CONFLICT (name) DO NOTHING;

-- ---------------------------------------------------------------------------
-- 6. Demo Auth Users + 8 Profiles
-- Default demo password for all seeded users: cadencesDemo123!
-- ---------------------------------------------------------------------------
DO $$
DECLARE
  pw_hash text;
  u1 uuid := '50000000-0000-0000-0000-000000000001'; -- Maya Lin (Admin)
  u2 uuid := '50000000-0000-0000-0000-000000000002'; -- Daniel Okafor (Team Lead)
  u3 uuid := '50000000-0000-0000-0000-000000000003'; -- Claire Dubois (Manager)
  u4 uuid := '50000000-0000-0000-0000-000000000004'; -- Rafael Morales (Member)
  u5 uuid := '50000000-0000-0000-0000-000000000005'; -- Priya Nair (Team Lead)
  u6 uuid := '50000000-0000-0000-0000-000000000006'; -- Thomas Lindqvist (Member)
  u7 uuid := '50000000-0000-0000-0000-000000000007'; -- Hannah Kim (Member)
  u8 uuid := '50000000-0000-0000-0000-000000000008'; -- Lucas Vance (Viewer)
BEGIN
  SET LOCAL search_path = public, extensions, auth;
  pw_hash := crypt('cadencesDemo123!', gen_salt('bf'));
  INSERT INTO auth.users (
    instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
    confirmation_token, recovery_token, email_change, email_change_token_new
  ) VALUES
    ('00000000-0000-0000-0000-000000000000', u1, 'authenticated', 'authenticated', 'maya@cadences.io', pw_hash, now(), '{"provider":"email","providers":["email"]}'::jsonb, '{"full_name":"Maya Lin","role_slug":"admin"}'::jsonb, now(), now(), '', '', '', ''),
    ('00000000-0000-0000-0000-000000000000', u2, 'authenticated', 'authenticated', 'daniel@cadences.io', pw_hash, now(), '{"provider":"email","providers":["email"]}'::jsonb, '{"full_name":"Daniel Okafor","role_slug":"team_lead"}'::jsonb, now(), now(), '', '', '', ''),
    ('00000000-0000-0000-0000-000000000000', u3, 'authenticated', 'authenticated', 'claire@cadences.io', pw_hash, now(), '{"provider":"email","providers":["email"]}'::jsonb, '{"full_name":"Claire Dubois","role_slug":"manager"}'::jsonb, now(), now(), '', '', '', ''),
    ('00000000-0000-0000-0000-000000000000', u4, 'authenticated', 'authenticated', 'rafael@cadences.io', pw_hash, now(), '{"provider":"email","providers":["email"]}'::jsonb, '{"full_name":"Rafael Morales","role_slug":"member"}'::jsonb, now(), now(), '', '', '', ''),
    ('00000000-0000-0000-0000-000000000000', u5, 'authenticated', 'authenticated', 'priya@cadences.io', pw_hash, now(), '{"provider":"email","providers":["email"]}'::jsonb, '{"full_name":"Priya Nair","role_slug":"team_lead"}'::jsonb, now(), now(), '', '', '', ''),
    ('00000000-0000-0000-0000-000000000000', u6, 'authenticated', 'authenticated', 'thomas@cadences.io', pw_hash, now(), '{"provider":"email","providers":["email"]}'::jsonb, '{"full_name":"Thomas Lindqvist","role_slug":"member"}'::jsonb, now(), now(), '', '', '', ''),
    ('00000000-0000-0000-0000-000000000000', u7, 'authenticated', 'authenticated', 'hannah@cadences.io', pw_hash, now(), '{"provider":"email","providers":["email"]}'::jsonb, '{"full_name":"Hannah Kim","role_slug":"member"}'::jsonb, now(), now(), '', '', '', ''),
    ('00000000-0000-0000-0000-000000000000', u8, 'authenticated', 'authenticated', 'lucas@cadences.io', pw_hash, now(), '{"provider":"email","providers":["email"]}'::jsonb, '{"full_name":"Lucas Vance","role_slug":"viewer"}'::jsonb, now(), now(), '', '', '', '')
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO auth.identities (id, user_id, identity_data, provider, provider_id, last_sign_in_at, created_at, updated_at)
  SELECT gen_random_uuid(), id, jsonb_build_object('sub', id::text, 'email', email), 'email', id::text, now(), now(), now()
  FROM auth.users
  WHERE id IN (u1, u2, u3, u4, u5, u6, u7, u8)
  ON CONFLICT DO NOTHING;

  -- Enrich profiles
  UPDATE public.profiles SET department = 'Engineering', phone = '+1 (415) 555-0101', joined_on = '2023-03-14', role_id = '10000000-0000-0000-0000-000000000001' WHERE id = u1;
  UPDATE public.profiles SET department = 'Platform', phone = '+1 (415) 555-0118', joined_on = '2023-07-02', role_id = '10000000-0000-0000-0000-000000000003', manager_id = u1 WHERE id = u2;
  UPDATE public.profiles SET department = 'Design', phone = '+1 (415) 555-0124', joined_on = '2024-01-15', role_id = '10000000-0000-0000-0000-000000000002', manager_id = u1 WHERE id = u3;
  UPDATE public.profiles SET department = 'Frontend', phone = '+1 (415) 555-0139', joined_on = '2024-05-20', role_id = '10000000-0000-0000-0000-000000000004', manager_id = u3 WHERE id = u4;
  UPDATE public.profiles SET department = 'Security', phone = '+1 (415) 555-0147', joined_on = '2023-11-08', role_id = '10000000-0000-0000-0000-000000000003', manager_id = u1 WHERE id = u5;
  UPDATE public.profiles SET department = 'DevOps', phone = '+1 (415) 555-0155', joined_on = '2024-02-12', role_id = '10000000-0000-0000-0000-000000000004', manager_id = u2 WHERE id = u6;
  UPDATE public.profiles SET department = 'People Ops', phone = '+1 (415) 555-0163', joined_on = '2024-08-01', role_id = '10000000-0000-0000-0000-000000000004', manager_id = u3 WHERE id = u7;
  UPDATE public.profiles SET department = 'Operations', phone = '+1 (415) 555-0170', joined_on = '2022-09-19', role_id = '10000000-0000-0000-0000-000000000005', manager_id = u1 WHERE id = u8;

  -- User-specific responsibilities
  INSERT INTO public.responsibilities (id, title, description, user_id) VALUES
    ('21000000-0000-0000-0000-000000000001', 'API Reliability & SLAs', 'Keep production API uptime above 99.95%.', u2),
    ('21000000-0000-0000-0000-000000000002', 'OTgrip Tasks Design System governance', 'Maintain design tokens and UI quality bar.', u3),
    ('21000000-0000-0000-0000-000000000003', 'Frontend accessibility & keyboard nav', 'Ensure WCAG AA compliance across views.', u4),
    ('21000000-0000-0000-0000-000000000004', 'SOC2 Type II compliance audits', 'Coordinate quarterly access reviews.', u5),
    ('21000000-0000-0000-0000-000000000005', 'Cloud reliability & Kubernetes autoscaling', 'Manage cluster capacity and backups.', u6),
    ('21000000-0000-0000-0000-000000000006', 'Employee onboarding & IT checklists', 'Coordinate new hire provisioning.', u7)
  ON CONFLICT (id) DO NOTHING;

  -- ---------------------------------------------------------------------------
  -- 7. 25 Realistic Tasks across all 5 statuses and deadline states
  -- ---------------------------------------------------------------------------
  INSERT INTO public.tasks (id, task_key, title, description, priority, status, progress, start_date, due_date, completed_at, estimated_hours, project_id, responsibility_id, created_by, reviewer_id) VALUES
    ('60000000-0000-0000-0000-000000000101', 'CAD-101', 'Finalize Q4 API rate-limiting spec', 'Define Redis token-bucket thresholds and partner migration headers before GA.', 'urgent', 'in_progress', 67, CURRENT_DATE - 8, CURRENT_DATE - 3, NULL, 12, '30000000-0000-0000-0000-000000000001', '21000000-0000-0000-0000-000000000001', u1, u5),
    ('60000000-0000-0000-0000-000000000102', 'CAD-102', 'Audit SOC2 production access logs', 'Quarterly review of IAM roles and break-glass credentials.', 'urgent', 'blocked', 50, CURRENT_DATE - 10, CURRENT_DATE - 2, NULL, 8, '30000000-0000-0000-0000-000000000003', '21000000-0000-0000-0000-000000000004', u1, u1),
    ('60000000-0000-0000-0000-000000000103', 'CAD-103', 'Ship Kanban drag-and-drop keyboard support', 'Ensure WCAG AA focus rings and arrow-key card movement.', 'high', 'in_progress', 75, CURRENT_DATE - 6, CURRENT_DATE + 1, NULL, 10, '30000000-0000-0000-0000-000000000002', '21000000-0000-0000-0000-000000000003', u3, u3),
    ('60000000-0000-0000-0000-000000000104', 'CAD-104', 'Design empty states for Team & Roles views', 'Create calm, actionable empty-state guidance and copy.', 'medium', 'in_review', 50, CURRENT_DATE - 7, CURRENT_DATE + 2, NULL, 6, '30000000-0000-0000-0000-000000000002', '21000000-0000-0000-0000-000000000002', u3, u1),
    ('60000000-0000-0000-0000-000000000105', 'CAD-105', 'Migrate billing webhooks to v2 endpoint', 'Switch Stripe invoice events to idempotent worker queue.', 'high', 'in_progress', 50, CURRENT_DATE - 5, CURRENT_DATE - 1, NULL, 14, '30000000-0000-0000-0000-000000000001', '21000000-0000-0000-0000-000000000001', u1, u2),
    ('60000000-0000-0000-0000-000000000106', 'CAD-106', 'Update December onboarding IT checklist', 'Add hardware shipping tracker and SSO provisioning steps.', 'medium', 'todo', 0, CURRENT_DATE - 1, CURRENT_DATE + 3, NULL, 4, '30000000-0000-0000-0000-000000000003', '21000000-0000-0000-0000-000000000006', u1, u3),
    ('60000000-0000-0000-0000-000000000107', 'CAD-107', 'Configure staging Kubernetes autoscaler', 'Tune HPA CPU/memory targets for load-test spike.', 'high', 'in_progress', 60, CURRENT_DATE - 4, CURRENT_DATE + 2, NULL, 8, '30000000-0000-0000-0000-000000000003', '21000000-0000-0000-0000-000000000005', u2, u2),
    ('60000000-0000-0000-0000-000000000108', 'CAD-108', 'Publish Q4 release notes draft', 'Summarize new workload capacity bars and timer features.', 'low', 'todo', 20, CURRENT_DATE - 2, CURRENT_DATE + 7, NULL, 3, '30000000-0000-0000-0000-000000000002', NULL, u3, u1),
    ('60000000-0000-0000-0000-000000000109', 'CAD-109', 'Resolve SSO SAML assertion clock skew', 'Increase tolerance window to 120s for EU identity providers.', 'urgent', 'in_review', 85, CURRENT_DATE - 3, CURRENT_DATE + 1, NULL, 5, '30000000-0000-0000-0000-000000000003', '21000000-0000-0000-0000-000000000004', u5, u2),
    ('60000000-0000-0000-0000-000000000110', 'CAD-110', 'Optimize dashboard SQL aggregation query', 'Add composite index on tasks(status, due_date).', 'high', 'done', 100, CURRENT_DATE - 10, CURRENT_DATE - 4, now() - interval '4 days', 6, '30000000-0000-0000-0000-000000000001', NULL, u2, u1),
    ('60000000-0000-0000-0000-000000000111', 'CAD-111', 'Conduct Q4 design token contrast audit', 'Verify WCAG AA across all light and dark semantic badges.', 'medium', 'done', 100, CURRENT_DATE - 9, CURRENT_DATE - 3, now() - interval '3 days', 4, '30000000-0000-0000-0000-000000000002', '21000000-0000-0000-0000-000000000002', u3, u1),
    ('60000000-0000-0000-0000-000000000112', 'CAD-112', 'Set up automated DB snapshot verification', 'Weekly restore test into isolated ephemeral environment.', 'medium', 'in_progress', 45, CURRENT_DATE - 5, CURRENT_DATE + 6, NULL, 10, '30000000-0000-0000-0000-000000000003', '21000000-0000-0000-0000-000000000005', u2, u2),
    ('60000000-0000-0000-0000-000000000113', 'CAD-113', 'Refactor task filter query string sync', 'Persist assignee, priority, and status filters in URL.', 'low', 'todo', 0, CURRENT_DATE, CURRENT_DATE + 9, NULL, 4, '30000000-0000-0000-0000-000000000002', '21000000-0000-0000-0000-000000000003', u3, u4),
    ('60000000-0000-0000-0000-000000000114', 'CAD-114', 'Prepare annual vendor security questionnaire', 'Complete CAIQ v4 responses for enterprise prospects.', 'high', 'in_progress', 55, CURRENT_DATE - 7, CURRENT_DATE + 4, NULL, 12, '30000000-0000-0000-0000-000000000003', '21000000-0000-0000-0000-000000000004', u1, u5),
    ('60000000-0000-0000-0000-000000000115', 'CAD-115', 'Finalize Q1 engineering hiring rubric', 'Align staff and senior interview scorecards across squads.', 'medium', 'in_review', 80, CURRENT_DATE - 8, CURRENT_DATE + 3, NULL, 6, '30000000-0000-0000-0000-000000000003', NULL, u1, u3),
    ('60000000-0000-0000-0000-000000000116', 'CAD-116', 'Build CSV export for workload report', 'Include active task count, overdue count, and logged hours.', 'low', 'todo', 10, CURRENT_DATE - 1, CURRENT_DATE + 11, NULL, 5, '30000000-0000-0000-0000-000000000002', NULL, u3, u2),
    ('60000000-0000-0000-0000-000000000117', 'CAD-117', 'Patch Node 20 base container CVE', 'Rebuild production worker images and roll out via canary.', 'urgent', 'done', 100, CURRENT_DATE - 6, CURRENT_DATE - 4, now() - interval '4 days', 3, '30000000-0000-0000-0000-000000000003', '21000000-0000-0000-0000-000000000005', u2, u5),
    ('60000000-0000-0000-0000-000000000118', 'CAD-118', 'Review mobile responsive drawer breakpoints', 'Test task detail drawer on 375px and 768px viewports.', 'medium', 'in_progress', 70, CURRENT_DATE - 4, CURRENT_DATE + 3, NULL, 4, '30000000-0000-0000-0000-000000000002', '21000000-0000-0000-0000-000000000002', u3, u3),
    ('60000000-0000-0000-0000-000000000119', 'CAD-119', 'Coordinate year-end office closure schedule', 'Publish support rotation and on-call escalation tree.', 'low', 'done', 100, CURRENT_DATE - 14, CURRENT_DATE - 5, now() - interval '6 days', 2, '30000000-0000-0000-0000-000000000003', '21000000-0000-0000-0000-000000000006', u1, u3),
    ('60000000-0000-0000-0000-000000000120', 'CAD-120', 'Integrate Slack deadline reminder webhook', 'Send morning digest for tasks due within 48 hours.', 'medium', 'blocked', 25, CURRENT_DATE - 5, CURRENT_DATE + 5, NULL, 8, '30000000-0000-0000-0000-000000000001', NULL, u2, u1),
    ('60000000-0000-0000-0000-000000000121', 'CAD-121', 'Benchmark dark mode chart contrast', 'Verify status bar colors against #101114 carbon surface.', 'low', 'done', 100, CURRENT_DATE - 8, CURRENT_DATE - 4, now() - interval '4 days', 2, '30000000-0000-0000-0000-000000000002', '21000000-0000-0000-0000-000000000002', u3, u3),
    ('60000000-0000-0000-0000-000000000122', 'CAD-122', 'Validate SQL migration rollback script', 'Test down-migration script on staging replica.', 'high', 'in_progress', 55, CURRENT_DATE - 3, CURRENT_DATE + 2, NULL, 5, '30000000-0000-0000-0000-000000000001', '21000000-0000-0000-0000-000000000001', u2, u1),
    ('60000000-0000-0000-0000-000000000123', 'CAD-123', 'Update API key rotation documentation', 'Add CLI examples for zero-downtime key rollover.', 'low', 'todo', 0, CURRENT_DATE, CURRENT_DATE + 13, NULL, 3, '30000000-0000-0000-0000-000000000003', NULL, u5, u2),
    ('60000000-0000-0000-0000-000000000124', 'CAD-124', 'Approve Q4 infrastructure budget variance', 'Review GPU & Redis cluster spend with Finance.', 'medium', 'in_review', 90, CURRENT_DATE - 6, CURRENT_DATE + 1, NULL, 3, '30000000-0000-0000-0000-000000000001', NULL, u1, u1),
    ('60000000-0000-0000-0000-000000000125', 'CAD-125', 'Archive legacy v1 webhook endpoints', 'Confirm zero active traffic for 14 days before removal.', 'low', 'done', 100, CURRENT_DATE - 19, CURRENT_DATE - 7, now() - interval '8 days', 4, '30000000-0000-0000-0000-000000000001', '21000000-0000-0000-0000-000000000001', u2, u1)
  ON CONFLICT (id) DO NOTHING;

  -- Advance sequence past CAD-125 so new tasks start at CAD-126
  PERFORM setval('public.task_key_seq', 125, true);

  -- ---------------------------------------------------------------------------
  -- 8. Task Assignees (Daniel Okafor intentionally at 5 active tasks = overloaded indicator)
  -- ---------------------------------------------------------------------------
  INSERT INTO public.task_assignees (task_id, user_id) VALUES
    ('60000000-0000-0000-0000-000000000101', u2),
    ('60000000-0000-0000-0000-000000000101', u6),
    ('60000000-0000-0000-0000-000000000102', u5),
    ('60000000-0000-0000-0000-000000000103', u4),
    ('60000000-0000-0000-0000-000000000104', u3),
    ('60000000-0000-0000-0000-000000000105', u2),
    ('60000000-0000-0000-0000-000000000105', u4),
    ('60000000-0000-0000-0000-000000000106', u7),
    ('60000000-0000-0000-0000-000000000107', u6),
    ('60000000-0000-0000-0000-000000000108', u3),
    ('60000000-0000-0000-0000-000000000108', u7),
    ('60000000-0000-0000-0000-000000000109', u5),
    ('60000000-0000-0000-0000-000000000109', u2),
    ('60000000-0000-0000-0000-000000000110', u2),
    ('60000000-0000-0000-0000-000000000111', u3),
    ('60000000-0000-0000-0000-000000000112', u6),
    ('60000000-0000-0000-0000-000000000113', u4),
    ('60000000-0000-0000-0000-000000000114', u5),
    ('60000000-0000-0000-0000-000000000115', u1),
    ('60000000-0000-0000-0000-000000000115', u7),
    ('60000000-0000-0000-0000-000000000116', u4),
    ('60000000-0000-0000-0000-000000000117', u6),
    ('60000000-0000-0000-0000-000000000118', u3),
    ('60000000-0000-0000-0000-000000000118', u4),
    ('60000000-0000-0000-0000-000000000119', u7),
    ('60000000-0000-0000-0000-000000000120', u2),
    ('60000000-0000-0000-0000-000000000121', u3),
    ('60000000-0000-0000-0000-000000000122', u2),
    ('60000000-0000-0000-0000-000000000123', u5),
    ('60000000-0000-0000-0000-000000000124', u1),
    ('60000000-0000-0000-0000-000000000125', u2)
  ON CONFLICT DO NOTHING;

  -- ---------------------------------------------------------------------------
  -- 9. Task Tags
  -- ---------------------------------------------------------------------------
  INSERT INTO public.task_tags (task_id, tag_id) VALUES
    ('60000000-0000-0000-0000-000000000101', '40000000-0000-0000-0000-000000000001'),
    ('60000000-0000-0000-0000-000000000101', '40000000-0000-0000-0000-000000000002'),
    ('60000000-0000-0000-0000-000000000102', '40000000-0000-0000-0000-000000000003'),
    ('60000000-0000-0000-0000-000000000103', '40000000-0000-0000-0000-000000000004'),
    ('60000000-0000-0000-0000-000000000103', '40000000-0000-0000-0000-000000000005'),
    ('60000000-0000-0000-0000-000000000106', '40000000-0000-0000-0000-000000000007'),
    ('60000000-0000-0000-0000-000000000107', '40000000-0000-0000-0000-000000000006')
  ON CONFLICT DO NOTHING;

  -- ---------------------------------------------------------------------------
  -- 10. Subtasks
  -- ---------------------------------------------------------------------------
  INSERT INTO public.subtasks (id, task_id, title, is_done, position) VALUES
    ('70000000-0000-0000-0000-000000000001', '60000000-0000-0000-0000-000000000101', 'Benchmark Redis cluster latency under 12k req/s', true, 1),
    ('70000000-0000-0000-0000-000000000002', '60000000-0000-0000-0000-000000000101', 'Draft partner migration header guide', true, 2),
    ('70000000-0000-0000-0000-000000000003', '60000000-0000-0000-0000-000000000101', 'Complete security sign-off with Priya Nair', false, 3),
    ('70000000-0000-0000-0000-000000000004', '60000000-0000-0000-0000-000000000102', 'Export AWS CloudTrail logs', true, 1),
    ('70000000-0000-0000-0000-000000000005', '60000000-0000-0000-0000-000000000102', 'Verify contractor offboarding in Okta', false, 2),
    ('70000000-0000-0000-0000-000000000006', '60000000-0000-0000-0000-000000000103', 'Implement ARIA live announcements', true, 1),
    ('70000000-0000-0000-0000-000000000007', '60000000-0000-0000-0000-000000000103', 'Add focus-visible outlines', true, 2),
    ('70000000-0000-0000-0000-000000000008', '60000000-0000-0000-0000-000000000103', 'QA in Safari & Firefox', true, 3),
    ('70000000-0000-0000-0000-000000000009', '60000000-0000-0000-0000-000000000103', 'Merge keyboard drag PR', false, 4),
    ('70000000-0000-0000-0000-000000000010', '60000000-0000-0000-0000-000000000104', 'Draft empty state copy variants', true, 1),
    ('70000000-0000-0000-0000-000000000011', '60000000-0000-0000-0000-000000000104', 'Final design review with Maya', false, 2),
    ('70000000-0000-0000-0000-000000000012', '60000000-0000-0000-0000-000000000105', 'Deploy staging webhook listener', true, 1),
    ('70000000-0000-0000-0000-000000000013', '60000000-0000-0000-0000-000000000105', 'Replay failed test invoice events', false, 2)
  ON CONFLICT (id) DO NOTHING;

  -- ---------------------------------------------------------------------------
  -- 11. Comments
  -- ---------------------------------------------------------------------------
  INSERT INTO public.comments (id, task_id, user_id, body, created_at) VALUES
    ('80000000-0000-0000-0000-000000000001', '60000000-0000-0000-0000-000000000101', u2, 'Benchmarks look solid at 12k req/s with p99 under 4ms.', now() - interval '2 hours'),
    ('80000000-0000-0000-0000-000000000002', '60000000-0000-0000-0000-000000000101', u5, 'Reviewing the burst-limit fallback behavior this afternoon.', now() - interval '45 minutes'),
    ('80000000-0000-0000-0000-000000000003', '60000000-0000-0000-0000-000000000102', u5, 'Waiting on Okta export from IT.', now() - interval '5 hours'),
    ('80000000-0000-0000-0000-000000000004', '60000000-0000-0000-0000-000000000104', u3, 'Updated empty-state cards to match OTgrip Tasks surface tokens.', now() - interval '3 hours')
  ON CONFLICT (id) DO NOTHING;

  -- ---------------------------------------------------------------------------
  -- 12. Time Entries
  -- ---------------------------------------------------------------------------
  INSERT INTO public.time_entries (id, task_id, user_id, started_at, ended_at, notes) VALUES
    ('90000000-0000-0000-0000-000000000001', '60000000-0000-0000-0000-000000000101', u2, now() - interval '12 hours', now() - interval '2 hours 30 minutes', 'Redis benchmark & spec'),
    ('90000000-0000-0000-0000-000000000002', '60000000-0000-0000-0000-000000000102', u5, now() - interval '1 day', now() - interval '20 hours', 'CloudTrail log review'),
    ('90000000-0000-0000-0000-000000000003', '60000000-0000-0000-0000-000000000103', u4, now() - interval '2 days', now() - interval '1 day 16 hours 30 minutes', 'ARIA & focus rings'),
    ('90000000-0000-0000-0000-000000000004', '60000000-0000-0000-0000-000000000104', u3, now() - interval '1 day', now() - interval '18 hours 30 minutes', 'Empty state design pass'),
    ('90000000-0000-0000-0000-000000000005', '60000000-0000-0000-0000-000000000105', u2, now() - interval '3 days', now() - interval '2 days 16 hours', 'Webhook v2 worker')
  ON CONFLICT (id) DO NOTHING;

  -- Generate initial deadline notifications
  PERFORM public.generate_deadline_notifications();
END $$;

-- Migration 0005: Event logging tables, access rules, and private storage.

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


-- Task grouping migration (kept aligned with migrations/0006_task_grouping.sql).
-- Task grouping: supertasks contain existing tasks without replacing them.

ALTER TABLE public.tasks
  ADD COLUMN IF NOT EXISTS is_group boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS parent_task_id uuid
    REFERENCES public.tasks(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_tasks_parent_task_id
  ON public.tasks(parent_task_id)
  WHERE parent_task_id IS NOT NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.tasks'::regclass
      AND conname = 'tasks_group_not_self_check'
  ) THEN
    ALTER TABLE public.tasks
      ADD CONSTRAINT tasks_group_not_self_check
      CHECK (parent_task_id IS NULL OR parent_task_id <> id);
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.validate_task_group_membership()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  parent_is_group boolean;
  parent_parent_id uuid;
  parent_archived boolean;
  task_table_owner text;
BEGIN
  SELECT pg_get_userbyid(relowner) INTO task_table_owner
  FROM pg_class WHERE oid = 'public.tasks'::regclass;

  IF TG_OP = 'INSERT' AND NEW.is_group AND current_user <> task_table_owner THEN
    RAISE EXCEPTION 'Create supertasks through the task grouping action.';
  END IF;

  IF TG_OP = 'UPDATE' THEN
    IF current_user <> task_table_owner
      AND (
        NEW.is_group IS DISTINCT FROM OLD.is_group
        OR NEW.parent_task_id IS DISTINCT FROM OLD.parent_task_id
      )
    THEN
      RAISE EXCEPTION 'Change task groups through the task grouping actions.';
    END IF;
  END IF;

  IF NEW.is_group AND NEW.parent_task_id IS NOT NULL THEN
    RAISE EXCEPTION 'A supertask cannot itself belong to another supertask.';
  END IF;

  IF NEW.parent_task_id IS NOT NULL THEN
    IF NEW.parent_task_id = NEW.id THEN
      RAISE EXCEPTION 'A task cannot be grouped inside itself.';
    END IF;

    SELECT is_group, parent_task_id, archived
      INTO parent_is_group, parent_parent_id, parent_archived
    FROM public.tasks
    WHERE id = NEW.parent_task_id;

    IF NOT FOUND OR NOT parent_is_group OR parent_parent_id IS NOT NULL OR parent_archived THEN
      RAISE EXCEPTION 'Tasks can only be added to a top-level supertask.';
    END IF;

    IF NEW.is_group THEN
      RAISE EXCEPTION 'Nested supertasks are not supported.';
    END IF;
  END IF;

  IF TG_OP = 'UPDATE' THEN
    IF OLD.is_group
      AND NOT NEW.is_group
      AND EXISTS (SELECT 1 FROM public.tasks WHERE parent_task_id = OLD.id)
    THEN
      RAISE EXCEPTION 'Remove the group members before changing this task into a regular task.';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS tasks_validate_group_membership ON public.tasks;
CREATE TRIGGER tasks_validate_group_membership
BEFORE INSERT OR UPDATE ON public.tasks
FOR EACH ROW EXECUTE FUNCTION public.validate_task_group_membership();

CREATE OR REPLACE FUNCTION public.is_task_group_participant(
  target_group_id uuid,
  target_user_id uuid
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.tasks g
    WHERE g.id = target_group_id
      AND g.is_group
      AND (
        g.created_by = target_user_id
        OR EXISTS (
          SELECT 1
          FROM public.tasks child
          WHERE child.parent_task_id = g.id
            AND (
              child.created_by = target_user_id
              OR child.reviewer_id = target_user_id
              OR EXISTS (
                SELECT 1 FROM public.task_assignees a
                WHERE a.task_id = child.id AND a.user_id = target_user_id
              )
            )
        )
      )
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
            OR EXISTS (
              SELECT 1 FROM public.task_assignees ta
              WHERE ta.task_id = t.id
                AND (ta.user_id = auth.uid() OR public.is_team_member(ta.user_id))
            )
            OR public.is_team_member(t.created_by)
            OR (t.parent_task_id IS NOT NULL AND public.is_task_group_participant(t.parent_task_id, auth.uid()))
            OR (t.is_group AND public.is_task_group_participant(t.id, auth.uid()))
          )
      )
      OR NOT EXISTS (
        SELECT 1 FROM public.task_assignees ta WHERE ta.task_id = target_task_id
      )
    )
    ELSE EXISTS (
      SELECT 1 FROM public.tasks t
      WHERE t.id = target_task_id
        AND (
          t.created_by = auth.uid()
          OR t.reviewer_id = auth.uid()
          OR EXISTS (
            SELECT 1 FROM public.task_assignees ta
            WHERE ta.task_id = t.id AND ta.user_id = auth.uid()
          )
          OR (t.parent_task_id IS NOT NULL AND public.is_task_group_participant(t.parent_task_id, auth.uid()))
          OR (t.is_group AND public.is_task_group_participant(t.id, auth.uid()))
        )
    )
  END;
$$;

CREATE OR REPLACE FUNCTION public.create_task_group(
  group_title text,
  group_description text,
  member_task_ids uuid[]
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  new_group_id uuid;
  member_count integer;
BEGIN
  IF auth.uid() IS NULL OR public.current_user_role() = 'viewer'::public.app_role THEN
    RAISE EXCEPTION 'You do not have permission to create a supertask.';
  END IF;

  IF char_length(btrim(group_title)) < 2 OR char_length(btrim(group_title)) > 180 THEN
    RAISE EXCEPTION 'Supertask title must be between 2 and 180 characters.';
  END IF;

  SELECT count(DISTINCT id) INTO member_count
  FROM unnest(COALESCE(member_task_ids, ARRAY[]::uuid[])) AS input_ids(id);

  IF member_count < 2 OR member_count <> cardinality(member_task_ids) THEN
    RAISE EXCEPTION 'Choose at least two different tasks to group.';
  END IF;

  PERFORM 1 FROM public.tasks
  WHERE id = ANY(member_task_ids)
  FOR UPDATE;

  IF (SELECT count(*) FROM public.tasks WHERE id = ANY(member_task_ids)) <> member_count
    OR EXISTS (
      SELECT 1 FROM public.tasks t
      WHERE t.id = ANY(member_task_ids)
        AND (
          t.archived
          OR t.is_group
          OR t.parent_task_id IS NOT NULL
          OR NOT public.can_edit_task(t.id)
        )
    )
  THEN
    RAISE EXCEPTION 'One or more tasks cannot be grouped. Check access, archive state, and existing groups.';
  END IF;

  INSERT INTO public.tasks (title, description, is_group, created_by)
  VALUES (btrim(group_title), NULLIF(btrim(group_description), ''), true, auth.uid())
  RETURNING id INTO new_group_id;

  UPDATE public.tasks SET parent_task_id = new_group_id
  WHERE id = ANY(member_task_ids);

  INSERT INTO public.activity_logs (task_id, user_id, action, to_value)
  SELECT id, auth.uid(), 'added to supertask', btrim(group_title)
  FROM public.tasks WHERE id = ANY(member_task_ids);

  RETURN new_group_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.add_task_group_member(
  target_group_id uuid,
  member_task_id uuid
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  group_title text;
BEGIN
  IF auth.uid() IS NULL OR public.current_user_role() = 'viewer'::public.app_role THEN
    RAISE EXCEPTION 'You do not have permission to update this supertask.';
  END IF;

  SELECT title INTO group_title
  FROM public.tasks
  WHERE id = target_group_id AND is_group AND NOT archived
  FOR UPDATE;
  IF NOT FOUND OR NOT public.can_edit_task(target_group_id) THEN
    RAISE EXCEPTION 'Supertask not found or access denied.';
  END IF;

  PERFORM 1 FROM public.tasks WHERE id = member_task_id FOR UPDATE;
  IF NOT FOUND OR NOT public.can_edit_task(member_task_id) THEN
    RAISE EXCEPTION 'Task not found or access denied.';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.tasks
    WHERE id = member_task_id
      AND (archived OR is_group OR parent_task_id IS NOT NULL)
  ) THEN
    RAISE EXCEPTION 'Only active, ungrouped tasks can be added.';
  END IF;

  UPDATE public.tasks SET parent_task_id = target_group_id WHERE id = member_task_id;
  INSERT INTO public.activity_logs (task_id, user_id, action, to_value)
  VALUES (member_task_id, auth.uid(), 'added to supertask', group_title);
END;
$$;

CREATE OR REPLACE FUNCTION public.remove_task_group_member(
  target_group_id uuid,
  member_task_id uuid
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  group_title text;
  remaining_count integer;
BEGIN
  IF auth.uid() IS NULL OR public.current_user_role() = 'viewer'::public.app_role THEN
    RAISE EXCEPTION 'You do not have permission to update this supertask.';
  END IF;

  SELECT title INTO group_title
  FROM public.tasks
  WHERE id = target_group_id AND is_group
  FOR UPDATE;
  IF NOT FOUND OR NOT public.can_edit_task(target_group_id) THEN
    RAISE EXCEPTION 'Supertask not found or access denied.';
  END IF;

  IF NOT public.can_edit_task(member_task_id) OR NOT EXISTS (
    SELECT 1 FROM public.tasks WHERE id = member_task_id AND parent_task_id = target_group_id
  ) THEN
    RAISE EXCEPTION 'Task is not a member of this supertask or access is denied.';
  END IF;

  UPDATE public.tasks SET parent_task_id = NULL WHERE id = member_task_id;
  INSERT INTO public.activity_logs (task_id, user_id, action, from_value)
  VALUES (member_task_id, auth.uid(), 'removed from supertask', group_title);

  SELECT count(*) INTO remaining_count
  FROM public.tasks WHERE parent_task_id = target_group_id;

  IF remaining_count < 2 THEN
    UPDATE public.tasks
    SET parent_task_id = NULL
    WHERE parent_task_id = target_group_id;
    DELETE FROM public.tasks WHERE id = target_group_id;
    RETURN true;
  END IF;

  RETURN false;
END;
$$;

CREATE OR REPLACE FUNCTION public.archive_task_group(target_group_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL OR public.current_user_role() = 'viewer'::public.app_role THEN
    RAISE EXCEPTION 'You do not have permission to archive this supertask.';
  END IF;
  IF NOT public.can_edit_task(target_group_id) OR NOT EXISTS (
    SELECT 1 FROM public.tasks WHERE id = target_group_id AND is_group AND NOT archived
  ) THEN
    RAISE EXCEPTION 'Supertask not found or access denied.';
  END IF;

  UPDATE public.tasks SET parent_task_id = NULL WHERE parent_task_id = target_group_id;
  UPDATE public.tasks SET archived = true WHERE id = target_group_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.move_task_group_status(
  target_group_id uuid,
  next_status public.task_status
)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  member_count integer;
BEGIN
  IF auth.uid() IS NULL OR public.current_user_role() = 'viewer'::public.app_role THEN
    RAISE EXCEPTION 'You do not have permission to move this supertask.';
  END IF;

  PERFORM 1 FROM public.tasks
  WHERE id = target_group_id AND is_group AND NOT archived
  FOR UPDATE;
  IF NOT FOUND OR NOT public.can_edit_task(target_group_id) THEN
    RAISE EXCEPTION 'Supertask not found or access denied.';
  END IF;

  SELECT count(*) INTO member_count
  FROM public.tasks
  WHERE parent_task_id = target_group_id;

  IF member_count < 2 OR EXISTS (
    SELECT 1 FROM public.tasks
    WHERE parent_task_id = target_group_id
      AND (archived OR NOT public.can_edit_task(id))
  ) THEN
    RAISE EXCEPTION 'One or more member tasks cannot be moved.';
  END IF;

  UPDATE public.tasks
  SET status = next_status
  WHERE parent_task_id = target_group_id
    AND status IS DISTINCT FROM next_status;

  RETURN member_count;
END;
$$;

REVOKE ALL ON FUNCTION public.validate_task_group_membership() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.is_task_group_participant(uuid, uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.create_task_group(text, text, uuid[]) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.add_task_group_member(uuid, uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.remove_task_group_member(uuid, uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.archive_task_group(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.move_task_group_status(uuid, public.task_status) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_task_group_participant(uuid, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.create_task_group(text, text, uuid[]) TO authenticated;
GRANT EXECUTE ON FUNCTION public.add_task_group_member(uuid, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.remove_task_group_member(uuid, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.archive_task_group(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.move_task_group_status(uuid, public.task_status) TO authenticated;
GRANT EXECUTE ON FUNCTION public.validate_task_group_membership() TO authenticated;

-- Task group status move migration (kept aligned with migrations/0007_move_task_groups.sql).
-- Move a supertask and all its member tasks between workflow columns atomically.

CREATE OR REPLACE FUNCTION public.move_task_group_status(
  target_group_id uuid,
  next_status public.task_status
)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  member_count integer;
BEGIN
  IF auth.uid() IS NULL OR public.current_user_role() = 'viewer'::public.app_role THEN
    RAISE EXCEPTION 'You do not have permission to move this supertask.';
  END IF;

  PERFORM 1 FROM public.tasks
  WHERE id = target_group_id AND is_group AND NOT archived
  FOR UPDATE;
  IF NOT FOUND OR NOT public.can_edit_task(target_group_id) THEN
    RAISE EXCEPTION 'Supertask not found or access denied.';
  END IF;

  SELECT count(*) INTO member_count
  FROM public.tasks
  WHERE parent_task_id = target_group_id;

  IF member_count < 2 OR EXISTS (
    SELECT 1 FROM public.tasks
    WHERE parent_task_id = target_group_id
      AND (archived OR NOT public.can_edit_task(id))
  ) THEN
    RAISE EXCEPTION 'One or more member tasks cannot be moved.';
  END IF;

  UPDATE public.tasks
  SET status = next_status
  WHERE parent_task_id = target_group_id
    AND status IS DISTINCT FROM next_status;

  RETURN member_count;
END;
$$;

REVOKE ALL ON FUNCTION public.move_task_group_status(uuid, public.task_status) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.move_task_group_status(uuid, public.task_status) TO authenticated;

NOTIFY pgrst, 'reload schema';

-- 50 MB attachment size migration (kept aligned with migrations/0008_attachment_size_limit_50mb.sql).
-- Allow task and event attachments up to 50 MiB per file.
UPDATE storage.buckets
SET file_size_limit = 52428800
WHERE id IN ('task-attachments', 'event-attachments');

-- Migration 0009: Private work notes with optional unfinished task links.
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
      SELECT 1 FROM public.tasks t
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
      SELECT 1 FROM public.work_notes n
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
  FOR SELECT TO authenticated USING (owner_id = auth.uid());
DROP POLICY IF EXISTS work_notes_insert_owner ON public.work_notes;
CREATE POLICY work_notes_insert_owner ON public.work_notes
  FOR INSERT TO authenticated WITH CHECK (
    owner_id = auth.uid()
    AND (task_id IS NULL OR public.can_link_open_work_note_task(task_id))
  );
DROP POLICY IF EXISTS work_notes_update_owner ON public.work_notes;
CREATE POLICY work_notes_update_owner ON public.work_notes
  FOR UPDATE TO authenticated USING (owner_id = auth.uid()) WITH CHECK (
    owner_id = auth.uid()
    AND (task_id IS NULL OR public.can_preserve_work_note_task(id, task_id))
  );
DROP POLICY IF EXISTS work_notes_delete_owner ON public.work_notes;
CREATE POLICY work_notes_delete_owner ON public.work_notes
  FOR DELETE TO authenticated USING (owner_id = auth.uid());

NOTIFY pgrst, 'reload schema';


-- Migration 0010: per-member note sharing and private attachments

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


-- Migration 0011: revocable public note links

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


-- Migration 0012: securely reuse active public note links

-- Keep the bearer token encrypted so the owner can reuse an active public link.
ALTER TABLE public.work_note_public_links
  ADD COLUMN IF NOT EXISTS token_ciphertext text;

NOTIFY pgrst, 'reload schema';


-- Migration 0013: revocable public task links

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
