import type { Metadata } from "next";
import type { CSSProperties } from "react";
import { VolumeUnitProvider } from "@/components/volume-unit-context";
import { getCurrentTheme } from "@/data/theme";
import { getVolumeUnit } from "@/data/volume-unit";
import { getTheme } from "@/domain/themes";
import "./globals.css";

export const metadata: Metadata = {
  title: "Bar Manager",
  description: "Inventory, recipes, service, and purchasing for modern bars.",
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const theme = getTheme(await getCurrentTheme());
  const volumeUnit = await getVolumeUnit();
  return (
    <html
      lang="en"
      className="h-full antialiased"
      data-theme={theme.id}
      style={theme.variables as CSSProperties}
    >
      <body className="min-h-full flex flex-col">
        <VolumeUnitProvider value={volumeUnit}>{children}</VolumeUnitProvider>
      </body>
    </html>
  );
}
