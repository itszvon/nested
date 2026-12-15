-- Deleting a folder no longer has to delete what is inside it.
--
-- Two behaviours, chosen in the UI:
--   p_keep_children = false (default): trash the folder and its whole subtree.
--   p_keep_children = true:  move direct children up to the folder's parent,
--                            then trash only the folder.
--
-- Moving children up can collide with a sibling of the same name, so names are
-- suffixed " (moved)" (then " (moved 2)", ...) until they are unique among the
-- destination's live rows. Same idea as restore's " (restored)".

begin;

drop function if exists public.trash_node(text, uuid);

create or replace function public.trash_node(
  p_kind text,
  p_id uuid,
  p_keep_children boolean default false
)
returns int
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_folder public.folders%rowtype;
  v_ids    uuid[];
  v_count  int;
  v_row    record;
  v_base   text;
  v_name   text;
  v_n      int;
begin
  if p_kind = 'file' then
    update public.files
    set deleted_at = now(), trash_root_id = p_id
    where id = p_id and owner_id = auth.uid() and deleted_at is null;

    get diagnostics v_count = row_count;
    if v_count = 0 then
      raise exception 'file_not_found' using errcode = 'P0002';
    end if;
    return v_count;
  end if;

  if p_kind <> 'folder' then
    raise exception 'invalid_kind' using errcode = 'P0001';
  end if;

  select * into v_folder
  from public.folders
  where id = p_id and owner_id = auth.uid() and deleted_at is null;

  if not found then
    raise exception 'folder_not_found' using errcode = 'P0002';
  end if;

  if p_keep_children then
    -- Subfolders first: moving a folder refreshes the project_id of the files
    -- inside it, and those files then move with it.
    for v_row in
      select id, name from public.folders
      where parent_id = p_id and owner_id = auth.uid() and id <> p_id
    loop
      v_base := v_row.name;
      v_name := v_base;
      v_n := 0;
      while exists (
        select 1 from public.folders
        where owner_id = auth.uid()
          and deleted_at is null
          and id <> v_row.id
          and parent_id is not distinct from v_folder.parent_id
          and lower(name) = lower(v_name)
      ) loop
        v_n := v_n + 1;
        v_name := left(v_base, 220) ||
          case when v_n = 1 then ' (moved)' else ' (moved ' || v_n || ')' end;
      end loop;

      update public.folders
      set parent_id = v_folder.parent_id, name = v_name
      where id = v_row.id and owner_id = auth.uid();
    end loop;

    for v_row in
      select id, name from public.files
      where folder_id = p_id and owner_id = auth.uid() and deleted_at is null
    loop
      v_base := v_row.name;
      v_name := v_base;
      v_n := 0;
      while exists (
        select 1 from public.files
        where owner_id = auth.uid()
          and deleted_at is null
          and id <> v_row.id
          and folder_id is not distinct from v_folder.parent_id
          and lower(name) = lower(v_name)
      ) loop
        v_n := v_n + 1;
        v_name := left(v_base, 220) ||
          case when v_n = 1 then ' (moved)' else ' (moved ' || v_n || ')' end;
      end loop;

      update public.files
      set folder_id = v_folder.parent_id, name = v_name
      where id = v_row.id and owner_id = auth.uid();
    end loop;

    update public.folders
    set deleted_at = now(), trash_root_id = p_id
    where id = p_id and owner_id = auth.uid();

    return 1;
  end if;

  with recursive sub as (
    select f.id from public.folders f where f.id = p_id
    union all
    select f.id from public.folders f join sub on f.parent_id = sub.id
  )
  select array_agg(id) into v_ids from sub;

  update public.folders
  set deleted_at = now(), trash_root_id = p_id
  where id = any(v_ids) and deleted_at is null;

  update public.files
  set deleted_at = now(), trash_root_id = p_id
  where folder_id = any(v_ids) and deleted_at is null;

  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

revoke execute on function public.trash_node(text, uuid, boolean) from public, anon;
grant execute on function public.trash_node(text, uuid, boolean) to authenticated;

commit;
