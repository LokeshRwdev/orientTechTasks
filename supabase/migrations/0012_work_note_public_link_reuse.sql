-- Keep the bearer token encrypted so the owner can reuse an active public link.
ALTER TABLE public.work_note_public_links
  ADD COLUMN IF NOT EXISTS token_ciphertext text;

NOTIFY pgrst, 'reload schema';
