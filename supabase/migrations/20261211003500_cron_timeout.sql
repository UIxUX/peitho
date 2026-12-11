-- The five-minute comment check takes longer than pg_net's default 5 s timeout once a real
-- ad account with many ads is connected, so the scheduled call was being cut off.
-- Give scheduled calls two minutes.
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
    body := payload,
    timeout_milliseconds := 120000
  );
end $$;

revoke execute on function public.peitho_call(text, jsonb) from public, anon, authenticated;
