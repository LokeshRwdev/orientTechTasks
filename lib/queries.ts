import { createClient } from "@/lib/supabase/server";
import { calculateLoggedHours } from "@/lib/utils";
import type {
  ActivityLogRecord,
  AttachmentRecord,
  CommentRecord,
  NotificationRecord,
  PermissionKey,
  ProfileRecord,
  ProjectRecord,
  ResponsibilityRecord,
  RoleRecord,
  SubtaskRecord,
  TagRecord,
  TaskRecord,
  TimeEntryRecord,
  WorkspaceSettingsRecord,
} from "@/types/cadences";
import type { AppRole } from "@/types/database";

function pickSingle<T>(val: T | T[] | null | undefined): T | null {
  if (!val) return null;
  return Array.isArray(val) ? (val[0] ?? null) : val;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function mapProfileRow(row: any): ProfileRecord {
  const roleObj = pickSingle(row.role);
  return {
    id: row.id,
    full_name: row.full_name,
    email: row.email,
    avatar_url: row.avatar_url ?? null,
    department: row.department ?? null,
    phone: row.phone ?? null,
    joined_on: row.joined_on,
    status: row.status,
    role_id: row.role_id ?? null,
    manager_id: row.manager_id ?? null,
    capacity_limit: row.capacity_limit ?? 5,
    role: roleObj
      ? {
          id: roleObj.id,
          name: roleObj.name,
          slug: roleObj.slug as AppRole,
          permissions: Array.isArray(roleObj.permissions)
            ? (roleObj.permissions as PermissionKey[])
            : [],
        }
      : null,
  };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function mapTaskRow(
  row: any,
  profilesMap: Map<string, ProfileRecord>,
): TaskRecord {
  const project = pickSingle(row.project) as ProjectRecord | null;
  const responsibility = pickSingle(
    row.responsibility,
  ) as ResponsibilityRecord | null;
  const creatorRaw = pickSingle(row.creator);
  const reviewerRaw = pickSingle(row.reviewer);

  const assignees: ProfileRecord[] = Array.isArray(row.task_assignees)
    ? row.task_assignees
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        .map((ta: any) => profilesMap.get(ta.user_id))
        .filter((p: ProfileRecord | undefined): p is ProfileRecord =>
          Boolean(p),
        )
    : [];

  const tags: TagRecord[] = Array.isArray(row.task_tags)
    ? row.task_tags
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        .map((tt: any) => pickSingle(tt.tag))
        .filter((t: TagRecord | null): t is TagRecord => Boolean(t))
    : [];

  const subtasks: SubtaskRecord[] = Array.isArray(row.subtasks)
    ? [...row.subtasks].sort((a, b) => (a.position ?? 0) - (b.position ?? 0))
    : [];

  const comments: CommentRecord[] = Array.isArray(row.comments)
    ? [...row.comments]
        .sort((a, b) => a.created_at.localeCompare(b.created_at))
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        .map((c: any) => {
          const authorProfile = c.user_id ? profilesMap.get(c.user_id) : null;
          return {
            id: c.id,
            task_id: c.task_id,
            user_id: c.user_id,
            body: c.body,
            created_at: c.created_at,
            author: authorProfile
              ? {
                  id: authorProfile.id,
                  full_name: authorProfile.full_name,
                  avatar_url: authorProfile.avatar_url,
                }
              : null,
          };
        })
    : [];

  const activity_logs: ActivityLogRecord[] = Array.isArray(row.activity_logs)
    ? [...row.activity_logs]
        .sort((a, b) => b.created_at.localeCompare(a.created_at))
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        .map((a: any) => {
          const actorProfile = a.user_id ? profilesMap.get(a.user_id) : null;
          return {
            id: a.id,
            task_id: a.task_id,
            user_id: a.user_id,
            action: a.action,
            from_value: a.from_value,
            to_value: a.to_value,
            created_at: a.created_at,
            actor: actorProfile
              ? {
                  id: actorProfile.id,
                  full_name: actorProfile.full_name,
                  avatar_url: actorProfile.avatar_url,
                }
              : null,
          };
        })
    : [];

  const time_entries: TimeEntryRecord[] = Array.isArray(row.time_entries)
    ? [...row.time_entries].sort((a, b) =>
        b.started_at.localeCompare(a.started_at),
      )
    : [];

  const attachments: AttachmentRecord[] = Array.isArray(row.task_attachments)
    ? [...row.task_attachments].sort((a, b) =>
        b.created_at.localeCompare(a.created_at),
      )
    : [];

  return {
    id: row.id,
    task_key: row.task_key,
    title: row.title,
    description: row.description ?? null,
    priority: row.priority,
    status: row.status,
    progress: row.progress ?? 0,
    start_date: row.start_date ?? null,
    due_date: row.due_date ?? null,
    completed_at: row.completed_at ?? null,
    estimated_hours: Number(row.estimated_hours ?? 0),
    logged_hours: calculateLoggedHours(time_entries),
    project_id: row.project_id ?? null,
    project,
    responsibility_id: row.responsibility_id ?? null,
    responsibility,
    created_by: row.created_by ?? null,
    creator: creatorRaw
      ? {
          id: creatorRaw.id,
          full_name: creatorRaw.full_name,
          avatar_url: creatorRaw.avatar_url ?? null,
        }
      : null,
    reviewer_id: row.reviewer_id ?? null,
    reviewer: reviewerRaw
      ? {
          id: reviewerRaw.id,
          full_name: reviewerRaw.full_name,
          avatar_url: reviewerRaw.avatar_url ?? null,
        }
      : null,
    archived: Boolean(row.archived),
    created_at: row.created_at,
    updated_at: row.updated_at,
    assignees,
    tags,
    subtasks,
    comments,
    activity_logs,
    time_entries,
    attachments,
  };
}

export async function getProfiles(): Promise<ProfileRecord[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("profiles")
    .select(
      `
      id, full_name, email, avatar_url, department, phone, joined_on, status, role_id, manager_id, capacity_limit,
      role:roles(id, name, slug, permissions)
    `,
    )
    .order("full_name", { ascending: true });

  if (error || !data) return [];
  return data.map(mapProfileRow);
}

export async function getProjects(): Promise<ProjectRecord[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("projects")
    .select("id, name, description, color")
    .order("name", { ascending: true });
  return data ?? [];
}

export async function getResponsibilities(): Promise<ResponsibilityRecord[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("responsibilities")
    .select("id, title, description, role_id, user_id")
    .order("created_at", { ascending: true });
  return data ?? [];
}

export async function getRolesWithDetails(): Promise<RoleRecord[]> {
  const supabase = await createClient();
  const [rolesRes, profilesRes, respRes] = await Promise.all([
    supabase
      .from("roles")
      .select("id, name, slug, description, permissions")
      .order("created_at", { ascending: true }),
    supabase.from("profiles").select("id, role_id"),
    supabase
      .from("responsibilities")
      .select("id, title, description, role_id, user_id")
      .not("role_id", "is", null)
      .order("created_at", { ascending: true }),
  ]);

  const profiles = profilesRes.data ?? [];
  const resps = respRes.data ?? [];

  return (rolesRes.data ?? []).map((r) => ({
    id: r.id,
    name: r.name,
    slug: r.slug as AppRole,
    description: r.description ?? null,
    permissions: Array.isArray(r.permissions)
      ? (r.permissions as PermissionKey[])
      : [],
    memberCount: profiles.filter((p) => p.role_id === r.id).length,
    responsibilities: resps.filter((d) => d.role_id === r.id),
  }));
}

export async function getTasks(includeArchived = false): Promise<TaskRecord[]> {
  const supabase = await createClient();
  const profiles = await getProfiles();
  const profilesMap = new Map(profiles.map((p) => [p.id, p]));

  let query = supabase
    .from("tasks")
    .select(
      `
      *,
      project:projects(id, name, description, color),
      responsibility:responsibilities(id, title, description, role_id, user_id),
      creator:profiles!tasks_created_by_fkey(id, full_name, avatar_url),
      reviewer:profiles!tasks_reviewer_id_fkey(id, full_name, avatar_url),
      task_assignees(user_id),
      task_tags(tag:tags(id, name, color)),
      subtasks(id, task_id, title, is_done, position),
      comments(id, task_id, user_id, body, created_at),
      activity_logs(id, task_id, user_id, action, from_value, to_value, created_at),
      time_entries(id, task_id, user_id, started_at, ended_at, notes),
      task_attachments(id, task_id, user_id, file_name, file_path, content_type, size_bytes, created_at)
    `,
    )
    .order("created_at", { ascending: false });

  if (!includeArchived) {
    query = query.eq("archived", false);
  }

  const { data, error } = await query;
  if (error || !data) return [];

  return data.map((row) => mapTaskRow(row, profilesMap));
}

export async function getTaskById(taskId: string): Promise<TaskRecord | null> {
  const supabase = await createClient();
  const profiles = await getProfiles();
  const profilesMap = new Map(profiles.map((p) => [p.id, p]));

  const { data, error } = await supabase
    .from("tasks")
    .select(
      `
      *,
      project:projects(id, name, description, color),
      responsibility:responsibilities(id, title, description, role_id, user_id),
      creator:profiles!tasks_created_by_fkey(id, full_name, avatar_url),
      reviewer:profiles!tasks_reviewer_id_fkey(id, full_name, avatar_url),
      task_assignees(user_id),
      task_tags(tag:tags(id, name, color)),
      subtasks(id, task_id, title, is_done, position),
      comments(id, task_id, user_id, body, created_at),
      activity_logs(id, task_id, user_id, action, from_value, to_value, created_at),
      time_entries(id, task_id, user_id, started_at, ended_at, notes),
      task_attachments(id, task_id, user_id, file_name, file_path, content_type, size_bytes, created_at)
    `,
    )
    .eq("id", taskId)
    .single();

  if (error || !data) return null;

  const task = mapTaskRow(rowOrData(data), profilesMap);

  // Generate short-lived signed URLs for task attachments
  if (task.attachments.length > 0) {
    const withUrls = await Promise.all(
      task.attachments.map(async (att) => {
        const { data: signed } = await supabase.storage
          .from("task-attachments")
          .createSignedUrl(att.file_path, 3600);
        return { ...att, signedUrl: signed?.signedUrl };
      }),
    );
    task.attachments = withUrls;
  }

  return task;
}

function rowOrData<T>(val: T): T {
  return val;
}

export async function getNotifications(
  userId: string,
): Promise<NotificationRecord[]> {
  const supabase = await createClient();
  // Trigger deadline check safely via SECURITY DEFINER function
  await supabase.rpc("generate_deadline_notifications");

  const { data, error } = await supabase
    .from("notifications")
    .select(
      `
      id, user_id, type, message, task_id, is_read, created_at,
      task:tasks(id, task_key, title, due_date, status)
    `,
    )
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(20);

  if (error || !data) return [];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return data.map((n: any) => ({
    ...n,
    task: pickSingle(n.task),
  }));
}

export async function getWorkspaceSettings(): Promise<WorkspaceSettingsRecord | null> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("workspace_settings")
    .select("*")
    .limit(1)
    .single();
  return data ?? null;
}
