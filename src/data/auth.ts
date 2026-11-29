import "server-only";

import { redirect } from "next/navigation";

import { createClient } from "@/lib/supabase/server";
import {
  ORGANIZATION_COOKIE,
  readWorkspaceCookie,
} from "@/lib/workspace-cookies";

export async function requireUser() {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getClaims();
  const userId = data?.claims.sub;

  if (error || !userId) redirect("/login");

  return { supabase, userId, email: data.claims.email as string | undefined };
}

export async function getMembership(userId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("organization_members")
    .select("organization_id, role")
    .eq("user_id", userId)
    .order("created_at");

  if (error) throw new Error("Unable to load organization membership.");
  const selected = await readWorkspaceCookie(ORGANIZATION_COOKIE);
  return (
    data?.find((item) => item.organization_id === selected) ?? data?.[0] ?? null
  );
}

export type AppRole = "owner" | "manager" | "bartender";

/**
 * Server-action guard: signs the user in, loads their active membership and
 * requires one of `roles`. Throws if the user is not allowed, so call it only
 * after validating input. The database functions enforce the same roles.
 */
export async function requireRole(roles: readonly AppRole[], action: string) {
  const { supabase, userId } = await requireUser();
  const membership = await getMembership(userId);

  if (!membership || !roles.includes(membership.role as AppRole)) {
    throw new Error(`You do not have permission to ${action}.`);
  }

  return { supabase, userId, membership };
}

export const MANAGER_ROLES: readonly AppRole[] = ["owner", "manager"];
export const ALL_ROLES: readonly AppRole[] = ["owner", "manager", "bartender"];
