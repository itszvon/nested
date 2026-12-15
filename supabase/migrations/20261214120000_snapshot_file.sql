-- Snapshot the live content before overwriting it.
--
-- `save_file` inserts a version of the content it is *writing*, so resolving a
-- conflict with "keep mine" replaced the other device's save with no copy left
-- behind. `restore_version` already snapshots the live content before returning
-- an old one; this exposes the same rule on its own so keep-mine can call it.

begin;

create or replace function public.snapshot_file(p_file_id uuid, p_label text default null)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_file       public.files%rowtype;
  v_last_hash  text;
  v_label      text;
  v_version_id uuid;
begin
  select * into v_file
  from public.files
  where id = p_file_id and owner_id = auth.uid() and deleted_at is null;

  if not found then
    raise exception 'file_not_found' using errcode = 'P0002';
  end if;

  -- The newest version already holds this content: nothing to preserve.
  select content_hash into v_last_hash
  from public.versions
  where file_id = p_file_id
  order by created_at desc
  limit 1;

  if v_last_hash is distinct from v_file.content_hash then
    v_label := nullif(btrim(coalesce(p_label, '')), '');
    if v_label is not null then
      v_label := left(v_label, 200);
    end if;

    insert into public.versions
      (owner_id, file_id, source, label, content, content_hash, byte_size, source_revision)
    values
      (v_file.owner_id, p_file_id, 'auto', v_label, v_file.content,
       v_file.content_hash, v_file.byte_size, v_file.revision)
    returning id into v_version_id;
  end if;

  return v_version_id;
end;
$$;

revoke execute on function public.snapshot_file(uuid, text) from public, anon;
grant execute on function public.snapshot_file(uuid, text) to authenticated;

commit;
