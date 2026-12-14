# Admin setup

## Create the first Admin

For a new database, apply migrations `0001` through `0008` in order. For an existing database, apply only migration files that have not already completed; event logging is added by `0005_event_logging.sql`, task grouping by `0006_task_grouping.sql`, moving a whole supertask between workflow columns by `0007_move_task_groups.sql`, and 50 MB attachment limits by `0008_attachment_size_limit_50mb.sql`. Migration `0003` ensures the standard roles exist. For a clean development database, run `seed.sql` afterward to add demo data. Do not run the full demo seed against production just to add roles.

There is intentionally no public first-Admin button. Create the first account in Supabase **Authentication → Users → Add user** and confirm its email. Then open **SQL Editor** and run this query, replacing the email with that account's email:

```sql
INSERT INTO public.profiles (id, full_name, email, role_id, status)
SELECT
  u.id,
  COALESCE(NULLIF(u.raw_user_meta_data ->> 'full_name', ''), split_part(u.email, '@', 1)),
  u.email,
  r.id,
  'active'
FROM auth.users AS u
CROSS JOIN public.roles AS r
WHERE lower(u.email) = lower('you@example.com')
  AND r.slug = 'admin'
ON CONFLICT (id) DO UPDATE
SET role_id = EXCLUDED.role_id,
    status = 'active';
```

Verify the account received the role:

```sql
SELECT p.email, p.status, r.slug AS app_role
FROM public.profiles AS p
JOIN public.roles AS r ON r.id = p.role_id
WHERE lower(p.email) = lower('you@example.com');
```

The result should show `app_role = admin` and `status = active`. Sign out of OTgrip Tasks and sign back in so the app reloads the profile. If the insert query affects zero rows, check that the Auth user exists and that migrations `0001` through `0003` have been applied.

Before relying on the app, review all current Admin assignments and confirm each is expected:

```sql
SELECT p.email, p.full_name, p.status
FROM public.profiles AS p
JOIN public.roles AS r ON r.id = p.role_id
WHERE r.slug = 'admin'
ORDER BY p.email;
```

## Create later Admins

Once signed in as an Admin, use **People & Team → Add member** and select the Admin role, or edit an existing member and change their role. Managers can onboard other roles but cannot assign Admin. Admins can also change roles in the Roles screen.

For email invitations to work, configure the server-only `SUPABASE_SECRET_KEY` (or legacy `SUPABASE_SERVICE_ROLE_KEY`) in your app's environment settings and configure Supabase Auth email delivery. Get the key from Supabase Dashboard → Project Settings → API Keys. Never expose it to the browser or commit it to source control.
