-- Contact import: match lookup + atomic, idempotent commit.
-- The client sends ONLY contacts the user explicitly chose (never the address book).

-- Which of these numbers are already on this event's list?
-- Members who can read all guests get names; restricted members (e.g. CONTRIBUTOR) only learn
-- that the number exists, so a matching contact can be linked instead of duplicated.
create or replace function import_match(p_ws uuid, p_event uuid, p_e164s text[])
returns table (e164 text, group_id uuid, display_name text, added_by_me boolean)
language plpgsql stable security definer set search_path = public as $$
begin
  if not has_cap(p_ws, 'guests.import') then raise exception 'forbidden' using errcode = '42501'; end if;
  if coalesce(array_length(p_e164s, 1), 0) > 3000 then raise exception 'too_many' using errcode = '22023'; end if;
  return query
    select p.e164, g.id,
           case when has_cap(p_ws, 'guests.read_all') or added_by_me(g.id) then g.display_name end,
           added_by_me(g.id)
      from guest_phone_numbers p join guest_groups g on g.id = p.group_id
     where p.workspace_id = p_ws and g.event_id = p_event and g.deleted_at is null and p.e164 = any(p_e164s);
end $$;

-- p_rows: [{local_key, name, raw, e164, action: 'new'|'link', target_group_id?}]
-- p_session is a client-generated UUID = idempotency key: re-sending the same commit (retry, double tap,
-- flaky network) returns the first result and creates nothing.
create or replace function commit_import(p_ws uuid, p_event uuid, p_session uuid, p_source text, p_side wedding_side, p_rows jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  s import_sessions; r jsonb; gid uuid; tgt guest_groups;
  created int := 0; linked int := 0; already int := 0;
begin
  if auth.uid() is null then raise exception 'not_authenticated' using errcode = '28000'; end if;
  if not has_cap(p_ws, 'guests.import') then raise exception 'forbidden' using errcode = '42501'; end if;
  if not exists (select 1 from events where id = p_event and workspace_id = p_ws) then
    raise exception 'event_not_in_workspace' using errcode = '42501';
  end if;
  if jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) > 3000 then raise exception 'invalid_rows' using errcode = '22023'; end if;

  -- idempotency (row lock serializes concurrent retries of the same session)
  insert into import_sessions(id, workspace_id, user_id, source) values (p_session, p_ws, auth.uid(), p_source)
  on conflict (id) do nothing;
  select * into s from import_sessions where id = p_session for update;
  if s.workspace_id <> p_ws or s.user_id <> auth.uid() then raise exception 'forbidden' using errcode = '42501'; end if;
  if s.committed_at is not null then return s.counts || jsonb_build_object('replayed', true); end if;

  for r in select * from jsonb_array_elements(p_rows) loop
    if coalesce(r->>'e164', '') !~ '^\+[1-9][0-9]{6,14}$' then raise exception 'invalid_phone %', r->>'local_key' using errcode = '22023'; end if;
    if length(coalesce(r->>'name', '')) not between 1 and 120 then raise exception 'invalid_name %', r->>'local_key' using errcode = '22023'; end if;

    if r->>'action' = 'new' then
      insert into guest_groups(workspace_id, event_id, display_name, side) values (p_ws, p_event, r->>'name', p_side) returning id into gid;
      insert into guests(workspace_id, group_id, display_name) values (p_ws, gid, r->>'name');
      insert into guest_sources(workspace_id, group_id, added_by, source, import_session_id) values (p_ws, gid, auth.uid(), p_source, p_session);
      insert into guest_phone_numbers(workspace_id, group_id, raw, e164) values (p_ws, gid, left(r->>'raw', 40), r->>'e164');
      created := created + 1;
    elsif r->>'action' = 'link' then
      select * into tgt from guest_groups
       where id = (r->>'target_group_id')::uuid and workspace_id = p_ws and event_id = p_event and deleted_at is null for update;
      if not found then raise exception 'invalid_target %', r->>'local_key' using errcode = '42501'; end if;
      -- the target must actually carry this number: prevents attaching yourself to arbitrary guests by id
      if not exists (select 1 from guest_phone_numbers where group_id = tgt.id and e164 = r->>'e164') then
        raise exception 'target_phone_mismatch %', r->>'local_key' using errcode = '42501';
      end if;
      insert into guest_sources(workspace_id, group_id, added_by, source, import_session_id)
      values (p_ws, tgt.id, auth.uid(), p_source, p_session) on conflict (group_id, added_by, source) do nothing;
      if found then linked := linked + 1; else already := already + 1; end if;
      -- both sides invited the same person → shared. Name / quota / notes are never overwritten by an import.
      if tgt.side <> p_side and tgt.side <> 'shared' then update guest_groups set side = 'shared', updated_at = now() where id = tgt.id; end if;
    else
      raise exception 'invalid_action %', r->>'local_key' using errcode = '22023';
    end if;
  end loop;

  update import_sessions set committed_at = now(),
         counts = jsonb_build_object('created', created, 'linked', linked, 'already_linked', already)
   where id = p_session returning * into s;
  perform audit(p_ws, 'import.commit', 'import_session', p_session::text,
                jsonb_build_object('source', p_source, 'created', created, 'linked', linked));
  return s.counts;
end $$;

revoke all on function import_match(uuid,uuid,text[]), commit_import(uuid,uuid,uuid,text,wedding_side,jsonb) from public, anon;
grant execute on function import_match(uuid,uuid,text[]), commit_import(uuid,uuid,uuid,text,wedding_side,jsonb) to authenticated;
