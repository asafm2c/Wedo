-- RSVP by replying inside WhatsApp/SMS. The webhook worker (service role) never edits RSVP columns directly:
-- it calls these two functions, which apply the same rules as the guest link (quota, children, closing time).

alter table guest_groups add column awaiting_count_until timestamptz; -- "כמה תגיעו?" was asked; a bare number is an answer until then
alter table messages add column buttons jsonb;                        -- quick-reply buttons [{id,title}], provider-agnostic
alter table messages drop constraint messages_kind_check;
alter table messages add constraint messages_kind_check check (kind in ('invite','reminder','thanks','reply'));

create or replace function rsvp_submit_inbound(p_group uuid, p_status rsvp_status, p_adults int, p_children int, p_via text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare g guest_groups; e events; total int;
begin
  if p_status = 'pending' or p_via not in ('whatsapp_reply','sms_reply') then return jsonb_build_object('ok',false,'code','invalid'); end if;
  select * into g from guest_groups where id = p_group and deleted_at is null for update;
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

  update guest_groups set rsvp_status = p_status, adults = p_adults, children = p_children, responded_at = now(),
         needs_manual = false, awaiting_count_until = null, version = version + 1, updated_at = now()
   where id = g.id;
  insert into rsvp_history(workspace_id, group_id, status, adults, children, via) values (g.workspace_id, g.id, p_status, p_adults, p_children, p_via);
  if p_status in ('attending','declined') then
    update jobs set status = 'cancelled', updated_at = now()
     where status = 'queued' and kind in ('send_reminder','ai_call') and payload->>'group_id' = g.id::text;
  end if;
  insert into audit_logs(workspace_id, actor_kind, action, target_type, target_id, meta)
  values (g.workspace_id, 'guest', 'rsvp.submit', 'guest_group', g.id::text, jsonb_build_object('status', p_status, 'total', total, 'via', p_via));
  perform pg_notify('rsvp_changed', json_build_object('workspace_id', g.workspace_id, 'group_id', g.id)::text);
  return jsonb_build_object('ok', true, 'status', p_status, 'total', total);
end $$;

-- Conversation flags: 'awaiting_count' (we asked how many) or 'manual' (reply not understood → couple should handle it).
create or replace function inbound_flag(p_group uuid, p_flag text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_flag = 'awaiting_count' then
    update guest_groups set awaiting_count_until = now() + interval '24 hours' where id = p_group and deleted_at is null;
  elsif p_flag = 'manual' then
    update guest_groups set needs_manual = true, updated_at = now() where id = p_group and deleted_at is null;
    perform pg_notify('rsvp_changed', (select json_build_object('workspace_id', workspace_id, 'group_id', id)::text from guest_groups where id = p_group));
  else
    raise exception 'invalid_flag';
  end if;
end $$;

revoke all on function rsvp_submit_inbound(uuid, rsvp_status, int, int, text), inbound_flag(uuid, text) from public;
grant execute on function rsvp_submit_inbound(uuid, rsvp_status, int, int, text), inbound_flag(uuid, text) to service_role;
