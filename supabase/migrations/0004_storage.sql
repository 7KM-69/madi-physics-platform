-- =============================================================================
-- 0004_storage.sql
-- Private storage bucket for lecture PDFs.
--
-- INVARIANT (do not weaken): the 'lecture-pdfs' bucket is PRIVATE and has ZERO
-- client-facing storage policies. With RLS enabled on storage.objects (the
-- Supabase default) and no policy naming this bucket, the anon and authenticated
-- roles can neither read nor write it. Every read (watermarked, streamed) and
-- every write (admin upload) goes through a backend API route using the SERVICE
-- ROLE key, which bypasses storage RLS.
--
-- This is deliberate: PDFs must never be reachable by a direct/permanent URL,
-- and the per-student watermark is applied server-side at view time. A public
-- bucket or a client read policy would defeat the entire leak-protection design.
-- =============================================================================

insert into storage.buckets (id, name, public)
values ('lecture-pdfs', 'lecture-pdfs', false)
on conflict (id) do nothing;

-- Intentionally NO `create policy ... on storage.objects` for this bucket.
-- Adding one would break the invariant above.
