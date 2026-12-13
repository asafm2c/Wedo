-- Guest list read model + couple-side mutations (manual RSVP, bulk categories, removal).

-- security_invoker: the view runs with the caller's rights, so guest_groups RLS still decides
-- which rows a member sees (a CONTRIBUTOR sees only their own guests).
create or replace view guest_list_v with (security_invoker = true) as
select g.id, g.workspace_id, g.event_id, g.display_name, g.side, g.max_attendees, g.adults, g.children,
       g.rsvp_status, g.invitation_status, g.needs_manual, g.responded_at, g.contact_attempts, g.reminders_sent,
       g.dietary, g.guest_note, g.notes, g.version, g.updated_at,
       coalesce((select array_agg(p.e164 order by p.is_primary desc, p.created_at) from guest_phone_numbers p where p.group_id = g.id), '{}') as phones,
       coalesce((select array_agg(l.category_id) from guest_category_links l where l.group_id = g.id), '{}') as category_ids,
       coalesce((select array_agg(distinct s.added_by) from guest_sources s where s.group_id = g.id), '{}') as added_by
  from guest_groups g
 where g.deleted_at is null;
grant select on guest_list_v to authenticated;

-- Manual RSVP by a member (e.g. "דודה התקשרה ואמרה שהם 3"). Same rules as the guest link, plus optimistic locking.
create or replace function set_rsvp_manual(p_group uuid, p_status rsvp_status, p_adults int, p_children int, p_expected_version int)
returns int language plpgsql security definer set search_path = public as $$
declare g guest_groups; v int;
begin
  select * into g from guest_groups where id = p_group and deleted_at is null for update;
  if not found or not can_write_group(g.workspace_id, g.id) then raise exception 'forbidden' using errcode = '42501'; end if;
  if g.version <> p_expected_version then raise exception 'version_conflict' using errcode = 'P0002'; end if;
  if p_status <> 'attending' then p_adults := 0; p_children := 0; end if;
  if p_status = 'attending' and p_adults + p_children < 1 then raise exception 'zero_attendees' using errcode = '22023'; end if;
  if p_adults + p_children > g.max_attendees then raise exception 'over_quota' using errcode = '22023'; end if;
  update guest_groups set rsvp_status = p_status, adults = p_adults, children = p_children,
         responded_at = case when p_status = 'pending' then null else now() end,
         needs_manual = false, version = version + 1, updated_at = now()
   where id = g.id returning version into v;
  insert into rsvp_history(workspace_id, group_id, status, adults, children, via, actor) values (g.workspace_id, g.id, p_status, p_adults, p_children, 'manual', auth.uid());
  if p_status in ('attending', 'declined') then
    update jobs set status = 'cancelled', updated_at = now() where status = 'queued' and kind in ('send_reminder','ai_call') and payload->>'group_id' = g.id::text;
  end if;
  perform audit(g.workspace_id, 'rsvp.manual', 'guest_group', g.id::text, jsonb_build_object('status', p_status, 'total', p_adults + p_children));
  perform pg_notify('rsvp_changed', json_build_object('workspace_id', g.workspace_id, 'group_id', g.id)::text);
  return v;
end $$;

-- Add/remove one category on many guests. All-or-nothing: one guest you can't edit fails the whole batch.
create or replace function set_group_category(p_groups uuid[], p_category uuid, p_add boolean)
returns int language plpgsql security definer set search_path = public as $$
declare c guest_categories; n int;
begin
  select * into c from guest_categories where id = p_category;
  if not found or not is_member(c.workspace_id) then raise exception 'forbidden' using errcode = '42501'; end if;
  if coalesce(array_length(p_groups, 1), 0) > 2000 then raise exception 'too_many' using errcode = '22023'; end if;
  if exists (select 1 from unnest(p_groups) gid left join guest_groups g on g.id = gid
              where g.id is null or g.workspace_id <> c.workspace_id or g.deleted_at is not null or not can_write_group(g.workspace_id, g.id)) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if p_add then
    insert into guest_category_links(group_id, category_id, workspace_id) select gid, c.id, c.workspace_id from unnest(p_groups) gid on conflict do nothing;
  else
    delete from guest_category_links where category_id = c.id and group_id = any(p_groups);
  end if;
  get diagnostics n = row_count;
  update guest_groups set version = version + 1, updated_at = now() where id = any(p_groups);
  perform audit(c.workspace_id, case when p_add then 'category.add' else 'category.remove' end, 'guest_category', c.id::text, jsonb_build_object('groups', array_length(p_groups, 1)));
  return n;
end $$;

-- Remove guests from the event: soft delete, revoke their RSVP links, cancel their automations.
create or replace function remove_guests(p_groups uuid[]) returns int
language plpgsql security definer set search_path = public as $$
declare ws uuid; n int;
begin
  select min(workspace_id::text)::uuid into ws from guest_groups where id = any(p_groups);
  if ws is null then return 0; end if;
  if exists (select 1 from unnest(p_groups) gid left join guest_groups g on g.id = gid
              where g.id is null or g.workspace_id <> ws or not can_write_group(g.workspace_id, g.id)) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  update guest_groups set deleted_at = now(), updated_at = now(), version = version + 1 where id = any(p_groups) and deleted_at is null;
  get diagnostics n = row_count;
  update rsvp_tokens set revoked_at = now() where group_id = any(p_groups) and revoked_at is null;
  update jobs set status = 'cancelled', updated_at = now() where status = 'queued' and (payload->>'group_id')::uuid = any(p_groups);
  perform audit(ws, 'guest.remove', 'guest_group', null, jsonb_build_object('count', n));
  return n;
end $$;

revoke all on function set_rsvp_manual(uuid,rsvp_status,int,int,int), set_group_category(uuid[],uuid,boolean), remove_guests(uuid[]) from public, anon;
grant execute on function set_rsvp_manual(uuid,rsvp_status,int,int,int), set_group_category(uuid[],uuid,boolean), remove_guests(uuid[]) to authenticated;
