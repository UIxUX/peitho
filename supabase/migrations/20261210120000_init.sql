-- Peitho schema: one workspace per signed-in user, its ads, and every comment with
-- the model's grading and the action taken. Row level security keeps each workspace private.

create table public.workspaces (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null unique references auth.users (id) on delete cascade,
  -- knowledge base
  product_name text not null default '',
  kb_product text not null default '',
  kb_voice text not null default '',
  kb_rules text not null default '',
  reply_signature text not null default '',
  -- autopilot
  autopilot boolean not null default true,
  demo_speed boolean not null default true,
  min_delay_s int not null default 180,
  max_delay_s int not null default 1500,
  quiet_start int not null default 23,
  quiet_end int not null default 7,
  timezone text not null default 'UTC',
  max_replies_per_hour int not null default 12,
  risk_threshold int not null default 70,
  abuse_action text not null default 'delete' check (abuse_action in ('hide', 'delete')),
  risk_action text not null default 'hide' check (risk_action in ('hide', 'delete', 'review')),
  -- circuit breaker: set when Meta answers with a rate-limit or spam warning
  paused_until timestamptz,
  created_at timestamptz not null default now()
);

create table public.ads (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  source text not null default 'demo' check (source in ('demo', 'meta')),
  platform text not null default 'facebook' check (platform in ('facebook', 'instagram')),
  name text not null,
  headline text,
  body text,
  cta text,
  permalink text,
  meta_ad_id text,
  meta_object_id text, -- Page post id (facebook) or IG media id (instagram)
  page_id text,
  created_at timestamptz not null default now(),
  unique (workspace_id, meta_ad_id, platform)
);

create table public.comments (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  ad_id uuid not null references public.ads (id) on delete cascade,
  source text not null default 'demo' check (source in ('demo', 'meta')),
  platform text not null default 'facebook' check (platform in ('facebook', 'instagram')),
  meta_comment_id text,
  author_name text not null default 'Someone',
  message text not null,
  created_at timestamptz not null default now(),
  -- grading
  category text,
  sentiment text,
  risk_score int check (risk_score between 0 and 100),
  risk_reason text,
  -- action
  action text check (action in ('reply', 'hide', 'delete', 'none')),
  status text not null default 'analyzing'
    check (status in ('analyzing', 'scheduled', 'needs_review', 'replied', 'hidden', 'deleted', 'ignored', 'failed')),
  reply_text text,
  scheduled_for timestamptz,
  acted_at timestamptz,
  meta_reply_id text,
  error text,
  unique (workspace_id, meta_comment_id)
);

create index comments_workspace_created on public.comments (workspace_id, created_at desc);
create index comments_due on public.comments (scheduled_for) where status = 'scheduled';

-- Meta tokens. RLS is on with no policies, so only the edge functions (secret key) can read them.
create table public.meta_connections (
  workspace_id uuid primary key references public.workspaces (id) on delete cascade,
  fb_user_id text,
  fb_user_name text,
  user_token text not null,
  token_expires_at timestamptz,
  ad_account_id text,
  ad_accounts jsonb not null default '[]',
  pages jsonb not null default '[]', -- [{ id, name, access_token, ig_id, ig_username }]
  last_synced_at timestamptz,
  last_error text,
  created_at timestamptz not null default now()
);

create table public.oauth_states (
  state text primary key,
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  created_at timestamptz not null default now()
);

alter table public.workspaces enable row level security;
alter table public.ads enable row level security;
alter table public.comments enable row level security;
alter table public.meta_connections enable row level security;
alter table public.oauth_states enable row level security;

create policy "read own workspace" on public.workspaces
  for select to authenticated using (owner = (select auth.uid()));
create policy "update own workspace" on public.workspaces
  for update to authenticated using (owner = (select auth.uid())) with check (owner = (select auth.uid()));

create policy "read own ads" on public.ads
  for select to authenticated
  using (workspace_id in (select id from public.workspaces where owner = (select auth.uid())));

create policy "read own comments" on public.comments
  for select to authenticated
  using (workspace_id in (select id from public.workspaces where owner = (select auth.uid())));
create policy "update own comments" on public.comments
  for update to authenticated
  using (workspace_id in (select id from public.workspaces where owner = (select auth.uid())))
  with check (workspace_id in (select id from public.workspaces where owner = (select auth.uid())));

-- Column-level privileges: the browser may edit the knowledge base and settings, and
-- approve / edit / moderate a comment. Everything else is written by edge functions.
revoke all on public.workspaces, public.ads, public.comments, public.meta_connections, public.oauth_states from anon, authenticated;
grant select on public.workspaces, public.ads, public.comments to authenticated;
grant update (
  product_name, kb_product, kb_voice, kb_rules, reply_signature, autopilot, demo_speed, min_delay_s, max_delay_s,
  quiet_start, quiet_end, timezone, max_replies_per_hour, risk_threshold, abuse_action, risk_action
) on public.workspaces to authenticated;
grant update (reply_text, status, scheduled_for, action) on public.comments to authenticated;

-- Live dashboard updates.
alter publication supabase_realtime add table public.comments;
