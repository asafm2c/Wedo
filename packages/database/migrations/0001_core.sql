-- WEDO core schema. Tenancy boundary = workspace. Every tenant table carries workspace_id
-- and is protected by RLS. Writes that cross trust boundaries (anonymous RSVP, workers,
-- voice tools) go through SECURITY DEFINER functions with narrow contracts.
create extension if not exists pgcrypto;

create type member_role as enum ('OWNER','CO_OWNER','EDITOR','CONTRIBUTOR','VIEWER');
create type rsvp_status as enum ('pending','attending','declined','maybe');
create type delivery_status as enum ('not_sent','queued','sent','delivered','failed','read');
create type wedding_side as enum ('groom','bride','shared');
create type event_status as enum ('active','cancelled','completed');
create type channel as enum ('whatsapp','sms','voice','manual_link');
create type consent_status as enum ('granted','attested','unknown','revoked');
create type job_status as enum ('queued','running','done','failed','dead','cancelled');

create table user_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null check (length(display_name) between 1 and 80),
  locale text not null default 'he',
  created_at timestamptz not null default now()
);

create table devices (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  platform text not null check (platform in ('ios','android','web')),
  push_token text,
  last_seen_at timestamptz not null default now()
);

create table wedding_workspaces (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(name) between 1 and 120),
  created_by uuid not null references auth.users(id),
  automations_stopped boolean not null default false,
  deleted_at timestamptz,
  created_at timestamptz not null default now()
);

create table workspace_members (
  workspace_id uuid not null references wedding_workspaces(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role member_role not null,
  relation text, -- 'groom' | 'bride' | 'mother_of_bride' | 'planner' ...
  side wedding_side,
  grants text[] not null default '{}',
  revokes text[] not null default '{}',
  joined_at timestamptz not null default now(),
  primary key (workspace_id, user_id)
);
create index on workspace_members(user_id);

create table workspace_invitations (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references wedding_workspaces(id) on delete cascade,
  code_hash text not null unique, -- sha256 of the join code/link secret
  role member_role not null check (role <> 'OWNER'),
  relation text,
  side wedding_side,
  created_by uuid not null references auth.users(id),
  expires_at timestamptz not null,
  max_uses int not null default 1 check (max_uses between 1 and 20),
  uses int not null default 0,
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);

create table events (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references wedding_workspaces(id) on delete cascade,
  title text not null,
  bride_name text not null,
  groom_name text not null,
  starts_at timestamptz not null,
  reception_at timestamptz,
  chuppah_at timestamptz,
  timezone text not null default 'Asia/Jerusalem',
  venue_name text,
  venue_address text,
  venue_lat double precision,
  venue_lng double precision,
  rsvp_closes_at timestamptz, -- null => starts_at
  allow_children boolean not null default true,
  status event_status not null default 'active',
  settings jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index on events(workspace_id);

create table guest_categories (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references wedding_workspaces(id) on delete cascade,
  name text not null,
  color text not null default '#B8A27A',
  side wedding_side,
  sort int not null default 0,
  unique (workspace_id, name)
);

-- An invitation unit (household / family / single). RSVP lives here.
create table guest_groups (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references wedding_workspaces(id) on delete cascade,
  event_id uuid not null references events(id) on delete cascade,
  display_name text not null check (length(display_name) between 1 and 120),
  side wedding_side not null,
  max_attendees int not null default 2 check (max_attendees between 1 and 50),
  invitation_status delivery_status not null default 'not_sent',
  invitation_sent_at timestamptz,
  rsvp_status rsvp_status not null default 'pending',
  adults int not null default 0 check (adults >= 0),
  children int not null default 0 check (children >= 0),
  dietary text,
  guest_note text,
  responded_at timestamptz,
  maybe_follow_up_at timestamptz,
  reminders_sent int not null default 0,
  reminders_paused boolean not null default false,
  last_contact_at timestamptz,
  contact_attempts int not null default 0,
  needs_manual boolean not null default false,
  notes text, -- couple's private notes; never shown to the guest
  manually_edited_fields text[] not null default '{}',
  version int not null default 1, -- optimistic concurrency (TEST 05)
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint attendees_within_quota check (adults + children <= max_attendees),
  constraint counts_match_status check (rsvp_status = 'attending' or (adults = 0 and children = 0))
);
create index on guest_groups(workspace_id, event_id) where deleted_at is null;
create index on guest_groups(event_id, rsvp_status) where deleted_at is null;

-- People inside a group (optional granularity: names, child flag).
create table guests (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references wedding_workspaces(id) on delete cascade,
  group_id uuid not null references guest_groups(id) on delete cascade,
  first_name text,
  last_name text,
  display_name text not null,
  is_child boolean not null default false,
  created_at timestamptz not null default now()
);
create index on guests(group_id);

create table guest_phone_numbers (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references wedding_workspaces(id) on delete cascade,
  group_id uuid not null references guest_groups(id) on delete cascade,
  raw text not null,
  e164 text not null check (e164 ~ '^\+[1-9][0-9]{6,14}$'),
  is_primary boolean not null default true,
  created_at timestamptz not null default now(),
  unique (group_id, e164)
);
-- Not unique per workspace on purpose: households may legitimately share a number (TEST 21).
create index on guest_phone_numbers(workspace_id, e164);

create table guest_sources (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references wedding_workspaces(id) on delete cascade,
  group_id uuid not null references guest_groups(id) on delete cascade,
  added_by uuid not null references auth.users(id),
  source text not null check (source in ('ios_contacts','android_contacts','csv','excel','vcf','manual','paste','family_device','demo')),
  import_session_id uuid,
  created_at timestamptz not null default now(),
  unique (group_id, added_by, source)
);
create index on guest_sources(added_by, group_id);

create table guest_category_links (
  group_id uuid not null references guest_groups(id) on delete cascade,
  category_id uuid not null references guest_categories(id) on delete cascade,
  workspace_id uuid not null references wedding_workspaces(id) on delete cascade,
  primary key (group_id, category_id)
);

create table import_sessions (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references wedding_workspaces(id) on delete cascade,
  user_id uuid not null references auth.users(id),
  source text not null,
  counts jsonb not null default '{}'::jsonb, -- preview counts only; contact data stays on device
  committed_at timestamptz,
  created_at timestamptz not null default now()
);

create table swipe_decisions (
  workspace_id uuid not null references wedding_workspaces(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  contact_hash text not null, -- HMAC of e164 on device; raw address book is never uploaded
  decision text not null check (decision in ('invite','skip','later')),
  decided_at timestamptz not null default now(),
  primary key (workspace_id, user_id, contact_hash)
);

create table rsvp_tokens (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references wedding_workspaces(id) on delete cascade,
  group_id uuid not null references guest_groups(id) on delete cascade,
  token_hash text not null unique, -- sha256 hex; raw token only ever in the guest's link
  expires_at timestamptz,
  revoked_at timestamptz,
  last_used_at timestamptz,
  created_at timestamptz not null default now()
);
create index on rsvp_tokens(group_id);

create table rsvp_history (
  id bigint generated always as identity primary key,
  workspace_id uuid not null references wedding_workspaces(id) on delete cascade,
  group_id uuid not null references guest_groups(id) on delete cascade,
  status rsvp_status not null,
  adults int not null,
  children int not null,
  via text not null check (via in ('web','voice_ai','manual','whatsapp_reply','sms_reply')),
  actor uuid, -- member id for manual changes
  created_at timestamptz not null default now()
);
create index on rsvp_history(group_id, created_at desc);

create table communication_consents (
  workspace_id uuid not null references wedding_workspaces(id) on delete cascade,
  group_id uuid not null references guest_groups(id) on delete cascade,
  channel channel not null,
  status consent_status not null,
  basis text, -- 'guest_opt_in_web' | 'couple_attestation' | 'reply_stop' ...
  recorded_by uuid,
  updated_at timestamptz not null default now(),
  primary key (group_id, channel)
);

-- Global opt-out by phone, per workspace (a STOP must stick even if the group is re-imported).
create table opt_outs (
  workspace_id uuid not null references wedding_workspaces(id) on delete cascade,
  e164 text not null,
  channel channel, -- null => all channels
  created_at timestamptz not null default now(),
  unique nulls not distinct (workspace_id, e164, channel)
);

create table message_templates (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references wedding_workspaces(id) on delete cascade,
  kind text not null check (kind in ('invite','reminder','thanks')),
  channel channel not null,
  body text not null check (length(body) <= 2000),
  created_at timestamptz not null default now()
);

create table message_campaigns (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references wedding_workspaces(id) on delete cascade,
  event_id uuid not null references events(id) on delete cascade,
  kind text not null check (kind in ('invite','reminder')),
  channel channel not null,
  template_body text not null,
  approved_by uuid not null references auth.users(id),
  approved_at timestamptz not null default now(),
  recipient_count int not null,
  estimated_cost_agorot int not null,
  cost_cap_agorot int not null,
  status text not null default 'scheduled' check (status in ('scheduled','running','completed','stopped')),
  scheduled_for timestamptz not null default now()
);

create table messages (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references wedding_workspaces(id) on delete cascade,
  group_id uuid not null references guest_groups(id) on delete cascade,
  campaign_id uuid references message_campaigns(id) on delete set null,
  kind text not null check (kind in ('invite','reminder','thanks')),
  channel channel not null,
  to_e164 text not null,
  body text not null,
  idempotency_key text not null unique, -- e.g. invite:{group}:{campaign} / reminder:{group}:{n}
  status delivery_status not null default 'queued',
  provider text,
  provider_message_id text,
  cost_agorot int not null default 0,
  error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (provider, provider_message_id)
);
create index on messages(workspace_id, created_at desc);

create table message_attempts (
  id bigint generated always as identity primary key,
  message_id uuid not null references messages(id) on delete cascade,
  attempt int not null,
  outcome text not null,
  error text,
  created_at timestamptz not null default now()
);

create table webhook_events (
  provider text not null,
  external_id text not null,
  received_at timestamptz not null default now(),
  primary key (provider, external_id) -- TEST 13: duplicate webhook is a no-op
);

-- Durable job queue (Postgres SKIP LOCKED). Status 'dead' == dead-letter queue.
create table jobs (
  id bigint generated always as identity primary key,
  workspace_id uuid references wedding_workspaces(id) on delete cascade,
  kind text not null,
  payload jsonb not null default '{}'::jsonb,
  dedupe_key text unique,
  run_at timestamptz not null default now(),
  status job_status not null default 'queued',
  attempts int not null default 0,
  max_attempts int not null default 5,
  locked_by text,
  locked_until timestamptz,
  last_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index jobs_ready on jobs(run_at) where status = 'queued';

create table ai_calls (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references wedding_workspaces(id) on delete cascade,
  group_id uuid not null references guest_groups(id) on delete cascade,
  status text not null default 'scheduled' check (status in ('scheduled','in_progress','completed','failed','cancelled')),
  outcome text,
  duration_sec int,
  cost_agorot int not null default 0,
  transcript_summary text, -- no raw recording by default
  needs_review boolean not null default false,
  scheduled_for timestamptz not null,
  created_at timestamptz not null default now()
);

create table call_campaigns (
  event_id uuid primary key references events(id) on delete cascade,
  workspace_id uuid not null references wedding_workspaces(id) on delete cascade,
  enabled boolean not null default false,
  approved_by uuid references auth.users(id),
  budget_agorot int not null default 0,
  spent_agorot int not null default 0,
  max_attempts_per_guest int not null default 2,
  window_start time not null default '10:00',
  window_end time not null default '20:00',
  starts_days_before int not null default 10
);

create table audit_logs (
  id bigint generated always as identity primary key,
  workspace_id uuid references wedding_workspaces(id) on delete cascade,
  actor uuid,
  actor_kind text not null default 'user' check (actor_kind in ('user','guest','worker','voice_ai','admin','system')),
  action text not null,
  target_type text,
  target_id text,
  meta jsonb not null default '{}'::jsonb, -- never store phone numbers or message bodies here
  created_at timestamptz not null default now()
);
create index on audit_logs(workspace_id, created_at desc);

create table system_controls (
  id boolean primary key default true check (id), -- singleton
  messaging_stopped boolean not null default false,
  calls_stopped boolean not null default false,
  updated_at timestamptz not null default now()
);
insert into system_controls default values;
