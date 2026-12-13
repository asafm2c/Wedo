-- Atomic guest creation: group + provenance + phones in one call, so a CONTRIBUTOR's new
-- guest is attributed to them before RLS read checks apply (insert..returning needs read access).
create or replace function add_guest_group(p_ws uuid, p_event uuid, p_name text, p_side wedding_side, p_max int,
                                           p_source text, p_phones jsonb default '[]'::jsonb, p_import_session uuid default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare gid uuid; ph jsonb;
begin
  if not (has_cap(p_ws,'guests.write_own') or has_cap(p_ws,'guests.write_all')) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if not exists (select 1 from events where id = p_event and workspace_id = p_ws) then
    raise exception 'event_not_in_workspace' using errcode = '42501';
  end if;
  insert into guest_groups(workspace_id, event_id, display_name, side, max_attendees)
  values (p_ws, p_event, p_name, p_side, coalesce(p_max, 2)) returning id into gid;
  insert into guest_sources(workspace_id, group_id, added_by, source, import_session_id) values (p_ws, gid, auth.uid(), p_source, p_import_session);
  for ph in select * from jsonb_array_elements(p_phones) loop
    insert into guest_phone_numbers(workspace_id, group_id, raw, e164) values (p_ws, gid, ph->>'raw', ph->>'e164') on conflict do nothing;
  end loop;
  perform audit(p_ws, 'guest.add', 'guest_group', gid::text, jsonb_build_object('source', p_source));
  return gid;
end $$;
revoke all on function add_guest_group(uuid,uuid,text,wedding_side,int,text,jsonb,uuid) from public, anon;
grant execute on function add_guest_group(uuid,uuid,text,wedding_side,int,text,jsonb,uuid) to authenticated, service_role;
