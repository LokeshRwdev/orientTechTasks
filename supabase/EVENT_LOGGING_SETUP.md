# Event logging setup

Apply `migrations/0005_event_logging.sql` in the Supabase SQL Editor after the existing migrations through `0004`. It creates the event log tables, access policies, task-link table, and private `event-attachments` bucket (10 MB per file).

For a brand-new database, apply migrations `0001` through `0005` in order, or run the complete `setup.sql` script.

Event logs are visible to signed-in team members. The author can manage their own logs; Admins, Managers, and Team Leads can manage all logs. Viewers can read event logs but cannot create or edit them. Event attachments remain in private storage and are displayed using short-lived signed URLs.
