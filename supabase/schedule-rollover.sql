-- Run once with an administrator connection after deploying the planner function.
-- Store rollover_url (<project URL>/functions/v1/planner) and rollover_service_key
-- in Supabase Vault first. The service key must never enter frontend settings.
create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;
select cron.schedule('owner-midnight-rollover', '30 18 * * *', $$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name='rollover_url'),
    headers := jsonb_build_object(
      'Content-Type','application/json',
      'Authorization','Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name='rollover_service_key')),
    body := '{"input":{"action":"ensure"}}'::jsonb
  );
$$);
