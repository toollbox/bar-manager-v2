-- Shots, cans and glasses: one product served on its own, without a recipe.
-- They share the production tables, so history, reports and totals count them.

-- A production without a cocktail is a product served directly.
alter table public.cocktail_productions alter column cocktail_id drop not null;

create or replace function public.snapshot_production()
returns trigger language plpgsql set search_path = '' as $$
begin
  -- A direct serving brings its own name.
  if new.cocktail_id is not null then
    select name into new.cocktail_name from public.cocktails where id = new.cocktail_id;
  end if;
  return new;
end;
$$;

create or replace function public.snapshot_production_ingredient()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.cocktail_ingredient_id is null then
    select i.name, i.base_unit, p.brand || ' ' || p.name,
           new.quantity_used / production.quantity, 'require_product'
    into new.ingredient_name, new.base_unit, new.product_label,
         new.recipe_quantity, new.recipe_policy
    from public.cocktail_productions production
    join public.inventory_products p on p.id = new.inventory_product_id
      and p.organization_id = production.organization_id
    join public.ingredients i on i.id = p.ingredient_id
    where production.id = new.production_id and production.cocktail_id is null
      and i.is_active and p.is_active;
  else
    select i.name, i.base_unit, p.brand || ' ' || p.name,
           ci.quantity_in_base_unit, ci.selection_policy
    into new.ingredient_name, new.base_unit, new.product_label,
         new.recipe_quantity, new.recipe_policy
    from public.cocktail_ingredients ci
    join public.ingredients i on i.id = ci.ingredient_id
    join public.inventory_products p on p.id = new.inventory_product_id
      and p.ingredient_id = ci.ingredient_id and p.organization_id = ci.organization_id
    where ci.id = new.cocktail_ingredient_id and i.is_active and p.is_active;
  end if;
  if not found then raise exception 'A selected ingredient or product is not eligible for this recipe'; end if;
  return new;
end;
$$;

create function public.serve_product(
  target_organization_id uuid,
  target_location_id uuid,
  target_product_id uuid,
  serving_kind text,
  serving_amount numeric,
  serving_count integer,
  request_id uuid
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  new_production_id uuid;
  product_label text;
  current_quantity numeric;
  request jsonb;
  previous public.cocktail_productions%rowtype;
begin
  if auth.uid() is null or not public.is_organization_member(target_organization_id) then
    raise exception 'Not authorized';
  end if;
  if request_id is null then raise exception 'A request id is required'; end if;
  if serving_kind is null or serving_kind not in ('shot', 'double', 'glass', 'can', 'bottle', 'custom') then
    raise exception 'Unknown serving';
  end if;
  if serving_count is null or serving_count < 1 or serving_count > 100 then
    raise exception 'Quantity must be between 1 and 100';
  end if;
  if serving_amount is null or not (serving_amount > 0 and serving_amount <= 10000) then
    raise exception 'Serving amount is not valid';
  end if;

  request := jsonb_build_object('product', target_product_id, 'kind', serving_kind,
    'amount', serving_amount, 'count', serving_count, 'location', target_location_id);
  -- A repeated request (double tap, lost connection) is recorded once.
  perform pg_advisory_xact_lock(hashtextextended(request_id::text, 2));
  select * into previous from public.cocktail_productions
    where organization_id = target_organization_id and cocktail_productions.request_id = serve_product.request_id;
  if found then
    if previous.request_selections is distinct from request then
      raise exception 'Request already used with different selections';
    end if;
    return previous.id;
  end if;

  select p.brand || ' ' || p.name into product_label
  from public.inventory_products p
  join public.ingredients i on i.id = p.ingredient_id
  join public.location_products lp on lp.inventory_product_id = p.id
    and lp.location_id = target_location_id
  join public.locations l on l.id = lp.location_id
    and l.organization_id = target_organization_id
  where p.id = target_product_id and p.organization_id = target_organization_id
    and p.is_active and i.is_active and lp.is_available and i.base_unit in ('ml', 'each');
  if not found then raise exception 'Product is not eligible to serve here'; end if;

  select quantity into current_quantity from public.inventory_balances
    where location_id = target_location_id and inventory_product_id = target_product_id
    for update;
  if current_quantity is null or current_quantity < serving_amount * serving_count then
    raise exception 'Insufficient inventory for this product';
  end if;

  insert into public.cocktail_productions (
    organization_id, location_id, cocktail_id, cocktail_name, quantity,
    performed_by, request_id, request_selections
  ) values (
    target_organization_id, target_location_id, null,
    product_label || case when serving_kind = 'custom' then '' else ' (' || serving_kind || ')' end,
    serving_count, auth.uid(), request_id, request
  ) returning id into new_production_id;

  insert into public.cocktail_production_ingredients (
    production_id, inventory_product_id, quantity_used
  ) values (new_production_id, target_product_id, serving_amount * serving_count);

  insert into public.inventory_movements (
    organization_id, location_id, inventory_product_id, movement_type,
    quantity_delta, reference_type, reference_id, performed_by
  ) values (
    target_organization_id, target_location_id, target_product_id, 'drink_production',
    -(serving_amount * serving_count), 'cocktail_production', new_production_id, auth.uid()
  );

  return new_production_id;
end;
$$;
revoke all on function public.serve_product(uuid, uuid, uuid, text, numeric, integer, uuid) from public;
grant execute on function public.serve_product(uuid, uuid, uuid, text, numeric, integer, uuid) to authenticated;
comment on function public.serve_product(uuid, uuid, uuid, text, numeric, integer, uuid)
  is 'Serves a product without a recipe (shot, glass, can), deducting stock and recording history once per request.';
