-- Run after deploying the secured send-school-push function. Times are handled by
-- the job's due_at; pg_cron runs every five minutes, including 10:00 UTC / 19:00 KST.
create extension if not exists pg_cron;
create extension if not exists pg_net;
do $$
begin
  if not exists (select 1 from vault.decrypted_secrets where name = 'seolhwa_push_scheduler') then
    perform vault.create_secret(replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''), 'seolhwa_push_scheduler', 'Internal push scheduler credential');
  end if;
end $$;
select cron.schedule(
  'seolhwa-school-push', '*/5 * * * *',
  $job$
    select net.http_post(
      url := 'https://iqwqvjbelvkhgzltxwou.supabase.co/functions/v1/send-school-push',
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'x-calendar-push-token', (select decrypted_secret from vault.decrypted_secrets where name = 'seolhwa_push_scheduler')
      ),
      body := '{}'::jsonb
    );
  $job$
);
-- Initialize the signing key promptly, without exposing the scheduler credential.
select net.http_post(
  url := 'https://iqwqvjbelvkhgzltxwou.supabase.co/functions/v1/send-school-push',
  headers := jsonb_build_object(
    'Content-Type', 'application/json',
    'x-calendar-push-token', (select decrypted_secret from vault.decrypted_secrets where name = 'seolhwa_push_scheduler')
  ),
  body := '{}'::jsonb
);
