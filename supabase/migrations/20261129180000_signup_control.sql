-- Instance-wide sign-up control.
--
-- Supabase Auth exposes sign-up through a public API, so an app-level switch
-- alone could be bypassed. This enforces the setting in the database: a
-- trigger on auth.users rejects new accounts while sign-ups are closed, unless
-- the email has a pending invitation (so invited people can still register).
--
-- Organization owners are not trusted with this setting: any stranger who signs
-- up becomes the owner of their own organization. A separate instance_admins
-- table decides who can change it. The first account ever created becomes an
-- instance admin, and the earliest existing account is backfilled below.

create table public.app_settings (
  singleton boolean primary key default true check (singleton),
  signups_enabled boolean not null default true
);
insert into public.app_settings default values;

create table public.instance_admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

-- Both tables are only reachable through the functions below.
alter table public.app_settings enable row level security;
alter table public.instance_admins enable row level security;
revoke all on public.app_settings from anon, authenticated;
revoke all on public.instance_admins from anon, authenticated;

insert into public.instance_admins (user_id)
select id from auth.users order by created_at limit 1
on conflict do nothing;

create function public.signups_enabled()
returns boolean language sql stable security definer set search_path = '' as $$
  select s.signups_enabled from public.app_settings s;
$$;

create function public.is_instance_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.instance_admins where user_id = auth.uid()
  );
$$;

create function public.set_signups_enabled(enabled boolean)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or not exists (
    select 1 from public.instance_admins where user_id = auth.uid()
  ) then
    raise exception 'Only an instance admin can change sign-up settings';
  end if;
  -- The API enforces a WHERE clause on every UPDATE (pg-safeupdate).
  update public.app_settings set signups_enabled = enabled where singleton;
  return enabled;
end;
$$;

revoke all on function public.signups_enabled() from public;
revoke all on function public.is_instance_admin() from public;
revoke all on function public.set_signups_enabled(boolean) from public;
-- The login page reads the flag before anyone is signed in.
grant execute on function public.signups_enabled() to anon, authenticated;
grant execute on function public.is_instance_admin() to authenticated;
grant execute on function public.set_signups_enabled(boolean) to authenticated;

create function public.enforce_signup_policy()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (select s.signups_enabled from public.app_settings s)
    -- An empty instance can always create its first account.
    or not exists (select 1 from auth.users)
    or exists (
      select 1 from public.organization_invitations i
      where i.email = lower(trim(new.email))
        and i.accepted_at is null
        and i.expires_at > now()
    )
  then
    return new;
  end if;
  raise exception 'Sign-ups are by invitation only';
end;
$$;

create function public.bootstrap_instance_admin()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.instance_admins (user_id)
  select new.id
  where not exists (select 1 from public.instance_admins);
  return new;
end;
$$;

revoke all on function public.enforce_signup_policy() from public;
revoke all on function public.bootstrap_instance_admin() from public;
grant execute on function public.enforce_signup_policy() to supabase_auth_admin;
grant execute on function public.bootstrap_instance_admin() to supabase_auth_admin;

create trigger enforce_signup_policy
before insert on auth.users
for each row execute function public.enforce_signup_policy();

create trigger bootstrap_instance_admin
after insert on auth.users
for each row execute function public.bootstrap_instance_admin();
