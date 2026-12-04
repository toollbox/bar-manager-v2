"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { requireWorkspace } from "@/data/workspace";
import { requireUser } from "@/data/auth";
import { revalidateWorkspace } from "@/lib/revalidate-workspace";
import { displayNameSchema } from "@/domain/profile";
import { volumeUnitSchema } from "@/domain/units";
import { isThemeId } from "@/domain/themes";
import {
  clearWorkspaceCookie,
  LOCATION_COOKIE,
  ORGANIZATION_COOKIE,
  setWorkspaceCookie,
} from "@/lib/workspace-cookies";

export type SettingsState = {
  message?: string;
  error?: boolean;
  code?: string;
};

export async function saveTheme(
  _state: SettingsState,
  formData: FormData,
): Promise<SettingsState> {
  const theme = formData.get("theme");
  if (!isThemeId(theme))
    return { error: true, message: "Choose one of the available themes." };
  const { supabase, userId } = await requireUser();
  const { error } = await supabase
    .from("user_preferences")
    .upsert({ user_id: userId, theme });
  if (error)
    return {
      error: true,
      message: "Your theme could not be saved. Please try again.",
    };
  revalidatePath("/", "layout");
  return { message: "Theme saved." };
}

export async function setSignupsEnabled(
  _state: SettingsState,
  formData: FormData,
): Promise<SettingsState> {
  const { supabase } = await requireUser();
  const enabled = formData.get("enabled") === "true";
  // The database function checks that the caller is an instance admin.
  const { error } = await supabase.rpc("set_signups_enabled", { enabled });
  if (error)
    return {
      error: true,
      message: "Only the instance admin can change sign-up settings.",
    };
  revalidatePath("/settings");
  revalidatePath("/login");
  return {
    message: enabled
      ? "Sign-ups are open: anyone can create an account."
      : "Sign-ups are closed: only people you have invited can create an account.",
  };
}

export async function saveDisplayName(
  _state: SettingsState,
  formData: FormData,
): Promise<SettingsState> {
  const parsed = displayNameSchema.safeParse(formData.get("displayName") ?? "");
  if (!parsed.success)
    return { error: true, message: parsed.error.issues[0]?.message ?? "Check your name." };
  const { supabase, userId } = await requireUser();
  // Only the name column is written, so the saved theme is left alone.
  const { error } = await supabase
    .from("user_preferences")
    .upsert({ user_id: userId, display_name: parsed.data });
  if (error)
    return {
      error: true,
      message: "Your name could not be saved. Please try again.",
    };
  revalidatePath("/", "layout");
  return {
    message: parsed.data
      ? "Name saved."
      : "Name cleared. Your email address is shown instead.",
  };
}

async function writeVolumeUnit(unit: "ml" | "fl_oz") {
  const { supabase, userId } = await requireUser();
  // Only the unit column is written, so the saved theme and name are left alone.
  const { error } = await supabase
    .from("user_preferences")
    .upsert({ user_id: userId, volume_unit: unit });
  return !error;
}

export async function saveVolumeUnit(
  _state: SettingsState,
  formData: FormData,
): Promise<SettingsState> {
  const unit = volumeUnitSchema.safeParse(formData.get("volumeUnit"));
  if (!unit.success)
    return { error: true, message: "Choose milliliters or fluid ounces." };
  if (!(await writeVolumeUnit(unit.data)))
    return {
      error: true,
      message: "Your unit could not be saved. Please try again.",
    };
  revalidatePath("/", "layout");
  return {
    message:
      unit.data === "ml"
        ? "Volumes are now shown in milliliters."
        : "Volumes are now shown in fluid ounces.",
  };
}

/** The quick ml / fl oz switch in the top bar. */
export async function setVolumeUnit(formData: FormData) {
  const unit = volumeUnitSchema.safeParse(formData.get("volumeUnit"));
  if (!unit.success) return;
  if (await writeVolumeUnit(unit.data)) revalidatePath("/", "layout");
}

export async function setMemberName(
  _state: SettingsState,
  formData: FormData,
): Promise<SettingsState> {
  const { supabase, membership } = await requireWorkspace();
  if (membership.role !== "owner")
    return { error: true, message: "Only owners can edit team members." };
  const userId = z.uuid().safeParse(formData.get("userId"));
  const name = displayNameSchema.safeParse(formData.get("displayName") ?? "");
  if (!userId.success) return { error: true, message: "Invalid member." };
  if (!name.success)
    return { error: true, message: name.error.issues[0]?.message ?? "Check the name." };
  const { error } = await supabase.rpc("set_member_display_name", {
    target_organization_id: membership.organization_id,
    target_user_id: userId.data,
    new_name: name.data ?? "",
  });
  if (error) return { error: true, message: "Could not update this member's name." };
  revalidateWorkspace();
  revalidatePath("/", "layout");
  return {
    message: name.data
      ? "Name updated."
      : "Name cleared. Their own name or email is shown instead.",
  };
}

export async function selectOrganization(formData: FormData) {
  const { supabase, userId } = await requireUser();
  const parsed = z.uuid().safeParse(formData.get("organizationId"));
  if (!parsed.success) return;
  const id = parsed.data;
  const { data } = await supabase
    .from("organization_members")
    .select("organization_id")
    .eq("user_id", userId)
    .eq("organization_id", id)
    .single();
  // Ignore stale or forged selections; the current workspace stays selected.
  if (!data) return;
  await setWorkspaceCookie(ORGANIZATION_COOKIE, id);
  await clearWorkspaceCookie(LOCATION_COOKIE);
  revalidateWorkspace();
}

export async function selectLocation(formData: FormData) {
  const { locations } = await requireWorkspace();
  const id = String(formData.get("locationId"));
  // Ignore stale or forged selections; the current location stays selected.
  if (!locations.some((location) => location.id === id)) return;
  await setWorkspaceCookie(LOCATION_COOKIE, id);
  revalidateWorkspace();
}

export async function addLocation(
  _state: SettingsState,
  formData: FormData,
): Promise<SettingsState> {
  const { supabase, membership } = await requireWorkspace();
  if (membership.role !== "owner")
    return { error: true, message: "Only owners can add locations." };
  const result = z
    .object({
      name: z.string().trim().min(2).max(120),
      timezone: z.string().trim().min(1).max(100),
    })
    .safeParse({
      name: formData.get("name"),
      timezone: formData.get("timezone"),
    });
  if (!result.success)
    return { error: true, message: "Enter a location name and timezone." };
  const { data, error } = await supabase.rpc("create_location", {
    target_organization_id: membership.organization_id,
    location_name: result.data.name,
    location_timezone: result.data.timezone,
  });
  if (error)
    return {
      error: true,
      message: "Could not add location. Check its name and timezone.",
    };
  await setWorkspaceCookie(LOCATION_COOKIE, data);
  revalidateWorkspace();
  return { message: "Location created and selected." };
}

export async function createInvitation(
  _state: SettingsState,
  formData: FormData,
): Promise<SettingsState> {
  const { supabase, membership } = await requireWorkspace();
  if (membership.role !== "owner")
    return { error: true, message: "Only owners can invite team members." };
  const result = z
    .object({
      email: z.email().trim().toLowerCase(),
      role: z.enum(["manager", "bartender"]),
    })
    .safeParse({ email: formData.get("email"), role: formData.get("role") });
  if (!result.success)
    return { error: true, message: "Enter a valid email and role." };
  const { data, error } = await supabase
    .from("organization_invitations")
    .insert({ organization_id: membership.organization_id, ...result.data })
    .select("code")
    .single();
  if (error) return { error: true, message: "Could not create invitation." };
  revalidateWorkspace();
  return {
    message:
      "Share this code with the recipient. It expires in seven days. They can accept it from Settings or onboarding.",
    code: data.code,
  };
}

export async function revokeInvitation(
  _state: SettingsState,
  formData: FormData,
): Promise<SettingsState> {
  const { supabase, membership } = await requireWorkspace();
  if (membership.role !== "owner")
    return { error: true, message: "Only owners can revoke invitations." };
  const id = z.uuid().safeParse(formData.get("invitationId"));
  if (!id.success) return { error: true, message: "Invalid invitation." };
  // Only pending invitations can be revoked; accepted ones stay as history.
  const { data, error } = await supabase
    .from("organization_invitations")
    .delete()
    .eq("id", id.data)
    .eq("organization_id", membership.organization_id)
    .is("accepted_at", null)
    .select("id");
  if (error || !data?.length)
    return {
      error: true,
      message: "Could not revoke invitation. It may already be used.",
    };
  revalidateWorkspace();
  return { message: "Invitation revoked." };
}

export async function acceptInvitation(
  _state: SettingsState,
  formData: FormData,
): Promise<SettingsState> {
  const code = z.uuid().safeParse(formData.get("code"));
  if (!code.success)
    return { error: true, message: "Enter a valid invitation code." };
  const { supabase } = await requireUser();
  const { data, error } = await supabase.rpc("accept_invitation", {
    invitation_code: code.data,
  });
  if (error)
    return {
      error: true,
      message:
        "Invitation is expired, already used, or for a different email. Verify your account email before accepting.",
    };
  await setWorkspaceCookie(ORGANIZATION_COOKIE, data);
  await clearWorkspaceCookie(LOCATION_COOKIE);
  revalidateWorkspace();
  return {
    message: "Invitation accepted. Open the dashboard to enter the workspace.",
  };
}

export async function changeMember(
  _state: SettingsState,
  formData: FormData,
): Promise<SettingsState> {
  const { supabase, membership } = await requireWorkspace();
  if (membership.role !== "owner")
    return { error: true, message: "Only owners can manage members." };
  const result = z
    .object({
      userId: z.uuid(),
      role: z.enum(["owner", "manager", "bartender", "remove"]),
    })
    .safeParse({ userId: formData.get("userId"), role: formData.get("role") });
  if (!result.success)
    return { error: true, message: "Invalid member or role." };
  const { error } = await supabase.rpc("manage_team_member", {
    target_organization_id: membership.organization_id,
    target_user_id: result.data.userId,
    new_role: result.data.role === "remove" ? undefined : result.data.role,
  });
  if (error)
    return {
      error: true,
      message: error.message.includes("last owner")
        ? "The last owner cannot be removed or demoted."
        : "Could not update member.",
    };
  revalidateWorkspace();
  return { message: "Team member updated." };
}
