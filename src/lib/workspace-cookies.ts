import "server-only";

import { cookies } from "next/headers";

export const ORGANIZATION_COOKIE = "bar-organization";
export const LOCATION_COOKIE = "bar-location";

const ONE_YEAR_SECONDS = 60 * 60 * 24 * 365;

export async function readWorkspaceCookie(name: string) {
  return (await cookies()).get(name)?.value;
}

/** Sets a workspace selection cookie with the same options everywhere. */
export async function setWorkspaceCookie(name: string, value: string) {
  (await cookies()).set(name, value, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: ONE_YEAR_SECONDS,
  });
}

export async function clearWorkspaceCookie(name: string) {
  (await cookies()).delete(name);
}
