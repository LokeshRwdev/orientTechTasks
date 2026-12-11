-- cadences Task & Responsibility Hub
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
  company_name text NOT NULL DEFAULT 'cadences Technologies',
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
  meta_role_slug text;
BEGIN
  meta_role_slug := COALESCE(NEW.raw_user_meta_data ->> 'role_slug', 'member');
  SELECT id INTO default_role_id FROM public.roles WHERE slug::text = meta_role_slug LIMIT 1;
  IF default_role_id IS NULL THEN
    SELECT id INTO default_role_id FROM public.roles WHERE slug = 'member' LIMIT 1;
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
    COALESCE(NULLIF(NEW.raw_user_meta_data ->> 'role_id', '')::uuid, default_role_id)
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
