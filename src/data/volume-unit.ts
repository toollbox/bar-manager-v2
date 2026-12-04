import "server-only";

import { cache } from "react";

import {
  DEFAULT_VOLUME_UNIT,
  volumeUnitSchema,
  type VolumeUnitPreference,
} from "@/domain/units";
import { createClient } from "@/lib/supabase/server";

/** The signed-in person's volume unit for the whole site; ml unless they chose fl oz. */
export const getVolumeUnit = cache(async (): Promise<VolumeUnitPreference> => {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const userId = claims?.claims.sub;
  if (!userId) return DEFAULT_VOLUME_UNIT;
  const { data } = await supabase
    .from("user_preferences")
    .select("volume_unit")
    .eq("user_id", userId)
    .maybeSingle();
  const parsed = volumeUnitSchema.safeParse(data?.volume_unit);
  return parsed.success ? parsed.data : DEFAULT_VOLUME_UNIT;
});
