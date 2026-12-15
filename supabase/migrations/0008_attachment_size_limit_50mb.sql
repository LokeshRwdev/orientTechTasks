-- Allow task and event attachments up to 50 MiB per file.
UPDATE storage.buckets
SET file_size_limit = 52428800
WHERE id IN ('task-attachments', 'event-attachments');
