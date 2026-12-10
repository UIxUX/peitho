-- Scheduling: pg_cron wakes the dispatcher every minute (posts replies that are due)
-- and the Meta sync every five minutes. The shared secret is generated here, lives only
-- in Supabase Vault, and the edge functions verify it through peitho_check_cron().

create extension if not exists pg_cron with schema pg_catalog;
create extension if not exists pg_net with schema extensions;

do $$
begin
  if not exists (select 1 from vault.secrets where name = 'peitho_cron_secret') then
    perform vault.create_secret(encode(extensions.gen_random_bytes(24), 'hex'), 'peitho_cron_secret');
  end if;
  if not exists (select 1 from vault.secrets where name = 'peitho_project_url') then
    -- Change this if you deploy your own copy.
    perform vault.create_secret('https://geywndbnkmwypztulkyi.supabase.co', 'peitho_project_url');
  end if;
end $$;

create or replace function public.peitho_call(fn text, payload jsonb default '{}'::jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  base text;
  secret text;
begin
  select decrypted_secret into base from vault.decrypted_secrets where name = 'peitho_project_url';
  select decrypted_secret into secret from vault.decrypted_secrets where name = 'peitho_cron_secret';
  if base is null or secret is null then
    return;
  end if;
  perform net.http_post(
    url := base || '/functions/v1/' || fn,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', secret),
    body := payload
  );
end $$;

create or replace function public.peitho_check_cron(candidate text)
returns boolean
language sql
security definer
set search_path = ''
as $$
  select exists (
    select 1 from vault.decrypted_secrets
    where name = 'peitho_cron_secret' and decrypted_secret = candidate
  );
$$;

revoke execute on function public.peitho_call(text, jsonb) from public, anon, authenticated;
revoke execute on function public.peitho_check_cron(text) from public, anon, authenticated;
grant execute on function public.peitho_check_cron(text) to service_role;

select cron.schedule('peitho-dispatch', '* * * * *', $$select public.peitho_call('dispatch')$$);
select cron.schedule('peitho-meta-sync', '*/5 * * * *', $$select public.peitho_call('meta', '{"action":"sync_all"}'::jsonb)$$);
