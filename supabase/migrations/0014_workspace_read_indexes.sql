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
