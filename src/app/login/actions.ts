"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import {
  loginSchema,
  signupSchema,
  type AuthFormState,
} from "@/domain/auth";
import { createClient } from "@/lib/supabase/server";

export async function login(
  _state: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const result = loginSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });

  if (!result.success) {
    return { errors: result.error.flatten().fieldErrors };
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(result.data);

  if (error) {
    return { message: "Email or password is incorrect." };
  }

  revalidatePath("/", "layout");
  redirect("/");
}

export async function signup(
  _state: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const result = signupSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
    displayName: formData.get("displayName") ?? "",
  });

  if (!result.success) {
    return { errors: result.error.flatten().fieldErrors };
  }

  const supabase = await createClient();
  const { email, password, displayName } = result.data;
  // The name rides along in the new account's metadata; a database trigger copies
  // it into the preferences row, since there is no session to save it with yet.
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: { data: { display_name: displayName } },
  });

  if (error) {
    // Show only known-safe feedback; raw messages can reveal whether an email is registered.
    if (error.code === "weak_password")
      return { message: "Choose a stronger password." };
    if (error.code?.startsWith("over_"))
      return {
        message: "Too many attempts. Please wait a few minutes and try again.",
      };
    // The sign-up trigger rejects uninvited emails with a generic server error.
    // Checking the public flag (rather than the email) avoids revealing which
    // addresses have invitations.
    const { data: signupsEnabled } = await supabase.rpc("signups_enabled");
    if (signupsEnabled === false)
      return {
        message:
          "Sign-ups are by invitation only. Use the email address you were invited with.",
      };
    return { message: "We could not create your account. Please try again." };
  }

  if (!data.session) {
    return { message: "Check your email to confirm your account." };
  }

  revalidatePath("/", "layout");
  redirect("/onboarding");
}
