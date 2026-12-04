import { z } from "zod";

const publicEnvironmentSchema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.url(),
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: z.string().min(1),
});

export function getPublicEnvironment() {
  return publicEnvironmentSchema.parse({
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  });
}

/**
 * The starter bar loader adds sample ingredients, products and recipes. It is
 * for development and tests only: set NEXT_PUBLIC_ENABLE_STARTER_BAR=true in
 * .env.local, and leave it unset on hosted environments.
 */
export function isStarterBarEnabled() {
  return process.env.NEXT_PUBLIC_ENABLE_STARTER_BAR === "true";
}
