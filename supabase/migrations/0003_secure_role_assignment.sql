-- Do not accept role assignments from user-editable Auth metadata.
INSERT INTO public.roles (id, name, slug, description, permissions)
VALUES
  ('10000000-0000-0000-0000-000000000001', 'Admin', 'admin', 'Full workspace access across people, roles, tasks, and settings.', '["manage_users","manage_roles","manage_team_tasks","edit_own_tasks","manage_duties","read_only"]'::jsonb),
  ('10000000-0000-0000-0000-000000000002', 'Manager', 'manager', 'Manage people, assignments, and deliverables within their department.', '["manage_team_tasks","edit_own_tasks","manage_duties","read_only"]'::jsonb),
  ('10000000-0000-0000-0000-000000000003', 'Team Lead', 'team_lead', 'Coordinate sprint execution, technical reviews, and task assignments.', '["manage_team_tasks","edit_own_tasks","read_only"]'::jsonb),
  ('10000000-0000-0000-0000-000000000004', 'Member', 'member', 'View assigned tasks and update status, subtasks, comments, and time entries.', '["edit_own_tasks","read_only"]'::jsonb),
  ('10000000-0000-0000-0000-000000000005', 'Viewer', 'viewer', 'Read-only visibility into dashboards, workload, and progress reports.', '["read_only"]'::jsonb)
ON CONFLICT (name) DO NOTHING;

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  default_role_id uuid;
BEGIN
  SELECT id INTO default_role_id
  FROM public.roles
  WHERE slug = 'member'
  LIMIT 1;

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

-- Prevent authenticated users from changing their own role through PostgREST.
-- Only an Admin may assign the Admin role, even when a Manager edits a profile.
CREATE OR REPLACE FUNCTION public.guard_profile_role_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  target_role public.app_role;
BEGIN
  IF NEW.role_id IS NOT DISTINCT FROM OLD.role_id
     OR auth.role() IS DISTINCT FROM 'authenticated' THEN
    RETURN NEW;
  END IF;

  IF OLD.id = auth.uid() AND NOT public.is_admin() THEN
    RAISE EXCEPTION 'Users cannot change their own role.';
  END IF;

  SELECT slug INTO target_role
  FROM public.roles
  WHERE id = NEW.role_id;

  IF target_role = 'admin'::public.app_role AND NOT public.is_admin() THEN
    RAISE EXCEPTION 'Only an Admin can assign the Admin role.';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS guard_profile_role_change ON public.profiles;
CREATE TRIGGER guard_profile_role_change
BEFORE UPDATE OF role_id ON public.profiles
FOR EACH ROW EXECUTE FUNCTION public.guard_profile_role_change();
