"use client";

import { createContext, useContext, type ReactNode } from "react";

import { DEFAULT_VOLUME_UNIT, type VolumeUnitPreference } from "@/domain/units";

const VolumeUnitContext = createContext<VolumeUnitPreference>(
  DEFAULT_VOLUME_UNIT,
);

/** Makes the person's volume-unit preference available to client components. */
export function VolumeUnitProvider({
  value,
  children,
}: {
  value: VolumeUnitPreference;
  children: ReactNode;
}) {
  return (
    <VolumeUnitContext.Provider value={value}>
      {children}
    </VolumeUnitContext.Provider>
  );
}

export function useVolumeUnit() {
  return useContext(VolumeUnitContext);
}
