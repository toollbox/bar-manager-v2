import { ChevronsUpDown } from "lucide-react";

import { logout } from "@/app/dashboard/actions";
import { selectLocation, selectOrganization } from "@/app/settings/actions";
import { AutoSubmitSelect } from "@/components/auto-submit-select";
import { BrandLogo, BrandName } from "@/components/brand";
import { pillClass } from "@/components/chrome";
import { WorkspaceNavLinks } from "@/components/workspace-nav-links";
import { requireWorkspace } from "@/data/workspace";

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
  const organization = organizations?.find(
    (item) => item.id === membership.organization_id,
  );
  return (
    <>
      <nav aria-label="Workspace" className="workspace-rail">
        <WorkspaceNavLinks />
      </nav>
      {/* One slim bar: the bar and its location on the left, who is signed in on the right. */}
      <div className="workspace-nav border-b border-border bg-surface px-4 py-2 sm:px-6">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-4 gap-y-2">
          <div className="flex min-w-0 flex-1 basis-44 flex-wrap items-center gap-x-3 gap-y-1">
            <BrandLogo name={organization?.name ?? "Workspace"} />
            <BrandName name={organization?.name ?? "Workspace"} />
            {/* A pill on show; the real select sits invisibly on top, so
                clicking it opens the native list in every browser. */}
            <form action={selectLocation} className="relative shrink-0">
              <span
                aria-hidden="true"
                className={`${pillClass} gap-2 pr-3 hover:bg-surface-muted`}
              >
                <span className="max-w-40 truncate">{location.name}</span>
                <ChevronsUpDown
                  className="shrink-0 text-muted-foreground"
                  size={14}
                />
              </span>
              <label className="sr-only" htmlFor="location">
                Current location
              </label>
              <AutoSubmitSelect
                className="absolute inset-0 size-full cursor-pointer opacity-0"
                defaultValue={location.id}
                id="location"
                name="locationId"
              >
                {locations.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
              </AutoSubmitSelect>
              <noscript>
                <button className={pillClass}>Switch</button>
              </noscript>
            </form>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {organizations && organizations.length > 1 ? (
              <form action={selectOrganization} className="flex items-center">
                <label className="sr-only" htmlFor="organization">
                  Current workspace
                </label>
                <AutoSubmitSelect
                  className={`${pillClass} min-w-0 max-w-48 truncate`}
                  defaultValue={membership.organization_id}
                  id="organization"
                  name="organizationId"
                >
                  {organizations.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name}
                    </option>
                  ))}
                </AutoSubmitSelect>
                <noscript>
                  <button className={pillClass}>Change workspace</button>
                </noscript>
              </form>
            ) : null}
            {displayName || email ? (
              <span className="inline-flex min-w-0 max-w-40 items-baseline gap-1.5 text-sm sm:max-w-64">
                <span className="shrink-0 text-muted-foreground">
                  Bartender:
                </span>
                <span
                  className="truncate font-semibold"
                  title={displayName && email ? email : undefined}
                >
                  {displayName ?? email}
                </span>
              </span>
            ) : null}
            <form action={logout}>
              <button
                className={`${pillClass} hover:bg-surface-muted`}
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
