import type { AppRole, TaskPriority, TaskStatus, UserStatus } from "./database";

export type PermissionKey =
  | "manage_users"
  | "manage_roles"
  | "manage_team_tasks"
  | "edit_own_tasks"
  | "manage_duties"
  | "read_only";

export interface RoleRecord {
  id: string;
  name: string;
  slug: AppRole;
  description: string | null;
  permissions: PermissionKey[];
  memberCount?: number;
  responsibilities?: ResponsibilityRecord[];
}

export interface ResponsibilityRecord {
  id: string;
  title: string;
  description: string | null;
  role_id: string | null;
  user_id: string | null;
}

export interface ProfileRecord {
  id: string;
  full_name: string;
  email: string;
  avatar_url: string | null;
  department: string | null;
  phone: string | null;
  joined_on: string;
  status: UserStatus;
  role_id: string | null;
  manager_id: string | null;
  capacity_limit: number;
  role?: {
    id: string;
    name: string;
    slug: AppRole;
    permissions: PermissionKey[];
  } | null;
}

export interface ProjectRecord {
  id: string;
  name: string;
  description: string | null;
  color: string;
}

export interface SubtaskRecord {
  id: string;
  task_id: string;
  title: string;
  is_done: boolean;
  position: number;
}

export interface CommentRecord {
  id: string;
  task_id: string;
  user_id: string | null;
  body: string;
  created_at: string;
  author?: {
    id: string;
    full_name: string;
    avatar_url: string | null;
  } | null;
}

export interface ActivityLogRecord {
  id: string;
  task_id: string;
  user_id: string | null;
  action: string;
  from_value: string | null;
  to_value: string | null;
  created_at: string;
  actor?: {
    id: string;
    full_name: string;
    avatar_url: string | null;
  } | null;
}

export type RecentTaskActivity = Pick<
  ActivityLogRecord, "id" | "task_id" | "action" | "to_value" | "created_at" | "actor"
> & { task_key: string };

export interface TimeEntryRecord {
  id: string;
  task_id: string;
  user_id: string;
  started_at: string;
  ended_at: string | null;
  notes: string | null;
}

export interface AttachmentRecord {
  id: string;
  task_id: string;
  user_id: string | null;
  file_name: string;
  file_path: string;
  content_type: string | null;
  size_bytes: number | null;
  created_at: string;
  signedUrl?: string;
}

export interface EventLogAttachmentRecord {
  id: string;
  event_log_id: string;
  uploaded_by: string | null;
  file_name: string;
  file_path: string;
  content_type: string | null;
  size_bytes: number | null;
  created_at: string;
  signedUrl?: string;
}

export interface EventLogTaskRecord {
  id: string;
  task_key: string;
  title: string;
  status: TaskStatus;
}

export interface EventLogRecord {
  id: string;
  title: string;
  event_date: string;
  location: string | null;
  experience: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
  creator?: Pick<ProfileRecord, "id" | "full_name" | "avatar_url"> | null;
  linkedTaskIds: string[];
  linkedTasks: EventLogTaskRecord[];
  attachments: EventLogAttachmentRecord[];
}

export interface WorkNoteRecord {
  id: string;
  owner_id: string;
  title: string | null;
  content: string;
  task_id: string | null;
  created_at: string;
  updated_at: string;
  task?: EventLogTaskRecord | null;
  owner?: Pick<ProfileRecord, "id" | "full_name" | "avatar_url"> | null;
  sharedWith: Pick<ProfileRecord, "id" | "full_name" | "avatar_url">[];
  publicLinkActive: boolean;
  attachments: WorkNoteAttachmentRecord[];
}

export interface WorkNoteAttachmentRecord {
  id: string;
  note_id: string;
  uploaded_by: string;
  file_name: string;
  file_path: string;
  content_type: string;
  size_bytes: number;
  created_at: string;
  signedUrl?: string;
}

export interface TagRecord {
  id: string;
  name: string;
  color: string | null;
}

export interface TaskSummary {
  id: string;
  task_key: string;
  is_group: boolean;
  parent_task_id: string | null;
  parentGroup: Pick<TaskSummary, "id" | "task_key" | "title"> | null;
  title: string;
  priority: TaskPriority;
  status: TaskStatus;
  progress: number;
  start_date: string | null;
  due_date: string | null;
  estimated_hours: number;
  logged_hours: number;
  project_id: string | null;
  archived: boolean;
  created_at: string;
  assignees: ProfileRecord[];
  tags: TagRecord[];
  groupMembers: TaskSummary[];
}

export interface TaskRecord extends TaskSummary {
  description: string | null;
  completed_at: string | null;
  project?: ProjectRecord | null;
  responsibility_id: string | null;
  responsibility?: ResponsibilityRecord | null;
  created_by: string | null;
  creator?: { id: string; full_name: string; avatar_url: string | null } | null;
  reviewer_id: string | null;
  reviewer?: { id: string; full_name: string; avatar_url: string | null } | null;
  updated_at: string;
  subtasks: SubtaskRecord[];
  comments: CommentRecord[];
  activity_logs: ActivityLogRecord[];
  time_entries: TimeEntryRecord[];
  attachments: AttachmentRecord[];
  publicLinkActive?: boolean;
}

export interface NotificationRecord {
  id: string;
  user_id: string;
  type: string;
  message: string;
  task_id: string | null;
  is_read: boolean;
  created_at: string;
  task?: {
    id: string;
    task_key: string;
    title: string;
    due_date: string | null;
    status: TaskStatus;
  } | null;
}

export interface WorkspaceSettingsRecord {
  id: string;
  company_name: string;
  default_capacity: number;
  warn_approaching_hours: number;
  notify_approaching: boolean;
  notify_overdue: boolean;
  notify_overload: boolean;
  updated_at: string;
}
