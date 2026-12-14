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
