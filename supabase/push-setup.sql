-- Web Push storage and scheduling support. Existing calendar RLS remains unchanged.
-- The private schema is not exposed through the public API.
begin;
create schema if not exists private_push;
revoke all on schema private_push from public, anon, authenticated;

create table if not exists private_push.config (
  singleton boolean primary key default true check (singleton),
  vapid_public text not null,
  vapid_secret_id uuid not null
);
create table if not exists private_push.subscriptions (
  id uuid primary key default gen_random_uuid(),
  token_hash bytea not null unique,
  class_tag text not null check (class_tag in ('2반', '7반', '9반', '13반')),
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists private_push.jobs (
  id uuid primary key default gen_random_uuid(),
  schedule_id text not null references public.schedules(id) on delete cascade,
  kind text not null check (kind in ('created', 'reminder')),
  due_at timestamptz not null,
  created_at timestamptz not null default now(),
  unique (schedule_id, kind)
);
create table if not exists private_push.deliveries (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null references private_push.jobs(id) on delete cascade,
  subscription_id uuid not null references private_push.subscriptions(id) on delete cascade,
  sent_at timestamptz,
  claim_id uuid,
  lease_until timestamptz,
  attempts integer not null default 0,
  constraint push_deliveries_job_subscription_unique unique (job_id, subscription_id)
);
create index if not exists push_jobs_due_idx on private_push.jobs (due_at);
create index if not exists push_deliveries_ready_idx on private_push.deliveries (lease_until) where sent_at is null;
revoke all on all tables in schema private_push from public, anon, authenticated;

create or replace function public.calendar_push_public_key()
returns text language sql security definer set search_path = pg_catalog
as $$ select coalesce((select c.vapid_public from private_push.config c where c.singleton), '') $$;

create or replace function public.register_calendar_push(
  p_device_token text, p_class_tag text, p_endpoint text, p_p256dh text, p_auth text
) returns void language plpgsql security definer set search_path = pg_catalog
as $$
declare token_digest bytea;
begin
  if p_device_token is null or p_device_token !~ '^[a-f0-9]{64}$'
    or p_class_tag not in ('2반', '7반', '9반', '13반') or p_class_tag is null
    or p_endpoint is null or length(p_endpoint) > 1800
    or p_endpoint !~ '^https://(fcm[.]googleapis[.]com|updates[.]push[.]services[.]mozilla[.]com|[A-Za-z0-9-]+([.][A-Za-z0-9-]+)*[.]push[.]apple[.]com)/[A-Za-z0-9_./:%+=~-]+$'
    or p_p256dh is null or p_p256dh !~ '^[A-Za-z0-9_-]{80,100}$'
    or p_auth is null or p_auth !~ '^[A-Za-z0-9_-]{18,64}$' then
    raise exception 'invalid push subscription' using errcode = '22023';
  end if;
  token_digest := sha256(convert_to(p_device_token, 'UTF8'));
  if not exists (select 1 from private_push.subscriptions s where s.token_hash = token_digest)
    and (select count(*) from private_push.subscriptions) >= 2000 then
    raise exception 'subscription limit reached' using errcode = '54000';
  end if;
  insert into private_push.subscriptions (token_hash, class_tag, endpoint, p256dh, auth)
  values (token_digest, p_class_tag, p_endpoint, p_p256dh, p_auth)
  on conflict (token_hash) do update set
    class_tag = excluded.class_tag, endpoint = excluded.endpoint,
    p256dh = excluded.p256dh, auth = excluded.auth,
    created_at = case when private_push.subscriptions.class_tag is distinct from excluded.class_tag then now() else private_push.subscriptions.created_at end,
    updated_at = now();
end $$;

create or replace function public.unregister_calendar_push(p_device_token text)
returns void language plpgsql security definer set search_path = pg_catalog
as $$
begin
  if p_device_token is null or p_device_token !~ '^[a-f0-9]{64}$' then
    raise exception 'invalid device token' using errcode = '22023';
  end if;
  delete from private_push.subscriptions s where s.token_hash = sha256(convert_to(p_device_token, 'UTF8'));
end $$;

create or replace function private_push.queue_schedule()
returns trigger language plpgsql security definer set search_path = pg_catalog
as $$
declare reminder_at timestamptz;
begin
  if tg_op = 'UPDATE' and (old.date is distinct from new.date or old.sample is distinct from new.sample) then
    delete from private_push.jobs j where j.schedule_id = new.id and j.kind = 'reminder';
  end if;
  if new.sample then return new; end if;
  if tg_op = 'INSERT' and coalesce(new.end_date, new.date) >= (now() at time zone 'Asia/Seoul')::date then
    insert into private_push.jobs (schedule_id, kind, due_at) values (new.id, 'created', now()) on conflict do nothing;
  end if;
  reminder_at := ((new.date::timestamp - interval '1 day') + interval '19 hours') at time zone 'Asia/Seoul';
  if reminder_at > now() then
    insert into private_push.jobs (schedule_id, kind, due_at) values (new.id, 'reminder', reminder_at) on conflict do nothing;
  end if;
  return new;
end $$;
drop trigger if exists calendar_push_queue on public.schedules;
create trigger calendar_push_queue after insert or update of date, sample on public.schedules
for each row execute function private_push.queue_schedule();

-- Queue future reminders for schedules that existed before notifications were enabled.
-- Existing schedules do not produce a retroactive "new schedule" notification.
insert into private_push.jobs (schedule_id, kind, due_at)
select e.id, 'reminder', ((e.date::timestamp - interval '1 day') + interval '19 hours') at time zone 'Asia/Seoul'
from public.schedules e
where not e.sample and ((e.date::timestamp - interval '1 day') + interval '19 hours') at time zone 'Asia/Seoul' > now()
on conflict (schedule_id, kind) do nothing;

create or replace function public.calendar_push_cron_authorized(p_token text)
returns boolean language sql security definer set search_path = pg_catalog
as $$
  select coalesce(length(p_token) <= 256 and exists (
    select 1 from vault.decrypted_secrets v where v.name = 'seolhwa_push_scheduler' and v.decrypted_secret = p_token
  ), false)
$$;

create or replace function public.calendar_push_vapid_keys()
returns table(public_key text, private_key text) language sql security definer set search_path = pg_catalog
as $$
  select c.vapid_public, v.decrypted_secret from private_push.config c
  join vault.decrypted_secrets v on v.id = c.vapid_secret_id where c.singleton
$$;

create or replace function public.calendar_push_init_vapid(p_public text, p_private text)
returns table(public_key text, private_key text) language plpgsql security definer set search_path = pg_catalog
as $$
declare secret_id uuid;
begin
  if p_public is null or p_public !~ '^[A-Za-z0-9_-]{80,100}$'
    or p_private is null or p_private !~ '^[A-Za-z0-9_-]{40,50}$' then
    raise exception 'invalid key' using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(hashtext('seolhwa-push-vapid'));
  if not exists (select 1 from private_push.config c where c.singleton) then
    secret_id := vault.create_secret(p_private, 'seolhwa_push_vapid_private', 'Web push signing key');
    insert into private_push.config (singleton, vapid_public, vapid_secret_id) values (true, p_public, secret_id);
  end if;
  return query select c.vapid_public, v.decrypted_secret from private_push.config c
    join vault.decrypted_secrets v on v.id = c.vapid_secret_id where c.singleton;
end $$;

create or replace function public.calendar_push_claim(p_limit integer default 20)
returns table(delivery_id uuid, claim_id uuid, endpoint text, p256dh text, auth text, kind text, title text, start_date date, job_id uuid)
language plpgsql security definer set search_path = pg_catalog
as $$
begin
  insert into private_push.deliveries (job_id, subscription_id)
  select j.id, s.id from private_push.jobs j
  join public.schedules e on e.id = j.schedule_id
  join private_push.subscriptions s on (e.class_tag = '공통' or s.class_tag = e.class_tag)
  where j.due_at <= now() and j.due_at > now() - interval '12 hours'
    and s.created_at <= case when j.kind = 'created' then j.created_at else j.due_at end
    and not e.sample
  on conflict on constraint push_deliveries_job_subscription_unique do nothing;
  return query
  with ready as (
    select d.id from private_push.deliveries d
    join private_push.jobs j on j.id = d.job_id
    join public.schedules e on e.id = j.schedule_id
    join private_push.subscriptions s on s.id = d.subscription_id
    where d.sent_at is null and d.attempts < 5 and (d.lease_until is null or d.lease_until < now())
      and j.due_at <= now() and j.due_at > now() - interval '12 hours'
      and (e.class_tag = '공통' or s.class_tag = e.class_tag) and not e.sample
    order by j.due_at, d.id for update of d skip locked limit least(greatest(coalesce(p_limit, 20), 1), 25)
  ), claimed as (
    update private_push.deliveries d set claim_id = gen_random_uuid(), lease_until = now() + interval '5 minutes', attempts = d.attempts + 1
    from ready where d.id = ready.id returning d.id, d.claim_id, d.job_id, d.subscription_id
  )
  select c.id, c.claim_id, s.endpoint, s.p256dh, s.auth, j.kind, e.title, e.date, j.id
  from claimed c join private_push.jobs j on j.id = c.job_id
  join public.schedules e on e.id = j.schedule_id
  join private_push.subscriptions s on s.id = c.subscription_id;
end $$;

create or replace function public.calendar_push_finish(p_delivery_id uuid, p_claim_id uuid, p_result text)
returns boolean language plpgsql security definer set search_path = pg_catalog
as $$
declare subscription_id uuid;
begin
  if p_result not in ('sent', 'retry', 'expired') then return false; end if;
  if p_result = 'expired' then
    select d.subscription_id into subscription_id from private_push.deliveries d
      where d.id = p_delivery_id and d.claim_id = p_claim_id and d.sent_at is null;
    if subscription_id is null then return false; end if;
    delete from private_push.subscriptions s where s.id = subscription_id;
    return found;
  end if;
  update private_push.deliveries d set
    sent_at = case when p_result = 'sent' then now() else null end,
    claim_id = null,
    lease_until = case when p_result = 'retry' then now() + interval '5 minutes' else null end
  where d.id = p_delivery_id and d.claim_id = p_claim_id and d.sent_at is null;
  return found;
end $$;

revoke all on function public.calendar_push_public_key() from public;
revoke all on function public.register_calendar_push(text, text, text, text, text) from public;
revoke all on function public.unregister_calendar_push(text) from public;
grant execute on function public.calendar_push_public_key() to anon, authenticated;
grant execute on function public.register_calendar_push(text, text, text, text, text) to anon, authenticated;
grant execute on function public.unregister_calendar_push(text) to anon, authenticated;
revoke all on function private_push.queue_schedule() from public, anon, authenticated;
revoke all on function public.calendar_push_cron_authorized(text) from public, anon, authenticated;
revoke all on function public.calendar_push_vapid_keys() from public, anon, authenticated;
revoke all on function public.calendar_push_init_vapid(text, text) from public, anon, authenticated;
revoke all on function public.calendar_push_claim(integer) from public, anon, authenticated;
revoke all on function public.calendar_push_finish(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.calendar_push_cron_authorized(text) to service_role;
grant execute on function public.calendar_push_vapid_keys() to service_role;
grant execute on function public.calendar_push_init_vapid(text, text) to service_role;
grant execute on function public.calendar_push_claim(integer) to service_role;
grant execute on function public.calendar_push_finish(uuid, uuid, text) to service_role;
commit;
