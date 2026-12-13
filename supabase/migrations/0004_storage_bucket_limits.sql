-- Keep avatar uploads small and limited to common image formats.
UPDATE storage.buckets
SET file_size_limit = 5242880,
    allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/gif']
WHERE id = 'avatars';

-- Task attachments support general file types with a 10 MiB limit.
UPDATE storage.buckets
SET file_size_limit = 10485760,
    allowed_mime_types = NULL
WHERE id = 'task-attachments';
