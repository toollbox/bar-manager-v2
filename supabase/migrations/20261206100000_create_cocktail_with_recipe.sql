-- Create a cocktail and its whole recipe in one step, all or nothing.
--
-- Runs as the caller (security invoker), so the same row-level security that
-- guards direct inserts into cocktails and cocktail_ingredients applies: only
-- owners and managers can use it, and the existing foreign keys still require
-- every ingredient and preferred product to belong to the bar and to match.
-- If any line is rejected, the cocktail is not created either.
create function public.create_cocktail_with_recipe(
  target_organization_id uuid,
  cocktail_name text,
  cocktail_description text,
  cocktail_instructions text,
  cocktail_glassware text,
  cocktail_garnish text,
  cocktail_image_url text,
  recipe_lines jsonb
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  new_cocktail_id uuid;
  line jsonb;
begin
  if recipe_lines is null
     or jsonb_typeof(recipe_lines) <> 'array'
     or jsonb_array_length(recipe_lines) = 0 then
    raise exception 'A cocktail needs at least one ingredient';
  end if;

  insert into public.cocktails (
    organization_id, name, description, instructions, glassware, garnish, image_url
  ) values (
    target_organization_id,
    cocktail_name,
    nullif(cocktail_description, ''),
    cocktail_instructions,
    nullif(cocktail_glassware, ''),
    nullif(cocktail_garnish, ''),
    nullif(cocktail_image_url, '')
  )
  returning id into new_cocktail_id;

  for line in select * from jsonb_array_elements(recipe_lines) loop
    insert into public.cocktail_ingredients (
      organization_id, cocktail_id, ingredient_id, preferred_product_id,
      selection_policy, quantity_in_base_unit, notes
    ) values (
      target_organization_id,
      new_cocktail_id,
      (line ->> 'ingredient_id')::uuid,
      nullif(line ->> 'preferred_product_id', '')::uuid,
      (line ->> 'selection_policy')::public.recipe_selection_policy,
      (line ->> 'quantity_in_base_unit')::numeric,
      nullif(line ->> 'notes', '')
    );
  end loop;

  return new_cocktail_id;
end;
$$;

revoke all on function public.create_cocktail_with_recipe(
  uuid, text, text, text, text, text, text, jsonb
) from public;
grant execute on function public.create_cocktail_with_recipe(
  uuid, text, text, text, text, text, text, jsonb
) to authenticated;
