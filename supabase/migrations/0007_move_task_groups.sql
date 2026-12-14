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
