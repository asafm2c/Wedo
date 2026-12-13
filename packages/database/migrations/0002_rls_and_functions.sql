-- ============ capability model (mirrors packages/shared/src/permissions.ts) ============
create or replace function role_caps(r member_role) returns text[] language sql immutable as $$
  select case r
    when 'OWNER' then array['guests.read_all','guests.read_own','guests.write_all','guests.write_own','guests.import','guests.export','messages.send','calls.manage','automations.stop','members.manage','settings.manage','billing.manage','budget.read','seating.write']
    when 'CO_OWNER' then array['guests.read_all','guests.read_own','guests.write_all','guests.write_own','guests.import','guests.export','messages.send','calls.manage','automations.stop','members.manage','settings.manage','budget.read','seating.write']
    when 'EDITOR' then array['guests.read_all','guests.read_own','guests.write_all','guests.write_own','guests.import','guests.export','seating.write','automations.stop','budget.read']
    when 'CONTRIBUTOR' then array['guests.read_own','guests.write_own','guests.import']
    when 'VIEWER' then array['guests.read_all']
  end $$;

create or replace function is_member(ws uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from workspace_members m join wedding_workspaces w on w.id = m.workspace_id
                 where m.workspace_id = ws and m.user_id = auth.uid() and w.deleted_at is null) $$;

create or replace function has_cap(ws uuid, cap text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from workspace_members m join wedding_workspaces w on w.id = m.workspace_id
    where m.workspace_id = ws and m.user_id = auth.uid() and w.deleted_at is null
      and (cap = any(m.grants) or cap = any(role_caps(m.role)))
      and not (cap = any(m.revokes) and not (m.role = 'OWNER' and cap in ('members.manage','billing.manage')))
  ) $$;

create or replace function added_by_me(gid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from guest_sources s where s.group_id = gid and s.added_by = auth.uid()) $$;

create or replace function can_read_group(ws uuid, gid uuid) returns boolean language sql stable as $$
  select has_cap(ws,'guests.read_all') or (has_cap(ws,'guests.read_own') and added_by_me(gid)) $$;
create or replace function can_write_group(ws uuid, gid uuid) returns boolean language sql stable as $$
  select has_cap(ws,'guests.write_all') or (has_cap(ws,'guests.write_own') and added_by_me(gid)) $$;

-- ============ RLS ============
do $$ declare t text; begin
  foreach t in array array['user_profiles','devices','wedding_workspaces','workspace_members','workspace_invitations','events',
    'guest_categories','guest_groups','guests','guest_phone_numbers','guest_sources','guest_category_links','import_sessions',
    'swipe_decisions','rsvp_tokens','rsvp_history','communication_consents','opt_outs','message_templates','message_campaigns',
    'messages','message_attempts','webhook_events','jobs','ai_calls','call_campaigns','audit_logs','system_controls'] loop
    execute format('alter table %I enable row level security', t);
    execute format('alter table %I force row level security', t);
  end loop; end $$;

grant usage on schema public to anon, authenticated, service_role;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant all on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to authenticated, service_role;
-- anon gets NO table privileges at all: guests only reach data via RSVP functions.

create policy own_profile on user_profiles for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy own_devices on devices for all using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy ws_read on wedding_workspaces for select using (is_member(id));
create policy ws_update on wedding_workspaces for update using (has_cap(id,'settings.manage')) with check (has_cap(id,'settings.manage'));
-- creation goes through create_workspace() so the creator becomes OWNER atomically.

create policy members_read on workspace_members for select using (is_member(workspace_id));
create policy members_manage on workspace_members for update using (has_cap(workspace_id,'members.manage') and role <> 'OWNER')
  with check (has_cap(workspace_id,'members.manage') and role <> 'OWNER');
create policy members_remove on workspace_members for delete using ((has_cap(workspace_id,'members.manage') and role <> 'OWNER') or user_id = auth.uid());

create policy inv_manage on workspace_invitations for all using (has_cap(workspace_id,'members.manage')) with check (has_cap(workspace_id,'members.manage') and created_by = auth.uid());

create policy events_read on events for select using (is_member(workspace_id));
create policy events_write on events for all using (has_cap(workspace_id,'settings.manage')) with check (has_cap(workspace_id,'settings.manage'));

create policy cat_read on guest_categories for select using (is_member(workspace_id));
create policy cat_write on guest_categories for all using (has_cap(workspace_id,'guests.write_all')) with check (has_cap(workspace_id,'guests.write_all'));

create policy groups_read on guest_groups for select using (can_read_group(workspace_id, id));
create policy groups_insert on guest_groups for insert with check (has_cap(workspace_id,'guests.write_own') or has_cap(workspace_id,'guests.write_all'));
create policy groups_update on guest_groups for update using (can_write_group(workspace_id, id)) with check (can_write_group(workspace_id, id));
create policy groups_delete on guest_groups for delete using (has_cap(workspace_id,'guests.write_all'));

create policy guests_rw on guests for all using (can_read_group(workspace_id, group_id)) with check (can_write_group(workspace_id, group_id));
create policy phones_rw on guest_phone_numbers for all using (can_read_group(workspace_id, group_id)) with check (can_write_group(workspace_id, group_id));
create policy sources_read on guest_sources for select using (can_read_group(workspace_id, group_id));
create policy sources_insert on guest_sources for insert with check (added_by = auth.uid() and has_cap(workspace_id,'guests.import'));
create policy catlinks_rw on guest_category_links for all using (can_read_group(workspace_id, group_id)) with check (can_write_group(workspace_id, group_id));
create policy imports_own on import_sessions for all using (user_id = auth.uid() and is_member(workspace_id)) with check (user_id = auth.uid() and has_cap(workspace_id,'guests.import'));
create policy swipes_own on swipe_decisions for all using (user_id = auth.uid() and is_member(workspace_id)) with check (user_id = auth.uid() and is_member(workspace_id));
create policy tokens_read on rsvp_tokens for select using (has_cap(workspace_id,'messages.send'));
create policy history_read on rsvp_history for select using (can_read_group(workspace_id, group_id));
create policy consents_rw on communication_consents for all using (can_read_group(workspace_id, group_id)) with check (can_write_group(workspace_id, group_id));
create policy optouts_read on opt_outs for select using (has_cap(workspace_id,'messages.send'));
create policy templates_rw on message_templates for all using (is_member(workspace_id)) with check (has_cap(workspace_id,'messages.send'));
create policy campaigns_read on message_campaigns for select using (has_cap(workspace_id,'messages.send'));
create policy messages_read on messages for select using (has_cap(workspace_id,'messages.send'));
create policy calls_read on ai_calls for select using (has_cap(workspace_id,'calls.manage'));
create policy callcamp_rw on call_campaigns for all using (has_cap(workspace_id,'calls.manage')) with check (has_cap(workspace_id,'calls.manage'));
create policy audit_read on audit_logs for select using (has_cap(workspace_id,'members.manage'));
create policy controls_read on system_controls for select using (true);
-- jobs, webhook_events, message_attempts: no policies => only service_role (bypassrls) can touch them.

-- ============ functions ============
create or replace function audit(ws uuid, action text, ttype text, tid text, meta jsonb default '{}', kind text default 'user')
returns void language sql security definer set search_path = public as $$
  insert into audit_logs(workspace_id, actor, actor_kind, action, target_type, target_id, meta)
  values (ws, auth.uid(), kind, action, ttype, tid, meta) $$;

create or replace function create_workspace(p_name text, p_relation text default null, p_side wedding_side default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare ws uuid;
begin
  if auth.uid() is null then raise exception 'not_authenticated' using errcode = '28000'; end if;
  insert into wedding_workspaces(name, created_by) values (p_name, auth.uid()) returning id into ws;
  insert into workspace_members(workspace_id, user_id, role, relation, side) values (ws, auth.uid(), 'OWNER', p_relation, p_side);
  insert into guest_categories(workspace_id, name, side, sort) select ws, n, s::wedding_side, o from (values
    ('משפחה של החתן','groom',1),('משפחה של הכלה','bride',2),('חברים של החתן','groom',3),('חברות של הכלה','bride',4),
    ('חברים מהצבא',null,5),('חברים מהעבודה',null,6),('חברים של אמא',null,7),('חברים של אבא',null,8),
    ('חברים משותפים','shared',9),('מוזמנים נוספים',null,10)) v(n,s,o);
  perform audit(ws, 'workspace.create', 'workspace', ws::text);
  return ws;
end $$;

-- Join via code/link secret. The raw code is hashed client-side-agnostic here.
create or replace function join_workspace(p_code text) returns uuid
language plpgsql security definer set search_path = public as $$
declare inv workspace_invitations;
begin
  if auth.uid() is null then raise exception 'not_authenticated' using errcode = '28000'; end if;
  select * into inv from workspace_invitations
   where code_hash = encode(digest(p_code, 'sha256'), 'hex') for update;
  if not found or inv.revoked_at is not null or inv.expires_at <= now() or inv.uses >= inv.max_uses then
    raise exception 'invalid_or_expired_code' using errcode = 'P0001';
  end if;
  insert into workspace_members(workspace_id, user_id, role, relation, side)
  values (inv.workspace_id, auth.uid(), inv.role, inv.relation, inv.side)
  on conflict (workspace_id, user_id) do nothing;
  update workspace_invitations set uses = uses + 1 where id = inv.id;
  perform audit(inv.workspace_id, 'member.join', 'user', auth.uid()::text, jsonb_build_object('role', inv.role));
  return inv.workspace_id;
end $$;

-- Public RSVP read: only this group's own data + public event details. Never other guests.
create or replace function rsvp_get(p_token text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare t rsvp_tokens; g guest_groups; e events;
begin
  select * into t from rsvp_tokens where token_hash = encode(digest(p_token, 'sha256'), 'hex');
  if not found then return jsonb_build_object('error','not_found'); end if;
  if t.revoked_at is not null then return jsonb_build_object('error','token_revoked'); end if;
  if t.expires_at is not null and t.expires_at <= now() then return jsonb_build_object('error','token_expired'); end if;
  select * into g from guest_groups where id = t.group_id and deleted_at is null;
  if not found then return jsonb_build_object('error','not_found'); end if;
  select * into e from events where id = g.event_id;
  return jsonb_build_object(
    'guest', jsonb_build_object('display_name', g.display_name, 'max_attendees', g.max_attendees, 'rsvp_status', g.rsvp_status,
                                'adults', g.adults, 'children', g.children, 'dietary', g.dietary, 'note', g.guest_note),
    'event', jsonb_build_object('bride_name', e.bride_name, 'groom_name', e.groom_name, 'starts_at', e.starts_at,
                                'reception_at', e.reception_at, 'chuppah_at', e.chuppah_at, 'timezone', e.timezone,
                                'venue_name', e.venue_name, 'venue_address', e.venue_address, 'venue_lat', e.venue_lat, 'venue_lng', e.venue_lng,
                                'allow_children', e.allow_children, 'status', e.status,
                                'closes_at', coalesce(e.rsvp_closes_at, e.starts_at), 'design', e.settings -> 'invitation'));
end $$;

-- Public RSVP write. Atomic: validate token, deadline, quota; update; history; cancel reminders/calls.
create or replace function rsvp_submit(p_token text, p_status rsvp_status, p_adults int, p_children int,
                                       p_dietary text default null, p_note text default null, p_via text default 'web')
returns jsonb language plpgsql security definer set search_path = public as $$
declare t rsvp_tokens; g guest_groups; e events; total int;
begin
  if p_status = 'pending' then return jsonb_build_object('ok',false,'code','invalid'); end if;
  select * into t from rsvp_tokens where token_hash = encode(digest(p_token, 'sha256'), 'hex');
  if not found then return jsonb_build_object('ok',false,'code','not_found'); end if;
  if t.revoked_at is not null then return jsonb_build_object('ok',false,'code','token_revoked'); end if;
  if t.expires_at is not null and t.expires_at <= now() then return jsonb_build_object('ok',false,'code','token_expired'); end if;
  select * into g from guest_groups where id = t.group_id and deleted_at is null for update;
  if not found then return jsonb_build_object('ok',false,'code','not_found'); end if;
  select * into e from events where id = g.event_id;
  if e.status <> 'active' then return jsonb_build_object('ok',false,'code','event_' || e.status); end if;
  if now() >= coalesce(e.rsvp_closes_at, e.starts_at) then return jsonb_build_object('ok',false,'code','closed'); end if;
  if p_status <> 'attending' then p_adults := 0; p_children := 0; end if;
  if p_adults < 0 or p_children < 0 then return jsonb_build_object('ok',false,'code','invalid'); end if;
  if not e.allow_children and p_children > 0 then return jsonb_build_object('ok',false,'code','children_not_allowed'); end if;
  total := p_adults + p_children;
  if p_status = 'attending' and total < 1 then return jsonb_build_object('ok',false,'code','zero_attendees'); end if;
  if total > g.max_attendees then return jsonb_build_object('ok',false,'code','over_quota','max',g.max_attendees); end if;

  update guest_groups set rsvp_status = p_status, adults = p_adults, children = p_children,
         dietary = left(p_dietary, 300), guest_note = left(p_note, 500), responded_at = now(), needs_manual = false,
         version = version + 1, updated_at = now()
   where id = g.id;
  insert into rsvp_history(workspace_id, group_id, status, adults, children, via) values (g.workspace_id, g.id, p_status, p_adults, p_children, p_via);
  update rsvp_tokens set last_used_at = now() where id = t.id;
  if p_status in ('attending','declined') then
    update jobs set status = 'cancelled', updated_at = now()
     where status = 'queued' and kind in ('send_reminder','ai_call') and payload->>'group_id' = g.id::text;
  end if;
  insert into audit_logs(workspace_id, actor_kind, action, target_type, target_id, meta)
  values (g.workspace_id, 'guest', 'rsvp.submit', 'guest_group', g.id::text, jsonb_build_object('status', p_status, 'total', total, 'via', p_via));
  perform pg_notify('rsvp_changed', json_build_object('workspace_id', g.workspace_id, 'group_id', g.id)::text);
  return jsonb_build_object('ok', true, 'status', p_status, 'total', total);
end $$;

revoke all on function rsvp_get(text), rsvp_submit(text, rsvp_status, int, int, text, text, text) from public;
grant execute on function rsvp_get(text), rsvp_submit(text, rsvp_status, int, int, text, text, text) to anon, authenticated, service_role;

-- Optimistic-concurrency guest edit (TEST 05). Returns new version or raises 'version_conflict'.
create or replace function update_group(p_id uuid, p_expected_version int, p_patch jsonb) returns int
language plpgsql security invoker set search_path = public as $$
declare v int;
begin
  update guest_groups set
    display_name = coalesce(p_patch->>'display_name', display_name),
    max_attendees = coalesce((p_patch->>'max_attendees')::int, max_attendees),
    notes = coalesce(p_patch->>'notes', notes),
    manually_edited_fields = (select array(select distinct unnest(manually_edited_fields || array(select jsonb_object_keys(p_patch))))),
    version = version + 1, updated_at = now()
  where id = p_id and version = p_expected_version and deleted_at is null
  returning version into v;
  if v is null then raise exception 'version_conflict' using errcode = 'P0002'; end if;
  return v;
end $$;

-- Emergency stop (workspace). Cancels queued sends + calls immediately.
create or replace function stop_all_automations(ws uuid) returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if not has_cap(ws, 'automations.stop') then raise exception 'forbidden' using errcode = '42501'; end if;
  update wedding_workspaces set automations_stopped = true where id = ws;
  update jobs set status = 'cancelled', updated_at = now() where workspace_id = ws and status = 'queued';
  get diagnostics n = row_count;
  perform audit(ws, 'automations.stop', 'workspace', ws::text, jsonb_build_object('cancelled_jobs', n));
  return n;
end $$;

-- Queue: claim ready jobs atomically; expired locks are reclaimable (worker crash / restart, TEST 11).
create or replace function claim_jobs(p_worker text, p_limit int, p_lease_sec int default 60)
returns setof jobs language sql security definer set search_path = public as $$
  update jobs j set status = 'running', locked_by = p_worker, locked_until = now() + make_interval(secs => p_lease_sec),
                    attempts = attempts + 1, updated_at = now()
  where j.id in (
    select id from jobs
     where (status = 'queued' and run_at <= now()) or (status = 'running' and locked_until < now())
     order by run_at for update skip locked limit p_limit)
  returning j.* $$;
revoke all on function claim_jobs(text,int,int) from public, anon, authenticated;
grant execute on function claim_jobs(text,int,int) to service_role;
revoke all on function stop_all_automations(uuid) from public, anon;
grant execute on function create_workspace(text,text,wedding_side), join_workspace(text), stop_all_automations(uuid), update_group(uuid,int,jsonb) to authenticated;
revoke all on function create_workspace(text,text,wedding_side), join_workspace(text) from anon;
