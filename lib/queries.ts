import { createClient } from "@/lib/supabase/server";
import { getAttachmentsBucket } from "@/lib/supabase/env";
import { calculateLoggedHours } from "@/lib/utils";
import { cache } from "react";
import type {
  ActivityLogRecord,
  AttachmentRecord,
  CommentRecord,
  EventLogRecord,
  EventLogTaskRecord,
  NotificationRecord,
  PermissionKey,
  ProfileRecord,
  ProjectRecord,
  RecentTaskActivity,
  ResponsibilityRecord,
  RoleRecord,
  SubtaskRecord,
  TagRecord,
  TaskRecord,
  TaskSummary,
  TimeEntryRecord,
  WorkspaceSettingsRecord,
  WorkNoteRecord,
} from "@/types/cadence";
import type { AppRole, TaskPriority } from "@/types/database";
import type { Database } from "@/types/database";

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

type TaskSummaryRow = Omit<TaskSummary, "assignees" | "tags" | "parentGroup" | "groupMembers" | "logged_hours"> & {
  task_assignees: { user_id: string }[];
  task_tags?: { tag: TagRecord | null }[];
  time_entries?: Pick<TimeEntryRecord, "started_at" | "ended_at">[];
};

function mapTaskSummary(
  row: TaskSummaryRow,
  profilesMap: Map<string, ProfileRecord>,
): TaskSummary {
  const assignees = row.task_assignees
    .map(({ user_id }) => profilesMap.get(user_id))
    .filter((person): person is ProfileRecord => Boolean(person));
  const tags = (row.task_tags ?? [])
    .map(({ tag }) => pickSingle(tag))
    .filter((tag): tag is TagRecord => Boolean(tag));

  return {
    id: row.id,
    task_key: row.task_key,
    is_group: Boolean(row.is_group),
    parent_task_id: row.parent_task_id ?? null,
    parentGroup: null,
    title: row.title,
    priority: row.priority,
    status: row.status,
    progress: row.progress ?? 0,
    start_date: row.start_date ?? null,
    due_date: row.due_date ?? null,
    estimated_hours: Number(row.estimated_hours ?? 0),
    logged_hours: row.time_entries ? calculateLoggedHours(row.time_entries) : 0,
    project_id: row.project_id ?? null,
    archived: Boolean(row.archived),
    created_at: row.created_at,
    assignees,
    tags,
    groupMembers: [],
  };
}

function mapTaskRow(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  row: any,
  profilesMap: Map<string, ProfileRecord>,
): TaskRecord {
  const project = pickSingle(row.project) as ProjectRecord | null;
  const responsibility = pickSingle(
    row.responsibility,
  ) as ResponsibilityRecord | null;
  const creatorRaw = pickSingle(row.creator);
  const reviewerRaw = pickSingle(row.reviewer);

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
    ...mapTaskSummary(row, profilesMap),
    description: row.description ?? null,
    completed_at: row.completed_at ?? null,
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
    updated_at: row.updated_at,
    subtasks,
    comments,
    activity_logs,
    time_entries,
    attachments,
  };
}

function hydrateTaskGroups(tasks: TaskSummary[]): TaskSummary[] {
  const tasksById = new Map(tasks.map((task) => [task.id, task]));

  for (const task of tasks) {
    if (!task.parent_task_id) continue;
    const group = tasksById.get(task.parent_task_id);
    if (group?.is_group) {
      group.groupMembers.push(task);
      task.parentGroup = { id: group.id, task_key: group.task_key, title: group.title };
    }
  }

  const priorityRank: Record<TaskPriority, number> = {
    low: 0,
    medium: 1,
    high: 2,
    urgent: 3,
  };

  for (const group of tasks) {
    if (!group.is_group) continue;
    const members = group.groupMembers;
    if (members.length === 0) continue;

    const incomplete = members.filter((member) => member.status !== "done");
    group.status = incomplete.length === 0
      ? "done"
      : incomplete.some((member) => member.status === "blocked")
        ? "blocked"
        : incomplete.every((member) => member.status === "in_review")
          ? "in_review"
          : incomplete.every((member) => member.status === "todo")
            ? "todo"
            : "in_progress";
    group.progress = Math.round(
      members.reduce((total, member) => total + member.progress, 0) / members.length,
    );
    group.priority = members.reduce<TaskPriority>((highest, member) =>
      priorityRank[member.priority] > priorityRank[highest]
        ? member.priority
        : highest,
    "low");
    group.start_date = members
      .map((member) => member.start_date)
      .filter((date): date is string => Boolean(date))
      .sort()[0] ?? null;
    group.due_date = members
      .map((member) => member.due_date)
      .filter((date): date is string => Boolean(date))
      .sort()[0] ?? null;
    group.estimated_hours = members.reduce(
      (total, member) => total + member.estimated_hours,
      0,
    );
    group.logged_hours = members.reduce(
      (total, member) => total + member.logged_hours,
      0,
    );
    group.assignees = Array.from(
      new Map(
        members.flatMap((member) => member.assignees).map((person) => [person.id, person]),
      ).values(),
    );
  }

  return tasks;
}

const TASK_SELECT = `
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
`;

// Lists never need task history, file paths, or signed URLs. The dashboard
// and board also search tags, while the people pages only need assignments.
const TASK_SUMMARY_SELECT = `
  id, task_key, is_group, parent_task_id, title, priority, status, progress,
  start_date, due_date, estimated_hours, project_id, archived, created_at,
  task_assignees(user_id)
`;

export const getProfiles = cache(async (): Promise<ProfileRecord[]> => {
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
});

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

export async function getRoleOptions() {
  const supabase = await createClient();
  const { data } = await supabase
    .from("roles")
    .select("id, name, slug")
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

export async function getTaskSummaries({ withTags = false } = {}): Promise<TaskSummary[]> {
  const supabase = await createClient();
  const select = withTags
    ? `${TASK_SUMMARY_SELECT}, task_tags(tag:tags(id, name, color))`
    : TASK_SUMMARY_SELECT;
  const [profiles, { data, error }] = await Promise.all([
    getProfiles(),
    supabase
      .from("tasks")
      .select(select)
      .eq("archived", false)
      .order("created_at", { ascending: false })
      .overrideTypes<TaskSummaryRow[], { merge: false }>(),
  ]);
  if (error || !data) return [];

  const profilesMap = new Map(profiles.map((profile) => [profile.id, profile]));
  return hydrateTaskGroups(data.map((row) => mapTaskSummary(row, profilesMap)));
}

export async function getRecentTaskActivity(): Promise<RecentTaskActivity[]> {
  const supabase = await createClient();
  const [profiles, { data, error }] = await Promise.all([
    getProfiles(),
    supabase
      .from("activity_logs")
      .select("id, task_id, user_id, action, to_value, created_at, task:tasks!inner(task_key)")
      .eq("task.archived", false)
      .eq("task.is_group", false)
      .order("created_at", { ascending: false })
      .limit(6)
      .overrideTypes<Array<{
        id: string;
        task_id: string;
        user_id: string | null;
        action: string;
        to_value: string | null;
        created_at: string;
        task: { task_key: string };
      }>, { merge: false }>(),
  ]);
  if (error || !data) return [];

  const profilesMap = new Map(profiles.map((profile) => [profile.id, profile]));
  return data.map(({ task, user_id, ...log }) => ({
    ...log,
    task_key: task.task_key,
    actor: user_id ? profilesMap.get(user_id) : null,
  }));
}

export interface TaskNavigationItem {
  id: string;
  task_key: string;
  title: string;
}

export async function getTaskNavigationItems(): Promise<TaskNavigationItem[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("tasks")
    .select("id, task_key, title")
    .eq("archived", false)
    .order("created_at", { ascending: false });

  if (error || !data) return [];
  return data;
}

export async function getTaskById(
  taskId: string,
  { activeOnly = false } = {},
): Promise<TaskRecord | null> {
  const supabase = await createClient();
  let query = supabase.from("tasks").select(TASK_SELECT).eq("id", taskId);
  if (activeOnly) query = query.eq("archived", false);
  const [profiles, { data, error }, { data: publicLink }] = await Promise.all([
    getProfiles(),
    query.single(),
    supabase.from("task_public_links").select("task_id").eq("task_id", taskId).maybeSingle(),
  ]);
  if (error || !data) return null;

  const profilesMap = new Map(profiles.map((p) => [p.id, p]));
  const task = mapTaskRow(data, profilesMap);
  task.publicLinkActive = Boolean(publicLink);

  await Promise.all([
    loadTaskGroup(supabase, task, profilesMap, activeOnly),
    signTaskAttachments(supabase, task),
  ]);
  return task;
}

type ServerClient = Awaited<ReturnType<typeof createClient>>;

async function loadTaskGroup(
  supabase: ServerClient,
  task: TaskRecord,
  profilesMap: Map<string, ProfileRecord>,
  activeOnly: boolean,
) {
  if (task.is_group) {
    let query = supabase
      .from("tasks")
      .select(`${TASK_SUMMARY_SELECT}, time_entries(started_at, ended_at)`)
      .eq("parent_task_id", task.id)
      .order("created_at", { ascending: true });
    if (activeOnly) query = query.eq("archived", false);
    const { data: memberRows } = await query.overrideTypes<TaskSummaryRow[], { merge: false }>();
    hydrateTaskGroups([
      task,
      ...(memberRows ?? []).map((row) => mapTaskSummary(row, profilesMap)),
    ]);
  } else if (task.parent_task_id) {
    const { data: parentGroup } = await supabase
      .from("tasks")
      .select("id, task_key, title, is_group")
      .eq("id", task.parent_task_id)
      .maybeSingle();
    if (parentGroup?.is_group) {
      task.parentGroup = {
        id: parentGroup.id,
        task_key: parentGroup.task_key,
        title: parentGroup.title,
      };
    }
  }
}

async function signTaskAttachments(supabase: ServerClient, task: TaskRecord) {
  if (task.attachments.length > 0) {
    const bucket = getAttachmentsBucket();
    const { data: signedRows } = await supabase.storage
      .from(bucket)
      .createSignedUrls(task.attachments.map((attachment) => attachment.file_path), 3600);
    const signedUrlByPath = new Map(
      (signedRows ?? [])
        .filter((item) => item.path && item.signedUrl)
        .map((item) => [item.path!, item.signedUrl!]),
    );
    task.attachments = task.attachments.map((attachment) => ({
      ...attachment,
      signedUrl: signedUrlByPath.get(attachment.file_path),
    }));
  }
}

type EventLogRow = Database["public"]["Tables"]["event_logs"]["Row"];

async function hydrateEventLogs(rows: EventLogRow[]): Promise<EventLogRecord[]> {
  if (rows.length === 0) return [];
  const supabase = await createClient();
  const eventIds = rows.map((event) => event.id);
  const [profiles, { data: linkRows }, { data: attachmentRows }] = await Promise.all([
    getProfiles(),
    supabase
      .from("event_log_tasks")
      .select("event_log_id, task_id")
      .in("event_log_id", eventIds),
    supabase
      .from("event_log_attachments")
      .select("id, event_log_id, uploaded_by, file_name, file_path, content_type, size_bytes, created_at")
      .in("event_log_id", eventIds)
      .order("created_at", { ascending: false }),
  ]);

  const taskIds = [...new Set((linkRows ?? []).map((link) => link.task_id))];
  const paths = (attachmentRows ?? []).map((attachment) => attachment.file_path);
  const [{ data: taskRows }, { data: signedRows }] = await Promise.all([
    taskIds.length
      ? supabase.from("tasks").select("id, task_key, title, status").in("id", taskIds)
      : { data: [] },
    paths.length
      ? supabase.storage.from("event-attachments").createSignedUrls(paths, 3600)
      : { data: [] },
  ]);
  const signedUrlByPath = new Map(
    (signedRows ?? [])
      .filter((item) => item.path && item.signedUrl)
      .map((item) => [item.path!, item.signedUrl!]),
  );
  const profileById = new Map(profiles.map((profile) => [profile.id, profile]));
  const taskById = new Map((taskRows ?? []).map((task) => [task.id, task]));
  const linksByEvent = new Map<string, string[]>();
  for (const link of linkRows ?? []) {
    const ids = linksByEvent.get(link.event_log_id) ?? [];
    ids.push(link.task_id);
    linksByEvent.set(link.event_log_id, ids);
  }
  const attachmentsByEvent = new Map<
    string,
    EventLogRecord["attachments"]
  >();
  for (const attachment of attachmentRows ?? []) {
    const list = attachmentsByEvent.get(attachment.event_log_id) ?? [];
    list.push({ ...attachment, signedUrl: signedUrlByPath.get(attachment.file_path) });
    attachmentsByEvent.set(attachment.event_log_id, list);
  }

  return rows.map((event) => {
    const creator = profileById.get(event.created_by);
    const linkedTaskIds = linksByEvent.get(event.id) ?? [];
    return {
      ...event,
      creator: creator
        ? {
            id: creator.id,
            full_name: creator.full_name,
            avatar_url: creator.avatar_url,
          }
        : null,
      linkedTaskIds,
      linkedTasks: linkedTaskIds
        .map((id) => taskById.get(id))
        .filter((task): task is NonNullable<typeof task> => Boolean(task)),
      attachments: attachmentsByEvent.get(event.id) ?? [],
    };
  });
}

export async function getEventLogs(): Promise<EventLogRecord[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("event_logs")
    .select("*")
    .order("event_date", { ascending: false })
    .order("created_at", { ascending: false });
  if (error || !data) return [];
  return hydrateEventLogs(data);
}

export async function getEventLogById(
  eventLogId: string,
): Promise<EventLogRecord | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("event_logs")
    .select("*")
    .eq("id", eventLogId)
    .maybeSingle();
  if (error || !data) return null;
  const [event] = await hydrateEventLogs([data]);
  return event ?? null;
}

export async function getEventLogsForTask(
  taskId: string,
): Promise<EventLogRecord[]> {
  const supabase = await createClient();
  const { data: links, error: linkError } = await supabase
    .from("event_log_tasks")
    .select("event_log_id")
    .eq("task_id", taskId);
  if (linkError || !links?.length) return [];

  const { data: eventRows, error } = await supabase
    .from("event_logs")
    .select("*")
    .in("id", links.map((link) => link.event_log_id))
    .order("event_date", { ascending: false });
  if (error || !eventRows) return [];
  return hydrateEventLogs(eventRows);
}

export async function getLinkableTasks(): Promise<EventLogTaskRecord[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("tasks")
    .select("id, task_key, title, status")
    .eq("archived", false)
    .order("created_at", { ascending: false });
  return error || !data ? [] : data;
}

export async function getUnfinishedNoteTasks(): Promise<EventLogTaskRecord[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("tasks")
    .select("id, task_key, title, status")
    .eq("archived", false)
    .neq("status", "done")
    .order("created_at", { ascending: false });
  return error || !data ? [] : data;
}

export async function getWorkNotes(): Promise<WorkNoteRecord[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("work_notes")
    .select("id, owner_id, title, content, task_id, created_at, updated_at")
    .order("updated_at", { ascending: false });
  if (error || !data) return [];
  if (data.length === 0) return [];

  const noteIds = data.map((note) => note.id);
  const taskIds = [...new Set(data.flatMap((note) => note.task_id ? [note.task_id] : []))];
  const [{ data: shareRows }, { data: attachmentRows }, { data: publicLinkRows }, profiles, { data: taskRows }] = await Promise.all([
    supabase.from("work_note_shares").select("note_id, user_id").in("note_id", noteIds),
    supabase.from("work_note_attachments")
      .select("id, note_id, uploaded_by, file_name, file_path, content_type, size_bytes, created_at")
      .in("note_id", noteIds)
      .order("created_at", { ascending: true }),
    supabase.from("work_note_public_links").select("note_id").in("note_id", noteIds),
    getProfiles(),
    taskIds.length
      ? supabase.from("tasks").select("id, task_key, title, status").in("id", taskIds)
      : { data: [] },
  ]);
  const attachmentList = attachmentRows ?? [];
  const signedResult = attachmentList.length
    ? await supabase.storage.from("work-note-attachments").createSignedUrls(
        attachmentList.map((attachment) => attachment.file_path),
        60 * 60,
      )
    : { data: [] };
  const signedUrls = new Map(
    (signedResult.data ?? []).flatMap((item) => item.path && item.signedUrl
      ? [[item.path, item.signedUrl] as const]
      : []),
  );
  const profilesById = new Map(profiles.map((profile) => [profile.id, profile]));
  const sharesByNote = new Map<string, string[]>();
  const publicLinkNoteIds = new Set((publicLinkRows ?? []).map((row) => row.note_id));
  for (const share of shareRows ?? []) {
    const ids = sharesByNote.get(share.note_id) ?? [];
    ids.push(share.user_id);
    sharesByNote.set(share.note_id, ids);
  }
  const attachmentsByNote = new Map<string, WorkNoteRecord["attachments"]>();
  for (const attachment of attachmentList) {
    const list = attachmentsByNote.get(attachment.note_id) ?? [];
    list.push({ ...attachment, signedUrl: signedUrls.get(attachment.file_path) });
    attachmentsByNote.set(attachment.note_id, list);
  }

  const tasksById = new Map((taskRows ?? []).map((task) => [task.id, task]));

  return data.map((note) => ({
    ...note,
    task: note.task_id ? tasksById.get(note.task_id) ?? null : null,
    owner: profilesById.get(note.owner_id) ?? null,
    sharedWith: (sharesByNote.get(note.id) ?? [])
      .map((id) => profilesById.get(id))
      .filter((profile): profile is ProfileRecord => Boolean(profile)),
    publicLinkActive: publicLinkNoteIds.has(note.id),
    attachments: attachmentsByNote.get(note.id) ?? [],
  }));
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
