-- OTgrip Tasks — Team Task & Responsibility Hub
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
