-- Storage for inbound message media (photos, video, voice notes, files).
--
-- Meta's CDN links expire, so an archived conversation would show broken
-- images unless we keep our own copy. Media lands in one bucket, partitioned
-- by workspace id, and is written only by the service role that runs the
-- webhook. Reads are public because the URL is what the inbox <img> and
-- <video> tags load, and the path carries a random message id.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'message-media',
  'message-media',
  true,
  26214400, -- 25 MB, matching MAX_MEDIA_MB
  array[
    'image/jpeg', 'image/png', 'image/webp', 'image/gif',
    'video/mp4', 'video/quicktime', 'video/3gpp', 'video/webm',
    'audio/mpeg', 'audio/ogg', 'audio/aac', 'audio/amr', 'audio/mp4',
    'application/pdf'
  ]
)
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- Anyone with the link can read an object; only the service role writes.
drop policy if exists "message media is readable" on storage.objects;
create policy "message media is readable"
  on storage.objects for select
  using (bucket_id = 'message-media');

drop policy if exists "message media is service-written" on storage.objects;
create policy "message media is service-written"
  on storage.objects for insert
  to service_role
  with check (bucket_id = 'message-media');

drop policy if exists "message media is service-updated" on storage.objects;
create policy "message media is service-updated"
  on storage.objects for update
  to service_role
  using (bucket_id = 'message-media');

drop policy if exists "message media is service-deleted" on storage.objects;
create policy "message media is service-deleted"
  on storage.objects for delete
  to service_role
  using (bucket_id = 'message-media');
