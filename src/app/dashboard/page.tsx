import {
  ChevronDown,
  ChevronRight,
  CircleAlert,
  CircleCheck,
  GlassWater,
  Martini,
  Package,
  ShoppingCart,
  TriangleAlert,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";

import { StarterBarCard } from "@/app/dashboard/starter-bar-card";
import { fetchAll } from "@/data/paginate";
import { getVolumeUnit } from "@/data/volume-unit";
import { requireWorkspace } from "@/data/workspace";
import { PageHeader } from "@/components/page-header";
import { WorkspaceNav } from "@/components/workspace-nav";
import { isStarterBarEnabled } from "@/lib/env";
import { renderStock } from "@/components/quantity";

const metricIcons: Record<string, LucideIcon> = {
  "Inventory products": Package,
  Cocktails: Martini,
  "Low stock": TriangleAlert,
  "Drinks today": GlassWater,
};

export default async function DashboardPage() {
  const { supabase, membership, location } = await requireWorkspace();
  const volumeUnit = await getVolumeUnit();
  const { data: organization, error: organizationError } = await supabase
    .from("organizations")
    .select("name")
    .eq("id", membership.organization_id)
    .single();
  if (organizationError || !organization)
    throw new Error("Organization not found.");
  const [
    productsResult,
    ingredientsResult,
    cocktailsResult,
    balancesResult,
    settingsResult,
    productionResult,
  ] = await Promise.all([
    fetchAll((from, to) =>
      supabase
        .from("inventory_products")
        .select("id, brand, name, ingredient_id, stock_unit")
        .eq("organization_id", membership.organization_id)
        .eq("is_active", true)
        .order("id")
        .range(from, to),
    ),
    fetchAll((from, to) =>
      supabase
        .from("ingredients")
        .select("id, base_unit")
        .eq("organization_id", membership.organization_id)
        .eq("is_active", true)
        .order("id")
        .range(from, to),
    ),
    fetchAll((from, to) =>
      supabase
        .from("cocktails")
        .select("id")
        .eq("organization_id", membership.organization_id)
        .eq("is_active", true)
        .order("id")
        .range(from, to),
    ),
    fetchAll((from, to) =>
      supabase
        .from("inventory_balances")
        .select("inventory_product_id, quantity")
        .eq("location_id", location.id)
        .order("inventory_product_id")
        .range(from, to),
    ),
    fetchAll((from, to) =>
      supabase
        .from("location_products")
        .select("inventory_product_id, reorder_point")
        .eq("location_id", location.id)
        .order("inventory_product_id")
        .range(from, to),
    ),
    supabase.rpc("daily_production_totals", {
      target_location_id: location.id,
    }),
  ]);
  if (
    [
      productsResult,
      ingredientsResult,
      cocktailsResult,
      balancesResult,
      settingsResult,
      productionResult,
    ].some((result) => result.error)
  )
    throw new Error("Unable to load dashboard data. Please try again.");
  const products = productsResult.data ?? [];
  const balances = new Map(
    (balancesResult.data ?? []).map((item) => [
      item.inventory_product_id,
      Number(item.quantity),
    ]),
  );
  const productMap = new Map(products.map((item) => [item.id, item]));
  const ingredientMap = new Map(
    (ingredientsResult.data ?? []).map((item) => [item.id, item]),
  );
  const lowStock = (settingsResult.data ?? []).filter(
    (item) =>
      productMap.has(item.inventory_product_id) &&
      Number(item.reorder_point) > 0 &&
      (balances.get(item.inventory_product_id) ?? 0) <=
        Number(item.reorder_point),
  );
  const totals = productionResult.data as {
    drinks: number;
    events: number;
  } | null;
  const drinksToday = totals?.drinks ?? 0;
  const metrics = [
    [
      "Inventory products",
      products.length,
      `${ingredientsResult.data?.length ?? 0} ingredients`,
    ],
    ["Cocktails", cocktailsResult.data?.length ?? 0, "Active recipes"],
    [
      "Low stock",
      lowStock.length,
      lowStock.length
        ? "Needs purchasing attention"
        : "Configured levels healthy",
    ],
    ["Drinks today", drinksToday, `${totals?.events ?? 0} production events`],
  ] as const;

  return (
    <main className="min-h-screen bg-background text-foreground">
      <WorkspaceNav />
      <PageHeader title="Dashboard" role={membership.role} back={false} />
      <div className="mx-auto max-w-7xl px-6 py-8">
        <section>
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <p className="text-sm font-medium text-accent-strong">
                Operations
              </p>
              <h1 className="mt-1 text-3xl font-semibold tracking-[-0.035em]">
                Today at {location.name}
              </h1>
              <p className="mt-2 text-muted-foreground">
                Live stock, menu, and production activity.
              </p>
            </div>
            <span className="w-fit rounded-full bg-success-soft px-3 py-1.5 text-xs font-semibold text-success">
              Workspace connected
            </span>
          </div>
          <div className="mt-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {metrics.map(([label, value, detail]) => (
              <article
                className="rounded-2xl border border-border bg-surface p-5"
                key={label}
              >
                <p className="flex items-center gap-2 text-sm text-muted-foreground">
                  {(() => {
                    const Icon = metricIcons[label];
                    return Icon ? <Icon size={16} /> : null;
                  })()}
                  {label}
                </p>
                <p className="mt-3 text-4xl font-semibold tracking-tight">
                  {value}
                </p>
                <p className="mt-3 text-xs text-muted-foreground">{detail}</p>
              </article>
            ))}
          </div>
          {lowStock.length > 0 ? (
            <article className="mt-6 overflow-hidden rounded-2xl border border-danger/30 bg-danger-soft">
              <details className="group">
                <summary className="flex cursor-pointer list-none items-center gap-3 px-6 py-5 [&::-webkit-details-marker]:hidden">
                  <CircleAlert className="shrink-0 text-danger" size={20} />
                  <div className="min-w-0 flex-1">
                    <h2 className="font-semibold">Low-stock attention</h2>
                    <p className="text-sm text-muted-foreground">
                      {lowStock.length} product
                      {lowStock.length === 1 ? "" : "s"} at or below reorder
                      level.
                    </p>
                  </div>
                  <Link
                    className="shrink-0 text-sm font-semibold text-danger"
                    href="/purchasing"
                  >
                    Open plan →
                  </Link>
                  <ChevronDown
                    aria-hidden="true"
                    className="shrink-0 text-muted-foreground transition-transform group-open:rotate-180"
                    size={20}
                  />
                </summary>
                <div className="border-t border-danger/20">
                  {lowStock.slice(0, 5).map((item) => {
                    const product = productMap.get(item.inventory_product_id);
                    return (
                      <div
                        className="flex items-center justify-between border-b border-danger/15 px-6 py-4 last:border-0"
                        key={item.inventory_product_id}
                      >
                        <span className="text-sm font-semibold">
                          {product
                            ? `${product.brand} ${product.name}`
                            : "Unknown product"}
                        </span>
                        <span className="text-xs text-muted-foreground">
                          {renderStock(
                            balances.get(item.inventory_product_id) ?? 0,
                            product
                              ? (ingredientMap.get(product.ingredient_id)
                                  ?.base_unit ?? "each")
                              : "each",
                            product?.stock_unit,
                            volumeUnit,
                          )}{" "}
                          remaining
                        </span>
                      </div>
                    );
                  })}
                </div>
              </details>
            </article>
          ) : (
            <article className="mt-6 flex items-center gap-3 rounded-2xl border border-success-border bg-success-soft px-6 py-5">
              <CircleCheck className="shrink-0 text-success" size={20} />
              <div className="min-w-0 flex-1">
                <h2 className="font-semibold">Inventory levels are healthy</h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  No configured products need reordering.
                </p>
              </div>
              <Link
                className="shrink-0 text-sm font-semibold text-success"
                href="/inventory"
              >
                Review inventory →
              </Link>
            </article>
          )}
          <div className="mt-6 grid gap-4 md:grid-cols-2">
            <Link
              className="flex items-center justify-between rounded-2xl border border-border bg-surface p-6 hover:border-accent-border"
              href="/service"
            >
              <span className="flex items-center gap-3">
                <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-surface-subtle text-secondary">
                  <GlassWater size={19} />
                </span>
                <span>
                  <span className="block font-semibold">Open service menu</span>
                  <span className="mt-1 block text-sm text-muted-foreground">
                    Make drinks and record exact products poured.
                  </span>
                </span>
              </span>
              <ChevronRight className="text-muted-foreground" />
            </Link>
            <Link
              className="flex items-center justify-between rounded-2xl border border-border bg-surface p-6 hover:border-accent-border"
              href="/purchasing"
            >
              <span className="flex items-center gap-3">
                <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-surface-subtle text-secondary">
                  <ShoppingCart size={19} />
                </span>
                <span>
                  <span className="block font-semibold">
                    Review purchase plan
                  </span>
                  <span className="mt-1 block text-sm text-muted-foreground">
                    Replenish products to target stock.
                  </span>
                </span>
              </span>
              <ChevronRight className="text-muted-foreground" />
            </Link>
          </div>
          {membership.role === "owner" && isStarterBarEnabled() ? (
            <StarterBarCard />
          ) : null}
        </section>
      </div>
    </main>
  );
}
