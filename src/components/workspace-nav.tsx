import { GlassWater } from "lucide-react";

import { logout } from "@/app/dashboard/actions";
import {
  selectLocation,
  selectOrganization,
  setVolumeUnit,
} from "@/app/settings/actions";
import { WorkspaceNavLinks } from "@/components/workspace-nav-links";
import { getVolumeUnit } from "@/data/volume-unit";
import { requireWorkspace } from "@/data/workspace";

const controlClass =
  "h-10 min-w-0 rounded-xl border border-border bg-surface px-3 text-sm";

export async function WorkspaceNav() {
  const { supabase, locations, location, membership, userId, email } =
    await requireWorkspace();
  const [{ data: organizations, error }, { data: profile }, { data: member }] =
    await Promise.all([
      supabase.from("organizations").select("id,name").order("created_at"),
      supabase
        .from("user_preferences")
        .select("display_name")
        .eq("user_id", userId)
        .maybeSingle(),
      supabase
        .from("organization_members")
        .select("display_name")
        .eq("organization_id", membership.organization_id)
        .eq("user_id", userId)
        .maybeSingle(),
    ]);
  if (error) throw new Error("Unable to load workspaces.");
  // An owner's label for you in this workspace, else your own name, else email.
  const displayName = member?.display_name ?? profile?.display_name ?? null;
  const volumeUnit = await getVolumeUnit();
  const organization = organizations?.find(
    (item) => item.id === membership.organization_id,
  );
  return (
    <>
      <nav aria-label="Workspace" className="workspace-rail">
        <WorkspaceNavLinks />
      </nav>
      {/* One slim bar: who and where on the left, switchers and sign out on the right. */}
      <div className="workspace-nav border-b border-border bg-surface px-4 py-2 sm:px-6">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-4 gap-y-2">
          <div className="flex min-w-0 flex-1 basis-44 items-center gap-3">
            <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-accent text-accent-foreground">
              <GlassWater aria-hidden="true" size={18} />
            </span>
            <div className="min-w-0">
              <p className="truncate font-semibold leading-tight">
                {organization?.name ?? "Workspace"}
              </p>
              <p className="truncate text-xs text-muted-foreground">
                {location.name}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {organizations && organizations.length > 1 ? (
              <form
                action={selectOrganization}
                className="flex min-w-0 items-center gap-2 text-sm"
              >
                <label className="sr-only" htmlFor="organization">
                  Current workspace
                </label>
                <select
                  className={controlClass}
                  defaultValue={membership.organization_id}
                  id="organization"
                  name="organizationId"
                >
                  {organizations.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name}
                    </option>
                  ))}
                </select>
                <button
                  className={`${controlClass} shrink-0 whitespace-nowrap font-semibold hover:bg-surface-muted`}
                >
                  Change workspace
                </button>
              </form>
            ) : null}
            <form
              action={selectLocation}
              className="flex min-w-0 items-center gap-2 text-sm"
            >
              <label className="sr-only" htmlFor="location">
                Current location
              </label>
              <select
                className={controlClass}
                defaultValue={location.id}
                id="location"
                name="locationId"
              >
                {locations.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
              </select>
              <button
                className={`${controlClass} shrink-0 whitespace-nowrap font-semibold hover:bg-surface-muted`}
              >
                Switch
              </button>
            </form>
            <form
              action={setVolumeUnit}
              aria-label="Volume units"
              className="inline-flex h-10 items-center rounded-xl border border-border bg-surface p-0.5"
            >
              {(
                [
                  ["ml", "ml"],
                  ["fl_oz", "fl oz"],
                ] as const
              ).map(([value, label]) => (
                <button
                  aria-pressed={volumeUnit === value}
                  className={`h-full rounded-[10px] px-3 text-sm font-medium transition-colors ${
                    volumeUnit === value
                      ? "bg-primary text-primary-foreground"
                      : "text-secondary hover:bg-surface-subtle"
                  }`}
                  key={value}
                  name="volumeUnit"
                  value={value}
                >
                  {label}
                </button>
              ))}
            </form>
            {displayName || email ? (
              <span
                className={`hidden max-w-56 truncate text-sm text-muted-foreground ${displayName ? "lg:inline" : "xl:inline"}`}
                title={displayName && email ? email : undefined}
              >
                {displayName ?? email}
              </span>
            ) : null}
            <form action={logout}>
              <button
                className={`${controlClass} whitespace-nowrap font-medium hover:bg-surface-muted`}
                type="submit"
              >
                Sign out
              </button>
            </form>
          </div>
        </div>
      </div>
    </>
  );
}
