-- "Delete all files" in Settings.
--
-- Removes every folder, file, version and snapshot for the caller and resets
-- the storage counter. The account, profile, settings and suggestions are
-- untouched; deleting the account is a separate action.

begin;

create or replace function public.wipe_my_workspace()
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_count int := 0;
  v_n int;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = 'P0001';
  end if;

  delete from public.snapshots where owner_id = v_uid;
  get diagnostics v_n = row_count;
  v_count := v_count + v_n;

  delete from public.versions where owner_id = v_uid;
  get diagnostics v_n = row_count;
  v_count := v_count + v_n;

  delete from public.files where owner_id = v_uid;
  get diagnostics v_n = row_count;
  v_count := v_count + v_n;

  delete from public.folders where owner_id = v_uid;
  get diagnostics v_n = row_count;
  v_count := v_count + v_n;

  update public.profiles set storage_bytes = 0 where id = v_uid;

  return v_count;
end;
$$;

revoke execute on function public.wipe_my_workspace() from public, anon;
grant execute on function public.wipe_my_workspace() to authenticated;

commit;
