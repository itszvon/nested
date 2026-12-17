-- Full-text search across files, names and version history.
--
-- Generated columns keep the index in step with every write, including saves
-- that go through save_file, so nothing has to remember to update it.

begin;

alter table public.files
  add column if not exists search tsvector
  generated always as (
    to_tsvector('english', coalesce(name, '') || ' ' || coalesce(content, ''))
  ) stored;

create index if not exists files_search_idx on public.files using gin (search);

alter table public.versions
  add column if not exists search tsvector
  generated always as (to_tsvector('english', coalesce(content, ''))) stored;

create index if not exists versions_search_idx on public.versions using gin (search);

-- One round trip for both kinds of hit. `kind` is 'file' or 'version'; a
-- version hit points at the file it belongs to so the UI can open history.
create or replace function public.search_workspace(p_query text, p_limit int default 8)
returns table (
  kind text,
  id uuid,
  file_id uuid,
  name text,
  snippet text,
  at timestamptz
)
language sql
security invoker
set search_path = ''
stable
as $$
  with q as (select websearch_to_tsquery('english', p_query) as query)
  (
    select 'file'::text AS kind, f.id, f.id AS file_id, f.name,
           ts_headline(
             'english', left(f.content, 8000), q.query,
             'StartSel=<<,StopSel=>>,MaxFragments=1,MinWords=3,MaxWords=16'
           ) AS snippet,
           f.updated_at AS at
    from public.files f, q
    where f.owner_id = auth.uid()
      and f.deleted_at is null
      and f.search @@ q.query
    order by ts_rank(f.search, q.query) desc
    limit p_limit
  )
  union all
  (
    select 'version'::text AS kind, v.id, v.file_id, f.name,
           ts_headline(
             'english', left(v.content, 8000), q.query,
             'StartSel=<<,StopSel=>>,MaxFragments=1,MinWords=3,MaxWords=16'
           ) AS snippet,
           v.created_at AS at
    from public.versions v
    join public.files f on f.id = v.file_id
    cross join q
    where v.owner_id = auth.uid()
      and f.deleted_at is null
      and v.search @@ q.query
    order by v.created_at desc
    limit p_limit
  );
$$;

revoke execute on function public.search_workspace(text, int) from public, anon;
grant execute on function public.search_workspace(text, int) to authenticated;

commit;
