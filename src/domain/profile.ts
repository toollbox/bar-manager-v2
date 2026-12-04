import { z } from "zod";

export const DISPLAY_NAME_MAX = 80;

/** A person's display name: trimmed, at most 80 characters, blank means "none". */
export const displayNameSchema = z
  .string()
  .trim()
  .max(DISPLAY_NAME_MAX, `Use ${DISPLAY_NAME_MAX} characters or fewer.`)
  .transform((value) => value || null);
