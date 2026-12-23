-- One product per brand, name and variant in a workspace, ignoring case and
-- surrounding spaces. The original unique constraint never matched products
-- without a variant, because it treats empty variants as different.
create unique index inventory_products_unique_label
  on public.inventory_products (
    organization_id,
    lower(trim(brand)),
    lower(trim(name)),
    lower(trim(coalesce(variant, '')))
  );

-- Let an edit change the barcode too.
drop function public.update_inventory_product(
  uuid, uuid, uuid, text, text, numeric, numeric, numeric, numeric, text, text
);

create function public.update_inventory_product(
  target_organization_id uuid, target_location_id uuid, target_product_id uuid,
  product_brand text, product_name text, product_bottle_size numeric,
  product_cost numeric, product_reorder_point numeric, product_target_stock numeric,
  product_image_url text default null, product_stock_unit text default null,
  product_barcode text default null
) returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.has_organization_role(target_organization_id, array['owner','manager']::public.app_role[]) then
    raise exception 'Not authorized';
  end if;
  if not exists (select 1 from public.locations where id = target_location_id and organization_id = target_organization_id) then
    raise exception 'Location not found';
  end if;
  update public.inventory_products set brand = trim(product_brand), name = trim(product_name),
    stock_unit = coalesce(product_stock_unit, stock_unit), bottle_size = product_bottle_size, default_cost = product_cost, image_url = nullif(product_image_url, ''),
    -- Left out (null) keeps the saved barcode; an empty text removes it.
    barcode = case when product_barcode is null then barcode else nullif(trim(product_barcode), '') end
  where id = target_product_id and organization_id = target_organization_id;
  if not found then raise exception 'Product not found'; end if;
  insert into public.location_products(location_id, inventory_product_id, reorder_point, target_stock)
  values(target_location_id, target_product_id, product_reorder_point, product_target_stock)
  on conflict(location_id, inventory_product_id) do update set
    reorder_point = excluded.reorder_point, target_stock = excluded.target_stock;
end;
$$;
revoke all on function public.update_inventory_product(uuid,uuid,uuid,text,text,numeric,numeric,numeric,numeric,text,text,text) from public;
grant execute on function public.update_inventory_product(uuid,uuid,uuid,text,text,numeric,numeric,numeric,numeric,text,text,text) to authenticated;
