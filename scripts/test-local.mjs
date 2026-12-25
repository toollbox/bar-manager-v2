import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { fetchAll } from "../src/data/paginate.ts";

// Local-only fixtures. Credentials stay in memory and are never logged.
export function localClients() {
  const status = JSON.parse(
    execFileSync("node_modules/.bin/supabase", ["status", "-o", "json"], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }),
  );
  assert.match(status.API_URL, /^http:\/\/(127\.0\.0\.1|localhost):/);
  const options = { auth: { persistSession: false, autoRefreshToken: false } };
  return {
    admin: createClient(status.API_URL, status.SERVICE_ROLE_KEY, options),
    client: () => createClient(status.API_URL, status.ANON_KEY, options),
  };
}

export async function fixture() {
  const { admin, client } = localClients();
  const users = [],
    organizations = [];
  const cleanup = async (extraOrganizations = [], extraUsers = []) => {
    for (const organizationId of [...organizations, ...extraOrganizations]) {
      for (const table of [
        "cocktail_productions",
        "inventory_movements",
        "cocktails",
        "inventory_products",
        "ingredients",
      ]) {
        if (
          ["cocktails", "inventory_products", "ingredients"].includes(table)
        ) {
          const { data } = await admin
            .from(table)
            .select("image_path")
            .eq("organization_id", organizationId);
          const paths = (data ?? []).flatMap((item) =>
            item.image_path ? [item.image_path] : [],
          );
          if (paths.length) {
            const { error } = await admin.storage
              .from("catalog-images")
              .remove(paths);
            if (error) throw error;
          }
        }
        if (table === "cocktail_productions") {
          const { data } = await admin
            .from(table)
            .select("id")
            .eq("organization_id", organizationId);
          if (data?.length)
            await admin
              .from("cocktail_production_ingredients")
              .delete()
              .in(
                "production_id",
                data.map((p) => p.id),
              );
        }
        if (table === "inventory_products") {
          const { data } = await admin
            .from(table)
            .select("id")
            .eq("organization_id", organizationId);
          if (data?.length)
            await admin
              .from("inventory_balances")
              .delete()
              .in(
                "inventory_product_id",
                data.map((p) => p.id),
              );
        }
        const { error } = await admin
          .from(table)
          .delete()
          .eq("organization_id", organizationId);
        if (error)
          throw new Error(
            `Fixture cleanup failed (${table}): ${error.message}`,
          );
      }
      const { error } = await admin
        .from("organizations")
        .delete()
        .eq("id", organizationId);
      if (error) throw error;
    }
    for (const id of [...users, ...extraUsers]) {
      const { error } = await admin.auth.admin.deleteUser(id);
      if (error) throw error;
    }
  };
  const user = async () => {
    const email = `bar-test-${randomUUID()}@example.com`,
      password = `Test1-${randomUUID()}`;
    const { data, error } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
    });
    if (error) throw error;
    users.push(data.user.id);
    const session = client();
    const signed = await session.auth.signInWithPassword({ email, password });
    if (signed.error) throw signed.error;
    return { id: data.user.id, email, password, api: session };
  };
  const owner = await user();
  const { data: org, error } = await owner.api.rpc("create_organization", {
    organization_name: `Test bar ${randomUUID()}`,
    first_location_name: "Test main",
    location_timezone: "America/Chicago",
  });
  if (error) {
    await cleanup();
    throw error;
  }
  organizations.push(org);
  const { data: location } = await owner.api
    .from("locations")
    .select("id")
    .eq("organization_id", org)
    .single();
  return {
    admin,
    owner,
    org,
    location: location.id,
    user,
    cleanup,
    organizations,
  };
}

export async function runIntegration() {
  const f = await fixture();
  try {
    const {
      owner: { api },
      org,
      location,
    } = f;
    const seed = () =>
      api.rpc("seed_starter_bar", {
        target_organization_id: org,
        target_location_id: location,
      });
    assert.equal((await seed()).error, null);
    const { data: cocktails } = await api
      .from("cocktails")
      .select("id,name")
      .eq("organization_id", org);
    assert.equal(cocktails.length, 6);
    const mule = cocktails.find((c) => c.name === "Moscow Mule");
    const { data: lines } = await api
      .from("cocktail_ingredients")
      .select("*")
      .eq("cocktail_id", mule.id);
    const { data: products } = await api
      .from("inventory_products")
      .select("*")
      .eq("organization_id", org);
    const selections = Object.fromEntries(
      lines.map((line) => [
        line.id,
        products.find((p) => p.ingredient_id === line.ingredient_id).id,
      ]),
    );
    const first = lines[0],
      productId = selections[first.id];
    const balance = async () => {
      const { data } = await api
        .from("inventory_balances")
        .select("quantity")
        .eq("location_id", location)
        .eq("inventory_product_id", productId)
        .single();
      return Number(data.quantity);
    };

    const before = await balance();
    const direct = await api
      .from("inventory_movements")
      .insert({
        organization_id: org,
        location_id: location,
        inventory_product_id: productId,
        movement_type: "correction",
        quantity_delta: -999999,
      });
    assert.ok(direct.error, "Direct stock insert must be denied");
    const overdraw = await api.rpc("record_stock_movement", {
      target_organization_id: org,
      target_location_id: location,
      target_inventory_product_id: productId,
      stock_movement_type: "spill",
      stock_quantity_delta: -999999,
    });
    assert.ok(overdraw.error);
    assert.equal(await balance(), before);
    const invalidNumeric = await api.rpc("record_stock_movement", {
      target_organization_id: org, target_location_id: location,
      target_inventory_product_id: productId, stock_movement_type: "purchase", stock_quantity_delta: "NaN",
    });
    assert.ok(invalidNumeric.error);
    assert.equal(await balance(), before);
    console.log("PASS: direct-write bypass and negative balances blocked");

    const args = {
      target_organization_id: org,
      target_location_id: location,
      target_cocktail_id: mule.id,
      production_quantity: 1,
      product_selections: selections,
      request_id: randomUUID(),
    };
    const pours = await Promise.all([
      api.rpc("make_cocktail", args),
      api.rpc("make_cocktail", args),
    ]);
    pours.forEach((p) => assert.equal(p.error, null));
    assert.equal(pours[0].data, pours[1].data);
    assert.equal(await balance(), before - Number(first.quantity_in_base_unit));
    console.log("PASS: concurrent retries deduct inventory exactly once");

    const used = await api
      .from("cocktail_ingredients")
      .delete()
      .eq("id", first.id);
    assert.equal(used.error, null);
    const history = await api
      .from("cocktail_production_ingredients")
      .select("*")
      .eq("production_id", pours[0].data)
      .eq("inventory_product_id", productId)
      .single();
    assert.equal(history.error, null);
    assert.equal(history.data.cocktail_ingredient_id, null);
    assert.ok(
      history.data.ingredient_name &&
        history.data.product_label &&
        history.data.base_unit,
    );
    console.log(
      "PASS: removing a used recipe line preserves production snapshots",
    );

    const customLine = lines[1];
    await api
      .from("cocktail_ingredients")
      .update({ quantity_in_base_unit: 37 })
      .eq("id", customLine.id);
    await api
      .from("location_products")
      .update({ reorder_point: 10, target_stock: 20 })
      .eq("location_id", location)
      .eq("inventory_product_id", productId);
    const preservedBalance = await balance();
    assert.equal((await seed()).error, null);
    assert.equal(await balance(), preservedBalance);
    const customized = await api
      .from("cocktail_ingredients")
      .select("quantity_in_base_unit")
      .eq("id", customLine.id)
      .single();
    assert.equal(Number(customized.data.quantity_in_base_unit), 37);
    const removed = await api
      .from("cocktail_ingredients")
      .select("id")
      .eq("id", first.id);
    assert.equal(removed.data.length, 0);
    const target = await api
      .from("location_products")
      .select("target_stock")
      .eq("location_id", location)
      .eq("inventory_product_id", productId)
      .single();
    assert.equal(Number(target.data.target_stock), 20);
    console.log(
      "PASS: repeated starter load preserves custom recipes, targets, and balances",
    );

    const otherRecipe = cocktails.find((c) => c.name === "Old Fashioned");
    const { data: otherLines } = await api
      .from("cocktail_ingredients")
      .select("*")
      .eq("cocktail_id", otherRecipe.id)
      .order("id");
    const otherSelections = Object.fromEntries(
      otherLines.map((l) => [
        l.id,
        products.find((p) => p.ingredient_id === l.ingredient_id).id,
      ]),
    );
    const missingProduct = otherSelections[otherLines.at(-1).id];
    const getBalances = async () => {
      const { data, error } = await api
        .from("inventory_balances")
        .select("inventory_product_id,quantity")
        .eq("location_id", location)
        .order("inventory_product_id");
      assert.equal(error, null);
      return data;
    };
    const beforeMissing = await getBalances();
    const missingStock = Number(
      beforeMissing.find((b) => b.inventory_product_id === missingProduct)
        .quantity,
    );
    assert.equal(
      (
        await api.rpc("record_stock_movement", {
          target_organization_id: org,
          target_location_id: location,
          target_inventory_product_id: missingProduct,
          stock_movement_type: "correction",
          stock_quantity_delta: -missingStock,
        })
      ).error,
      null,
    );
    const beforeFailedPour = await getBalances();
    const failedPour = await api.rpc("make_cocktail", {
      ...args,
      target_cocktail_id: otherRecipe.id,
      product_selections: otherSelections,
      request_id: randomUUID(),
    });
    assert.ok(failedPour.error);
    assert.deepEqual(await getBalances(), beforeFailedPour);
    const { count: productionCount } = await api
      .from("cocktail_productions")
      .select("id", { count: "exact", head: true })
      .eq("location_id", location);
    assert.equal(productionCount, 1);
    console.log(
      "PASS: a missing ingredient rolls back the entire multi-ingredient pour and history",
    );

    const member = await f.user();
    const { data: invite } = await api
      .from("organization_invitations")
      .insert({ organization_id: org, email: member.email, role: "bartender" })
      .select("code")
      .single();
    const outsider = await f.user();
    assert.ok(
      (
        await outsider.api.rpc("accept_invitation", {
          invitation_code: invite.code,
        })
      ).error,
    );
    assert.equal(
      (
        await member.api.rpc("accept_invitation", {
          invitation_code: invite.code,
        })
      ).error,
      null,
    );
    assert.ok(
      (
        await member.api.rpc("record_stock_movement", {
          target_organization_id: org,
          target_location_id: location,
          target_inventory_product_id: productId,
          stock_movement_type: "purchase",
          stock_quantity_delta: 1,
        })
      ).error,
    );
    assert.ok(
      (
        await api.rpc("manage_team_member", {
          target_organization_id: org,
          target_user_id: f.owner.id,
          new_role: "bartender",
        })
      ).error,
    );
    assert.ok(
      (
        await outsider.api.rpc("production_report", {
          target_location_id: location,
          from_date: "2026-01-01",
          through_date: "2026-12-31",
        })
      ).error,
    );
    const { data: outsiderOrg } = await outsider.api.rpc(
      "create_organization",
      {
        organization_name: `Test bar ${randomUUID()}`,
        first_location_name: "Other tenant",
      },
    );
    f.organizations.push(outsiderOrg);
    const { data: outsiderLocation } = await outsider.api
      .from("locations")
      .select("id")
      .eq("organization_id", outsiderOrg)
      .single();
    assert.ok(
      (
        await api.rpc("record_stock_movement", {
          target_organization_id: org,
          target_location_id: outsiderLocation.id,
          target_inventory_product_id: productId,
          stock_movement_type: "purchase",
          stock_quantity_delta: 1,
        })
      ).error,
    );
    console.log(
      "PASS: email-bound invitations, bartender permissions, last-owner protection, and report isolation",
    );

    for (const [at_time, hours] of [
      ["2026-03-08T12:00:00Z", 23],
      ["2026-11-01T12:00:00Z", 25],
    ]) {
      const day = await api.rpc("daily_production_totals", {
        target_location_id: location,
        at_time,
      });
      assert.equal(day.error, null);
      assert.equal(
        (Date.parse(day.data.day_end) - Date.parse(day.data.day_start)) /
          3600000,
        hours,
      );
    }
    const report = await api.rpc("production_report", {
      target_location_id: location,
      from_date: "2020-01-01",
      through_date: "2020-12-31",
    });
    assert.equal(report.error, null);
    assert.equal(report.data.drinks, 0);
    console.log(
      "PASS: timezone day boundaries handle 23-hour and 25-hour days",
    );

    // A fresh one-ingredient recipe exercises competing distinct orders.
    const { data: competing } = await api
      .from("cocktails")
      .insert({
        organization_id: org,
        name: "Concurrency test",
        instructions: "Test pour",
      })
      .select("id")
      .single();
    const { data: line } = await api
      .from("cocktail_ingredients")
      .insert({
        organization_id: org,
        cocktail_id: competing.id,
        ingredient_id: first.ingredient_id,
        quantity_in_base_unit: 10,
      })
      .select("id")
      .single();
    const current = await balance();
    const adjust = await api.rpc("record_stock_movement", {
      target_organization_id: org,
      target_location_id: location,
      target_inventory_product_id: productId,
      stock_movement_type: "correction",
      stock_quantity_delta: 10 - current,
    });
    assert.equal(adjust.error, null);
    const compete = () =>
      api.rpc("make_cocktail", {
        ...args,
        target_cocktail_id: competing.id,
        product_selections: { [line.id]: productId },
        request_id: randomUUID(),
      });
    const results = await Promise.all([compete(), compete()]);
    assert.equal(results.filter((r) => !r.error).length, 1);
    assert.equal(await balance(), 0);
    console.log("PASS: competing pours cannot oversell the last serving");

    // PostgREST caps responses at max_rows (1000); fetchAll must page past it.
    const bulk = 1250;
    const inserted = await f.admin.from("ingredients").insert(
      Array.from({ length: bulk }, (_, index) => ({
        organization_id: org,
        name: `Bulk ingredient ${String(index).padStart(4, "0")}`,
        category: "Bulk",
        base_unit: "ml",
      })),
    );
    assert.equal(inserted.error, null);
    const plain = await api
      .from("ingredients")
      .select("id")
      .eq("organization_id", org)
      .eq("category", "Bulk");
    assert.equal(plain.error, null);
    assert.equal(plain.data.length, 1000, "a plain select is capped at max_rows");
    const paged = await fetchAll((from, to) =>
      api
        .from("ingredients")
        .select("id, name")
        .eq("organization_id", org)
        .eq("category", "Bulk")
        .order("name")
        .order("id")
        .range(from, to),
    );
    assert.equal(paged.error, null);
    assert.equal(paged.data.length, bulk);
    assert.equal(new Set(paged.data.map((row) => row.id)).size, bulk);
    assert.equal(paged.data[0].name, "Bulk ingredient 0000");
    assert.equal(paged.data[bulk - 1].name, `Bulk ingredient ${bulk - 1}`);
    console.log("PASS: fetchAll returns every row past the 1000-row API cap");

    // Display names: copied from sign-up metadata, editable by the owner only,
    // and returned by the team list.
    const named = await f.admin.auth.admin.createUser({
      email: `named-${randomUUID()}@example.com`,
      password: `Test1-${randomUUID()}`,
      email_confirm: true,
      user_metadata: { display_name: "  Casey Bartender  " },
    });
    assert.equal(named.error, null);
    const namedPrefs = await f.admin
      .from("user_preferences")
      .select("display_name, theme")
      .eq("user_id", named.data.user.id)
      .single();
    assert.equal(namedPrefs.data.display_name, "Casey Bartender");
    assert.equal(namedPrefs.data.theme, "warm-linen", "theme keeps its default");
    const unnamed = await f.user();
    const noPrefs = await f.admin
      .from("user_preferences")
      .select("display_name")
      .eq("user_id", unnamed.id)
      .maybeSingle();
    assert.equal(noPrefs.data, null, "no name, no row");
    // The owner sets their own name; a blank or oversized one is refused.
    assert.equal(
      (
        await f.owner.api
          .from("user_preferences")
          .upsert({ user_id: f.owner.id, display_name: "Owner Person" })
      ).error,
      null,
    );
    assert.ok(
      (
        await f.owner.api
          .from("user_preferences")
          .upsert({ user_id: f.owner.id, display_name: "x".repeat(81) })
      ).error,
      "names over 80 characters are rejected",
    );
    assert.ok(
      (
        await f.owner.api
          .from("user_preferences")
          .upsert({ user_id: f.owner.id, display_name: "   " })
      ).error,
      "blank names are rejected (clear it with null instead)",
    );
    // Nobody can change someone else's name.
    const other = await unnamed.api
      .from("user_preferences")
      .update({ display_name: "Hijacked" })
      .eq("user_id", f.owner.id)
      .select();
    assert.deepEqual(other.data, []);
    const team = await f.owner.api.rpc("team_members", {
      target_organization_id: org,
    });
    assert.equal(team.error, null);
    assert.equal(
      team.data.find((member) => member.user_id === f.owner.id).display_name,
      "Owner Person",
    );
    await f.admin.auth.admin.deleteUser(named.data.user.id);
    console.log("PASS: display names are copied at sign-up, validated, private, and listed");

    // Owner-set member names: per workspace, owner-only, never reach other orgs.
    const staff = await f.user();
    assert.equal(
      (
        await f.admin
          .from("organization_members")
          .insert({ organization_id: org, user_id: staff.id, role: "bartender" })
      ).error,
      null,
    );
    await f.admin
      .from("user_preferences")
      .upsert({ user_id: staff.id, display_name: "Own Name" });
    const listed = async () =>
      (
        await f.owner.api.rpc("team_members", { target_organization_id: org })
      ).data.find((member) => member.user_id === staff.id).display_name;
    assert.equal(await listed(), "Own Name", "their own name shows by default");
    assert.equal(
      (
        await f.owner.api.rpc("set_member_display_name", {
          target_organization_id: org,
          target_user_id: staff.id,
          new_name: "  Pat Bartender  ",
        })
      ).error,
      null,
    );
    assert.equal(await listed(), "Pat Bartender", "the owner's label wins");
    const ownPrefs = await f.admin
      .from("user_preferences")
      .select("display_name")
      .eq("user_id", staff.id)
      .single();
    assert.equal(ownPrefs.data.display_name, "Own Name", "their own name is untouched");
    // The member sees the label on their own membership, and cannot edit it.
    const ownRow = await staff.api
      .from("organization_members")
      .select("display_name")
      .eq("organization_id", org)
      .eq("user_id", staff.id)
      .single();
    assert.equal(ownRow.data.display_name, "Pat Bartender");
    assert.ok(
      (
        await staff.api.rpc("set_member_display_name", {
          target_organization_id: org,
          target_user_id: staff.id,
          new_name: "Boss",
        })
      ).error,
      "non-owners cannot set names",
    );
    assert.deepEqual(
      (
        await staff.api
          .from("organization_members")
          .update({ display_name: "Direct write" })
          .eq("user_id", staff.id)
          .select()
      ).data ?? [],
      [],
      "the table itself is not writable",
    );
    assert.ok(
      (
        await f.owner.api.rpc("set_member_display_name", {
          target_organization_id: org,
          target_user_id: staff.id,
          new_name: "x".repeat(81),
        })
      ).error,
      "over-long labels are refused",
    );
    // Another workspace's owner cannot name someone who is not in their workspace.
    const rival = await f.user();
    const { data: rivalOrg } = await rival.api.rpc("create_organization", {
      organization_name: `Test bar ${randomUUID()}`,
      first_location_name: "Rival main",
    });
    f.organizations.push(rivalOrg);
    assert.ok(
      (
        await rival.api.rpc("set_member_display_name", {
          target_organization_id: rivalOrg,
          target_user_id: staff.id,
          new_name: "Stolen",
        })
      ).error,
      "member must belong to the owner's workspace",
    );
    assert.ok(
      (
        await rival.api.rpc("set_member_display_name", {
          target_organization_id: org,
          target_user_id: staff.id,
          new_name: "Stolen",
        })
      ).error,
      "an owner of another workspace has no say here",
    );
    assert.equal(await listed(), "Pat Bartender");
    // Clearing the label falls back to their own name.
    assert.equal(
      (
        await f.owner.api.rpc("set_member_display_name", {
          target_organization_id: org,
          target_user_id: staff.id,
          new_name: "   ",
        })
      ).error,
      null,
    );
    assert.equal(await listed(), "Own Name");
    console.log("PASS: owners can name team members per workspace, and nobody else can");

    // Creating a cocktail with its whole createRecipe is all-or-nothing.
    const { data: pantryItems } = await api
      .from("ingredients")
      .select("id, name")
      .eq("organization_id", org)
      .in("name", ["Vodka", "Gin", "Lime Juice"]);
    assert.ok(pantryItems.length >= 2, "starter ingredients exist");
    const [ingA, ingB] = pantryItems;
    const { data: wrongProduct } = await api
      .from("inventory_products")
      .select("id")
      .eq("organization_id", org)
      .neq("ingredient_id", ingA.id)
      .limit(1)
      .single();
    const createRecipe = (name, lines) =>
      api.rpc("create_cocktail_with_recipe", {
        target_organization_id: org,
        cocktail_name: name,
        cocktail_description: "",
        cocktail_instructions: "Stir.",
        cocktail_glassware: "",
        cocktail_garnish: "",
        cocktail_image_url: "",
        recipe_lines: lines,
      });
    const recipeLine = (ingredient, extra = {}) => ({
      ingredient_id: ingredient.id,
      preferred_product_id: "",
      selection_policy: "any_product",
      quantity_in_base_unit: 30,
      notes: "",
      ...extra,
    });
    const countRecipes = async (name) =>
      (await f.admin.from("cocktails").select("id").eq("organization_id", org).eq("name", name))
        .data.length;
    const madeCocktail = await createRecipe("One Step", [recipeLine(ingA), recipeLine(ingB, { notes: "Fresh" })]);
    assert.equal(madeCocktail.error, null);
    const madeCocktailLines = await f.admin
      .from("cocktail_ingredients")
      .select("ingredient_id, quantity_in_base_unit, notes")
      .eq("cocktail_id", madeCocktail.data);
    assert.equal(madeCocktailLines.data.length, 2, "both lines were saved with the cocktail");
    for (const [label, name, lines] of [
      ["the same ingredient twice", "Twice", [recipeLine(ingA), recipeLine(ingA)]],
      [
        "a product that does not belong to the ingredient",
        "Mismatch",
        [
          recipeLine(ingB),
          recipeLine(ingA, { selection_policy: "prefer_product", preferred_product_id: wrongProduct.id }),
        ],
      ],
      ["a missing product for a brand rule", "No product", [recipeLine(ingA, { selection_policy: "require_product" })]],
      ["a zero amount", "Zero", [recipeLine(ingB), recipeLine(ingA, { quantity_in_base_unit: 0 })]],
      ["no ingredients at all", "Empty", []],
    ]) {
      assert.ok((await createRecipe(name, lines)).error, `refuses ${label}`);
      assert.equal(await countRecipes(name), 0, `no cocktail is left behind after ${label}`);
    }
    assert.ok((await createRecipe("One Step", [recipeLine(ingA)])).error, "a duplicate name is refused");
    assert.equal(await countRecipes("One Step"), 1);
    const asBartender = await staff.api.rpc("create_cocktail_with_recipe", {
      target_organization_id: org,
      cocktail_name: "Not Allowed",
      cocktail_description: "",
      cocktail_instructions: "Stir.",
      cocktail_glassware: "",
      cocktail_garnish: "",
      cocktail_image_url: "",
      recipe_lines: [recipeLine(ingA)],
    });
    assert.ok(asBartender.error, "bartenders cannot create cocktails");
    assert.equal(await countRecipes("Not Allowed"), 0);
    const foreign = await rival.api.rpc("create_cocktail_with_recipe", {
      target_organization_id: org,
      cocktail_name: "Foreign",
      cocktail_description: "",
      cocktail_instructions: "Stir.",
      cocktail_glassware: "",
      cocktail_garnish: "",
      cocktail_image_url: "",
      recipe_lines: [recipeLine(ingA)],
    });
    assert.ok(foreign.error, "another bar's owner cannot create cocktails here");
    assert.equal(await countRecipes("Foreign"), 0);
    console.log("PASS: a cocktail and its recipe are created together or not at all");

    // A product's barcode is saved on create, and cannot be used twice.
    const makeProduct = (name, barcode) =>
      api.rpc("create_inventory_product", {
        target_organization_id: org,
        target_location_id: location,
        target_ingredient_id: ingA.id,
        product_brand: "Scan Brand",
        product_name: name,
        product_stock_unit: "ml",
        ...(barcode === undefined ? {} : { product_barcode: barcode }),
      });
    const scanned = await makeProduct("Scanned One", " 5000299225004 ");
    assert.equal(scanned.error, null);
    const savedBarcode = await f.admin
      .from("inventory_products")
      .select("barcode")
      .eq("id", scanned.data)
      .single();
    assert.equal(savedBarcode.data.barcode, "5000299225004", "barcode is trimmed and saved");
    const sameBarcode = await makeProduct("Scanned Two", "5000299225004");
    assert.equal(sameBarcode.error?.code, "23505", "a barcode can only belong to one product");
    assert.equal((await makeProduct("No Code A")).error, null);
    assert.equal(
      (await makeProduct("No Code B", "")).error,
      null,
      "products without a barcode never clash",
    );
    console.log("PASS: product barcodes are saved and unique per workspace");

    // The same brand and name cannot be added twice, whatever the case.
    const twin = await makeProduct("  no code a ");
    assert.equal(twin.error?.code, "23505", "same brand and name is blocked");
    // Editing keeps the barcode when left out, and changes or clears it.
    const editProduct = (client, barcode) =>
      client.rpc("update_inventory_product", {
        target_organization_id: org,
        target_location_id: location,
        target_product_id: scanned.data,
        product_brand: "Scan Brand",
        product_name: "Scanned One",
        product_bottle_size: 700,
        product_cost: null,
        product_reorder_point: 0,
        product_target_stock: 0,
        ...(barcode === undefined ? {} : { product_barcode: barcode }),
      });
    const barcodeNow = async () =>
      (
        await f.admin
          .from("inventory_products")
          .select("barcode")
          .eq("id", scanned.data)
          .single()
      ).data.barcode;
    assert.equal((await editProduct(api)).error, null);
    assert.equal(await barcodeNow(), "5000299225004", "left out keeps it");
    assert.equal((await editProduct(api, " 5000299225011 ")).error, null);
    assert.equal(await barcodeNow(), "5000299225011", "a new one replaces it");
    assert.equal((await editProduct(api, "")).error, null);
    assert.equal(await barcodeNow(), null, "an empty one removes it");
    assert.ok(
      (await editProduct(localClients().client(), "5000299225004")).error,
      "signed-out callers cannot edit",
    );
    console.log("PASS: duplicate names are blocked and an edit can change the barcode");

    // Volume unit preference: only ml or fl_oz, only your own row.
    for (const unit of ["fl_oz", "ml"]) {
      assert.equal(
        (
          await f.owner.api
            .from("user_preferences")
            .upsert({ user_id: f.owner.id, volume_unit: unit })
        ).error,
        null,
      );
      const saved = await f.owner.api
        .from("user_preferences")
        .select("volume_unit, display_name")
        .eq("user_id", f.owner.id)
        .single();
      assert.equal(saved.data.volume_unit, unit);
      assert.equal(saved.data.display_name, "Owner Person", "name is kept");
    }
    assert.ok(
      (
        await f.owner.api
          .from("user_preferences")
          .upsert({ user_id: f.owner.id, volume_unit: "gallons" })
      ).error,
      "other units are rejected",
    );
    assert.deepEqual(
      (
        await unnamed.api
          .from("user_preferences")
          .update({ volume_unit: "fl_oz" })
          .eq("user_id", f.owner.id)
          .select()
      ).data ?? [],
      [],
      "nobody can change someone else's unit",
    );
    console.log("PASS: volume unit preference accepts ml or fl oz and stays private");

    // A product served on its own: a can, a shot or a glass.
    const bar = await f.user();
    const { data: energy } = await api
      .from("ingredients")
      .insert({ organization_id: org, name: "Energy Drink", category: "Other", base_unit: "ml", default_unit: "ml" })
      .select("id")
      .single();
    const created = await api.rpc("create_inventory_product", {
      target_organization_id: org, target_location_id: location, target_ingredient_id: energy.id,
      product_brand: "Monster", product_name: "Ultra", product_bottle_size: 473, opening_quantity: 1000,
    });
    assert.equal(created.error, null);
    const canStock = async () =>
      Number((await api.from("inventory_balances").select("quantity").eq("location_id", location).eq("inventory_product_id", created.data).single()).data.quantity);
    const serving = {
      target_organization_id: org, target_location_id: location, target_product_id: created.data,
      serving_kind: "can", serving_amount: 473, serving_count: 1, request_id: randomUUID(),
    };
    const twice = await Promise.all([api.rpc("serve_product", serving), api.rpc("serve_product", serving)]);
    twice.forEach((result) => assert.equal(result.error, null));
    assert.equal(twice[0].data, twice[1].data);
    assert.equal(await canStock(), 527);
    assert.ok((await api.rpc("serve_product", { ...serving, serving_count: 2 })).error, "a request cannot change");
    for (const wrong of [
      { serving_count: 2 }, { serving_count: 0 }, { serving_amount: 0 }, { serving_amount: -473 },
      { serving_amount: "NaN" }, { serving_kind: "bucket" }, { target_product_id: randomUUID() },
    ])
      assert.ok((await api.rpc("serve_product", { ...serving, request_id: randomUUID(), ...wrong })).error, JSON.stringify(wrong));
    assert.ok((await bar.api.rpc("serve_product", { ...serving, request_id: randomUUID() })).error, "outsiders cannot serve");
    const rivals = await Promise.all([1, 2].map(() => api.rpc("serve_product", { ...serving, request_id: randomUUID() })));
    assert.equal(rivals.filter((result) => !result.error).length, 1, "the last can is served once");
    assert.equal(await canStock(), 54);
    const { data: served } = await api
      .from("cocktail_productions")
      .select("cocktail_id, cocktail_name, quantity, cocktail_production_ingredients(ingredient_name, product_label, quantity_used)")
      .eq("id", twice[0].data)
      .single();
    assert.deepEqual(served, {
      cocktail_id: null, cocktail_name: "Monster Ultra (can)", quantity: 1,
      cocktail_production_ingredients: [{ ingredient_name: "Energy Drink", product_label: "Monster Ultra", quantity_used: 473 }],
    });
    console.log("PASS: shots, cans and glasses deduct exact stock once and are kept in history");

    // Instance-wide sign-up control, enforced by a trigger on auth.users.
    const original = await f.admin
      .from("app_settings")
      .select("signups_enabled")
      .single();
    assert.equal(original.error, null);
    const createdUsers = [];
    try {
      const password = () => `Test1-${randomUUID()}`;
      const signUp = async (email) => {
        const result = await localClients().client().auth.signUp({
          email,
          password: password(),
        });
        if (result.data?.user) createdUsers.push(result.data.user.id);
        return result;
      };
      const makeAdmin = await f.admin
        .from("instance_admins")
        .upsert(
          { user_id: f.owner.id },
          { onConflict: "user_id", ignoreDuplicates: true },
        );
      assert.equal(makeAdmin.error, null);
      const member = await f.user();
      assert.equal(
        (await member.api.rpc("is_instance_admin")).data,
        false,
        "a regular account is not an instance admin",
      );
      assert.equal((await f.owner.api.rpc("is_instance_admin")).data, true);
      assert.ok(
        (await member.api.rpc("set_signups_enabled", { enabled: false })).error,
        "non-admins cannot change the setting",
      );
      assert.ok(
        (await localClients().client().rpc("set_signups_enabled", { enabled: false }))
          .error,
        "signed-out callers cannot change the setting",
      );

      // Open (the default): anyone can register.
      assert.equal((await f.owner.api.rpc("set_signups_enabled", { enabled: true })).error, null);
      const open = await signUp(`open-${randomUUID()}@example.com`);
      assert.equal(open.error, null);

      // Closed: uninvited emails are rejected, the flag is publicly readable.
      assert.equal((await f.owner.api.rpc("set_signups_enabled", { enabled: false })).error, null);
      assert.equal((await localClients().client().rpc("signups_enabled")).data, false);
      assert.ok((await signUp(`uninvited-${randomUUID()}@example.com`)).error);

      // Closed: a pending invitation lets exactly that email register.
      const invitedEmail = `invited-${randomUUID()}@example.com`;
      const invite = await f.owner.api
        .from("organization_invitations")
        .insert({ organization_id: org, email: invitedEmail, role: "bartender" });
      assert.equal(invite.error, null);
      const invited = await signUp(invitedEmail.toUpperCase());
      assert.equal(invited.error, null, "invitation matches case-insensitively");
      assert.ok((await signUp(`other-${randomUUID()}@example.com`)).error);

      // Closed: expired invitations do not count.
      const expiredEmail = `expired-${randomUUID()}@example.com`;
      const expired = await f.admin.from("organization_invitations").insert({
        organization_id: org,
        email: expiredEmail,
        role: "bartender",
        expires_at: new Date(Date.now() - 60_000).toISOString(),
      });
      assert.equal(expired.error, null);
      assert.ok((await signUp(expiredEmail)).error);

      // Reopening restores normal registration.
      assert.equal((await f.owner.api.rpc("set_signups_enabled", { enabled: true })).error, null);
      assert.equal((await signUp(`reopened-${randomUUID()}@example.com`)).error, null);
      console.log(
        "PASS: sign-up control blocks uninvited accounts, allows invited emails, and is admin-only",
      );
    } finally {
      await f.admin
        .from("app_settings")
        .update({ signups_enabled: original.data.signups_enabled })
        .eq("singleton", true);
      for (const id of createdUsers) await f.admin.auth.admin.deleteUser(id);
    }
  } finally {
    await f.cleanup();
    console.log("Temporary test accounts and stock removed.");
  }
}

if (process.argv[1]?.endsWith("test-local.mjs")) await runIntegration();
