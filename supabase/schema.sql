create table if not exists public.projects (
  id text primary key,
  title text not null,
  provider text not null default 'heuristic',
  clips jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

alter table public.projects enable row level security;

drop policy if exists "Service role can manage projects" on public.projects;
create policy "Service role can manage projects"
on public.projects
for all
using (auth.role() = 'service_role')
with check (auth.role() = 'service_role');

