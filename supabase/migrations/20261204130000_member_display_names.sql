-- Owners can set how each team member is named inside their workspace.
--
-- The name is stored per membership rather than on the person, so an owner can
-- never rename someone in the other workspaces they belong to. It overrides the
-- person's own display name, which in turn overrides their email address.
alter table public.organization_members
  add column display_name text
    check (display_name is null or char_length(btrim(display_name)) between 1 and 80);

-- The team list returns the name to show: the owner's label, else the person's
-- own display name. (Same columns as before, so no drop is needed.)
create or replace function public.team_members(target_organization_id uuid)
returns table(user_id uuid, email text, role public.app_role, display_name text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_organization_member(target_organization_id) then
    raise exception 'Not authorized';
  end if;
  return query
    select m.user_id, u.email::text, m.role,
           coalesce(m.display_name, p.display_name)
    from public.organization_members m
    join auth.users u on u.id = m.user_id
    left join public.user_preferences p on p.user_id = m.user_id
    where m.organization_id = target_organization_id
    order by coalesce(m.display_name, p.display_name, u.email::text);
end;
$$;

-- Owner-only. A blank name clears the label (the person's own name shows again).
create function public.set_member_display_name(
  target_organization_id uuid,
  target_user_id uuid,
  new_name text
)
returns void language plpgsql security definer set search_path = '' as $$
declare
  cleaned text := nullif(btrim(new_name), '');
begin
  if not public.has_organization_role(
    target_organization_id, array['owner']::public.app_role[]
  ) then
    raise exception 'Only owners can edit team members';
  end if;
  if cleaned is not null and char_length(cleaned) > 80 then
    raise exception 'Name must be 80 characters or fewer';
  end if;
  update public.organization_members
    set display_name = cleaned
    where organization_id = target_organization_id and user_id = target_user_id;
  if not found then
    raise exception 'Member not found';
  end if;
end;
$$;
revoke all on function public.set_member_display_name(uuid, uuid, text) from public;
grant execute on function public.set_member_display_name(uuid, uuid, text) to authenticated;
