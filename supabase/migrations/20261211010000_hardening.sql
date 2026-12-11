-- Hardening after a security review.
-- 1. Bound what a browser may store in a workspace. The knowledge base is sent to OpenAI on
--    every graded comment, so an unbounded field was a way to run up the bill.
--    NOT VALID: applies to every new write without failing on rows that already exist.
alter table public.workspaces
  add constraint workspaces_text_bounds check (
    char_length(product_name) <= 120 and char_length(kb_product) <= 12000 and char_length(kb_voice) <= 3000
    and char_length(kb_rules) <= 4000 and char_length(reply_signature) <= 120 and char_length(timezone) <= 64
  ) not valid,
  add constraint workspaces_number_bounds check (
    min_delay_s between 0 and 86400 and max_delay_s between 0 and 172800
    and max_replies_per_hour between 0 and 120 and risk_threshold between 0 and 100
    and quiet_start between 0 and 23 and quiet_end between 0 and 23
  ) not valid;

alter table public.comments
  add constraint comments_reply_bounds check (reply_text is null or char_length(reply_text) <= 2200) not valid;

-- 2. One daily ceiling for the public demo, shared by all visitors. Only edge functions can use it.
create table public.demo_usage (
  day date primary key,
  n int not null default 0
);
alter table public.demo_usage enable row level security;
revoke all on public.demo_usage from anon, authenticated;

create or replace function public.peitho_demo_slot(cap int)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  used int;
begin
  insert into public.demo_usage as u (day, n) values ((now() at time zone 'utc')::date, 1)
  on conflict (day) do update set n = u.n + 1
  returning n into used;
  return used <= cap;
end $$;

revoke execute on function public.peitho_demo_slot(int) from public, anon, authenticated;
grant execute on function public.peitho_demo_slot(int) to service_role;
