export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type TaskStatus = "todo" | "in_progress" | "in_review" | "blocked" | "done";
export type TaskPriority = "low" | "medium" | "high" | "urgent";
export type UserStatus = "active" | "inactive";
export type AppRole = "admin" | "manager" | "team_lead" | "member" | "viewer";

export interface Database {
  public: {
    Tables: {
      roles: {
        Row: {
          id: string;
          name: string;
          slug: AppRole;
          description: string | null;
          permissions: Json;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          name: string;
          slug: AppRole;
          description?: string | null;
          permissions?: Json;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          name?: string;
          slug?: AppRole;
          description?: string | null;
          permissions?: Json;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      profiles: {
        Row: {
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
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id: string;
          full_name: string;
          email: string;
          avatar_url?: string | null;
          department?: string | null;
          phone?: string | null;
          joined_on?: string;
          status?: UserStatus;
          role_id?: string | null;
          manager_id?: string | null;
          capacity_limit?: number;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          full_name?: string;
          email?: string;
          avatar_url?: string | null;
          department?: string | null;
          phone?: string | null;
          joined_on?: string;
          status?: UserStatus;
          role_id?: string | null;
          manager_id?: string | null;
          capacity_limit?: number;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "profiles_role_id_fkey";
            columns: ["role_id"];
            referencedRelation: "roles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "profiles_manager_id_fkey";
            columns: ["manager_id"];
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          }
        ];
      };
      responsibilities: {
        Row: {
          id: string;
          title: string;
          description: string | null;
          role_id: string | null;
          user_id: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          title: string;
          description?: string | null;
          role_id?: string | null;
          user_id?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          title?: string;
          description?: string | null;
          role_id?: string | null;
          user_id?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      projects: {
        Row: {
          id: string;
          name: string;
          description: string | null;
          color: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          name: string;
          description?: string | null;
          color?: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          name?: string;
          description?: string | null;
          color?: string;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      tasks: {
        Row: {
          id: string;
          task_key: string;
          is_group: boolean;
          parent_task_id: string | null;
          title: string;
          description: string | null;
          priority: TaskPriority;
          status: TaskStatus;
          progress: number;
          start_date: string | null;
          due_date: string | null;
          completed_at: string | null;
          estimated_hours: number;
          project_id: string | null;
          responsibility_id: string | null;
          created_by: string | null;
          reviewer_id: string | null;
          archived: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          task_key?: string;
          is_group?: boolean;
          parent_task_id?: string | null;
          title: string;
          description?: string | null;
          priority?: TaskPriority;
          status?: TaskStatus;
          progress?: number;
          start_date?: string | null;
          due_date?: string | null;
          completed_at?: string | null;
          estimated_hours?: number;
          project_id?: string | null;
          responsibility_id?: string | null;
          created_by?: string | null;
          reviewer_id?: string | null;
          archived?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          task_key?: string;
          is_group?: boolean;
          parent_task_id?: string | null;
          title?: string;
          description?: string | null;
          priority?: TaskPriority;
          status?: TaskStatus;
          progress?: number;
          start_date?: string | null;
          due_date?: string | null;
          completed_at?: string | null;
          estimated_hours?: number;
          project_id?: string | null;
          responsibility_id?: string | null;
          created_by?: string | null;
          reviewer_id?: string | null;
          archived?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      task_assignees: {
        Row: {
          task_id: string;
          user_id: string;
          assigned_at: string;
        };
        Insert: {
          task_id: string;
          user_id: string;
          assigned_at?: string;
        };
        Update: {
          task_id?: string;
          user_id?: string;
          assigned_at?: string;
        };
        Relationships: [];
      };
      subtasks: {
        Row: {
          id: string;
          task_id: string;
          title: string;
          is_done: boolean;
          position: number;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          task_id: string;
          title: string;
          is_done?: boolean;
          position?: number;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          task_id?: string;
          title?: string;
          is_done?: boolean;
          position?: number;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      comments: {
        Row: {
          id: string;
          task_id: string;
          user_id: string | null;
          body: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          task_id: string;
          user_id?: string | null;
          body: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          task_id?: string;
          user_id?: string | null;
          body?: string;
          created_at?: string;
        };
        Relationships: [];
      };
      activity_logs: {
        Row: {
          id: string;
          task_id: string;
          user_id: string | null;
          action: string;
          from_value: string | null;
          to_value: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          task_id: string;
          user_id?: string | null;
          action: string;
          from_value?: string | null;
          to_value?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          task_id?: string;
          user_id?: string | null;
          action?: string;
          from_value?: string | null;
          to_value?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };
      tags: {
        Row: {
          id: string;
          name: string;
          color: string | null;
        };
        Insert: {
          id?: string;
          name: string;
          color?: string | null;
        };
        Update: {
          id?: string;
          name?: string;
          color?: string | null;
        };
        Relationships: [];
      };
      task_tags: {
        Row: {
          task_id: string;
          tag_id: string;
        };
        Insert: {
          task_id: string;
          tag_id: string;
        };
        Update: {
          task_id?: string;
          tag_id?: string;
        };
        Relationships: [];
      };
      time_entries: {
        Row: {
          id: string;
          task_id: string;
          user_id: string;
          started_at: string;
          ended_at: string | null;
          notes: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          task_id: string;
          user_id: string;
          started_at?: string;
          ended_at?: string | null;
          notes?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          task_id?: string;
          user_id?: string;
          started_at?: string;
          ended_at?: string | null;
          notes?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };
      task_attachments: {
        Row: {
          id: string;
          task_id: string;
          user_id: string | null;
          file_name: string;
          file_path: string;
          content_type: string | null;
          size_bytes: number | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          task_id: string;
          user_id?: string | null;
          file_name: string;
          file_path: string;
          content_type?: string | null;
          size_bytes?: number | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          task_id?: string;
          user_id?: string | null;
          file_name?: string;
          file_path?: string;
          content_type?: string | null;
          size_bytes?: number | null;
          created_at?: string;
        };
        Relationships: [];
      };
      event_logs: {
        Row: {
          id: string;
          title: string;
          event_date: string;
          location: string | null;
          experience: string | null;
          created_by: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          title: string;
          event_date: string;
          location?: string | null;
          experience?: string | null;
          created_by: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          title?: string;
          event_date?: string;
          location?: string | null;
          experience?: string | null;
          created_by?: string;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      work_notes: {
        Row: {
          id: string;
          owner_id: string;
          title: string | null;
          content: string;
          task_id: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          owner_id: string;
          title?: string | null;
          content: string;
          task_id?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          owner_id?: string;
          title?: string | null;
          content?: string;
          task_id?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      work_note_shares: {
        Row: { note_id: string; user_id: string; shared_by: string; created_at: string };
        Insert: { note_id: string; user_id: string; shared_by?: string; created_at?: string };
        Update: { note_id?: string; user_id?: string; shared_by?: string; created_at?: string };
        Relationships: [];
      };
      work_note_attachments: {
        Row: {
          id: string; note_id: string; uploaded_by: string; file_name: string; file_path: string;
          content_type: string; size_bytes: number; created_at: string;
        };
        Insert: {
          id?: string; note_id: string; uploaded_by: string; file_name: string; file_path: string;
          content_type: string; size_bytes: number; created_at?: string;
        };
        Update: {
          id?: string; note_id?: string; uploaded_by?: string; file_name?: string; file_path?: string;
          content_type?: string; size_bytes?: number; created_at?: string;
        };
        Relationships: [];
      };
      work_note_public_links: {
        Row: { note_id: string; token_hash: string; token_ciphertext: string | null; created_by: string; created_at: string };
        Insert: { note_id: string; token_hash: string; token_ciphertext?: string | null; created_by: string; created_at?: string };
        Update: { note_id?: string; token_hash?: string; token_ciphertext?: string | null; created_by?: string; created_at?: string };
        Relationships: [];
      };
      task_public_links: {
        Row: { task_id: string; token_hash: string; token_ciphertext: string | null; created_by: string; created_at: string };
        Insert: { task_id: string; token_hash: string; token_ciphertext?: string | null; created_by: string; created_at?: string };
        Update: { task_id?: string; token_hash?: string; token_ciphertext?: string | null; created_by?: string; created_at?: string };
        Relationships: [];
      };
      event_log_tasks: {
        Row: {
          event_log_id: string;
          task_id: string;
          linked_by: string | null;
          created_at: string;
        };
        Insert: {
          event_log_id: string;
          task_id: string;
          linked_by?: string | null;
          created_at?: string;
        };
        Update: {
          event_log_id?: string;
          task_id?: string;
          linked_by?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };
      event_log_attachments: {
        Row: {
          id: string;
          event_log_id: string;
          uploaded_by: string | null;
          file_name: string;
          file_path: string;
          content_type: string | null;
          size_bytes: number | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          event_log_id: string;
          uploaded_by?: string | null;
          file_name: string;
          file_path: string;
          content_type?: string | null;
          size_bytes?: number | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          event_log_id?: string;
          uploaded_by?: string | null;
          file_name?: string;
          file_path?: string;
          content_type?: string | null;
          size_bytes?: number | null;
          created_at?: string;
        };
        Relationships: [];
      };
      notifications: {
        Row: {
          id: string;
          user_id: string;
          type: string;
          message: string;
          task_id: string | null;
          is_read: boolean;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          type: string;
          message: string;
          task_id?: string | null;
          is_read?: boolean;
          created_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          type?: string;
          message?: string;
          task_id?: string | null;
          is_read?: boolean;
          created_at?: string;
        };
        Relationships: [];
      };
      workspace_settings: {
        Row: {
          id: string;
          company_name: string;
          default_capacity: number;
          warn_approaching_hours: number;
          notify_approaching: boolean;
          notify_overdue: boolean;
          notify_overload: boolean;
          updated_at: string;
        };
        Insert: {
          id?: string;
          company_name?: string;
          default_capacity?: number;
          warn_approaching_hours?: number;
          notify_approaching?: boolean;
          notify_overdue?: boolean;
          notify_overload?: boolean;
          updated_at?: string;
        };
        Update: {
          id?: string;
          company_name?: string;
          default_capacity?: number;
          warn_approaching_hours?: number;
          notify_approaching?: boolean;
          notify_overdue?: boolean;
          notify_overload?: boolean;
          updated_at?: string;
        };
        Relationships: [];
      };
    };
    Views: {
      task_deadline_alerts: {
        Row: {
          id: string;
          task_key: string;
          title: string;
          status: TaskStatus;
          due_date: string | null;
          deadline_state: string;
          days_delta: number;
        };
        Relationships: [];
      };
    };
    Functions: {
      create_task_group: {
        Args: { group_title: string; group_description: string | null; member_task_ids: string[] };
        Returns: string;
      };
      add_task_group_member: {
        Args: { target_group_id: string; member_task_id: string };
        Returns: undefined;
      };
      remove_task_group_member: {
        Args: { target_group_id: string; member_task_id: string };
        Returns: boolean;
      };
      archive_task_group: {
        Args: { target_group_id: string };
        Returns: undefined;
      };
      move_task_group_status: {
        Args: { target_group_id: string; next_status: TaskStatus };
        Returns: number;
      };
      current_user_role: {
        Args: Record<PropertyKey, never>;
        Returns: AppRole;
      };
      is_admin_or_manager: {
        Args: Record<PropertyKey, never>;
        Returns: boolean;
      };
      can_access_event_log: {
        Args: { target_event_log_id: string };
        Returns: boolean;
      };
      can_access_task: {
        Args: { target_task_id: string };
        Returns: boolean;
      };
      can_manage_event_log: {
        Args: { target_event_log_id: string };
        Returns: boolean;
      };
      generate_deadline_notifications: {
        Args: Record<PropertyKey, never>;
        Returns: number;
      };
    };
    Enums: {
      task_status: TaskStatus;
      task_priority: TaskPriority;
      user_status: UserStatus;
      app_role: AppRole;
    };
  };
}
