-- Team projects, invitations, real task assignments and Kanban statuses.
-- Run once after 001_create_tasks.sql.

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null unique,
  display_name text not null default '',
  created_at timestamptz not null default now()
);

create table if not exists public.projects (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 100),
  description text not null default '',
  owner_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists public.project_members (
  project_id uuid not null references public.projects(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'member' check (role in ('owner', 'admin', 'member')),
  joined_at timestamptz not null default now(),
  primary key (project_id, user_id)
);

create table if not exists public.project_invitations (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  email text not null,
  role text not null default 'member' check (role in ('admin', 'member')),
  invited_by uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  accepted_at timestamptz,
  unique (project_id, email)
);

alter table public.tasks
  add column if not exists project_id uuid references public.projects(id) on delete set null,
  add column if not exists status text not null default 'todo'
    check (status in ('todo', 'in_progress', 'blocked', 'done'));

create table if not exists public.task_assignees (
  task_id uuid not null references public.tasks(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  assigned_at timestamptz not null default now(),
  primary key (task_id, user_id)
);

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = ''
as $$
begin
  insert into public.profiles (id, email, display_name)
  values (
    new.id,
    coalesce(new.email, ''),
    coalesce(new.raw_user_meta_data ->> 'display_name', split_part(coalesce(new.email, ''), '@', 1))
  )
  on conflict (id) do update set email = excluded.email;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert or update of email on auth.users
  for each row execute procedure public.handle_new_user();

insert into public.profiles (id, email, display_name)
select id, coalesce(email, ''), split_part(coalesce(email, ''), '@', 1)
from auth.users
on conflict (id) do update set email = excluded.email;

create or replace function public.is_project_member(target_project_id uuid)
returns boolean
language sql
stable
security definer set search_path = ''
as $$
  select exists (
    select 1 from public.project_members
    where project_id = target_project_id and user_id = (select auth.uid())
  );
$$;

create or replace function public.can_manage_project(target_project_id uuid)
returns boolean
language sql
stable
security definer set search_path = ''
as $$
  select exists (
    select 1 from public.project_members
    where project_id = target_project_id
      and user_id = (select auth.uid())
      and role in ('owner', 'admin')
  );
$$;

create or replace function public.share_project_with(target_user_id uuid)
returns boolean
language sql
stable
security definer set search_path = ''
as $$
  select target_user_id = (select auth.uid()) or exists (
    select 1
    from public.project_members mine
    join public.project_members theirs on theirs.project_id = mine.project_id
    where mine.user_id = (select auth.uid()) and theirs.user_id = target_user_id
  );
$$;

create or replace function public.add_project_owner()
returns trigger
language plpgsql
security definer set search_path = ''
as $$
begin
  insert into public.project_members (project_id, user_id, role)
  values (new.id, new.owner_id, 'owner')
  on conflict do nothing;
  return new;
end;
$$;

drop trigger if exists on_project_created on public.projects;
create trigger on_project_created
  after insert on public.projects
  for each row execute procedure public.add_project_owner();

create or replace function public.accept_project_invitation(invitation_id uuid)
returns uuid
language plpgsql
security definer set search_path = ''
as $$
declare
  invitation public.project_invitations;
begin
  select * into invitation
  from public.project_invitations
  where id = invitation_id
    and accepted_at is null
    and lower(email) = lower(coalesce((select auth.jwt() ->> 'email'), ''));

  if invitation.id is null then
    raise exception 'Pozvánka nie je platná pre prihláseného používateľa.';
  end if;

  insert into public.project_members (project_id, user_id, role)
  values (invitation.project_id, (select auth.uid()), invitation.role)
  on conflict (project_id, user_id) do update set role = excluded.role;

  update public.project_invitations set accepted_at = now() where id = invitation.id;
  return invitation.project_id;
end;
$$;

alter table public.profiles enable row level security;
alter table public.projects enable row level security;
alter table public.project_members enable row level security;
alter table public.project_invitations enable row level security;
alter table public.task_assignees enable row level security;

grant select, update on public.profiles to authenticated;
grant select, insert, update, delete on public.projects to authenticated;
grant select, insert, update, delete on public.project_members to authenticated;
grant select, insert, update, delete on public.project_invitations to authenticated;
grant select, insert, delete on public.task_assignees to authenticated;
grant execute on function public.accept_project_invitation(uuid) to authenticated;

create policy "Profiles visible to collaborators"
on public.profiles for select to authenticated
using (public.share_project_with(id));

create policy "Users update own profile"
on public.profiles for update to authenticated
using (id = (select auth.uid()))
with check (id = (select auth.uid()));

create policy "Members view projects"
on public.projects for select to authenticated
using (public.is_project_member(id));

create policy "Users create projects"
on public.projects for insert to authenticated
with check (owner_id = (select auth.uid()));

create policy "Managers update projects"
on public.projects for update to authenticated
using (public.can_manage_project(id))
with check (public.can_manage_project(id));

create policy "Owners delete projects"
on public.projects for delete to authenticated
using (owner_id = (select auth.uid()));

create policy "Members view memberships"
on public.project_members for select to authenticated
using (public.is_project_member(project_id));

create policy "Managers add memberships"
on public.project_members for insert to authenticated
with check (public.can_manage_project(project_id));

create policy "Managers update memberships"
on public.project_members for update to authenticated
using (public.can_manage_project(project_id))
with check (public.can_manage_project(project_id));

create policy "Managers remove memberships"
on public.project_members for delete to authenticated
using (public.can_manage_project(project_id) and role <> 'owner');

create policy "Managers view invitations"
on public.project_invitations for select to authenticated
using (
  public.can_manage_project(project_id)
  or lower(email) = lower(coalesce((select auth.jwt() ->> 'email'), ''))
);

create policy "Managers create invitations"
on public.project_invitations for insert to authenticated
with check (public.can_manage_project(project_id) and invited_by = (select auth.uid()));

create policy "Managers update invitations"
on public.project_invitations for update to authenticated
using (public.can_manage_project(project_id));

create policy "Managers delete invitations"
on public.project_invitations for delete to authenticated
using (public.can_manage_project(project_id));

drop policy if exists "Users can read their own tasks" on public.tasks;
drop policy if exists "Users can create their own tasks" on public.tasks;
drop policy if exists "Users can update their own tasks" on public.tasks;
drop policy if exists "Users can delete their own tasks" on public.tasks;

create policy "Users read accessible tasks"
on public.tasks for select to authenticated
using (
  user_id = (select auth.uid())
  or (project_id is not null and public.is_project_member(project_id))
);

create policy "Users create accessible tasks"
on public.tasks for insert to authenticated
with check (
  user_id = (select auth.uid())
  and (project_id is null or public.is_project_member(project_id))
);

create policy "Members update accessible tasks"
on public.tasks for update to authenticated
using (
  user_id = (select auth.uid())
  or (project_id is not null and public.is_project_member(project_id))
)
with check (
  project_id is null or public.is_project_member(project_id)
);

create policy "Creators or managers delete tasks"
on public.tasks for delete to authenticated
using (
  user_id = (select auth.uid())
  or (project_id is not null and public.can_manage_project(project_id))
);

create policy "Members view task assignments"
on public.task_assignees for select to authenticated
using (
  exists (
    select 1 from public.tasks
    where tasks.id = task_id
      and (
        tasks.user_id = (select auth.uid())
        or (tasks.project_id is not null and public.is_project_member(tasks.project_id))
      )
  )
);

create policy "Members assign project tasks"
on public.task_assignees for insert to authenticated
with check (
  exists (
    select 1 from public.tasks
    where tasks.id = task_id
      and tasks.project_id is not null
      and public.is_project_member(tasks.project_id)
  )
  and exists (
    select 1 from public.project_members
    join public.tasks on tasks.project_id = project_members.project_id
    where tasks.id = task_id and project_members.user_id = task_assignees.user_id
  )
);

create policy "Members remove task assignments"
on public.task_assignees for delete to authenticated
using (
  exists (
    select 1 from public.tasks
    where tasks.id = task_id
      and tasks.project_id is not null
      and public.is_project_member(tasks.project_id)
  )
);

create index if not exists project_members_user_idx on public.project_members (user_id);
create index if not exists project_invitations_email_idx on public.project_invitations (lower(email));
create index if not exists tasks_project_status_idx on public.tasks (project_id, status);
create index if not exists task_assignees_user_idx on public.task_assignees (user_id);
