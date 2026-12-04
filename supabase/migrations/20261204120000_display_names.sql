-- Optional display name per user, shown instead of the email address.
--
-- It lives next to the other personal preferences, so the app reads it with one
-- query and it is always current (unlike auth user metadata, which sits in the
-- session token until it refreshes).
alter table public.user_preferences
  add column display_name text
    check (display_name is null or char_length(btrim(display_name)) between 1 and 80);

-- The team list now also returns each member's display name.
drop function public.team_members(uuid);
create function public.team_members(target_organization_id uuid)
returns table(user_id uuid, email text, role public.app_role, display_name text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_organization_member(target_organization_id) then
    raise exception 'Not authorized';
  end if;
  return query
    select m.user_id, u.email::text, m.role, p.display_name
    from public.organization_members m
    join auth.users u on u.id = m.user_id
    left join public.user_preferences p on p.user_id = m.user_id
    where m.organization_id = target_organization_id
    order by coalesce(p.display_name, u.email::text);
end;
$$;
revoke all on function public.team_members(uuid) from public;
grant execute on function public.team_members(uuid) to authenticated;

-- A name entered on the sign-up form travels in the new account's metadata.
-- There is no session yet (email confirmation comes first), so copy it into the
-- preferences row as the account is created.
create function public.copy_signup_display_name()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  chosen text := nullif(btrim(new.raw_user_meta_data ->> 'display_name'), '');
begin
  if chosen is not null then
    insert into public.user_preferences (user_id, display_name)
    values (new.id, left(chosen, 80))
    on conflict (user_id) do update set display_name = excluded.display_name;
  end if;
  return new;
end;
$$;
revoke all on function public.copy_signup_display_name() from public;
grant execute on function public.copy_signup_display_name() to supabase_auth_admin;

create trigger copy_signup_display_name
after insert on auth.users
for each row execute function public.copy_signup_display_name();
