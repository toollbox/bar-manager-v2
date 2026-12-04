import type { Metadata } from "next";
import { Fraunces } from "next/font/google";
import type { CSSProperties } from "react";
import { VolumeUnitProvider } from "@/components/volume-unit-context";
import { getCurrentTheme } from "@/data/theme";
import { getVolumeUnit } from "@/data/volume-unit";
import { getTheme } from "@/domain/themes";
import "./globals.css";

// The bar-name typeface: bundled with the app, so no request to another site.
const brandFont = Fraunces({
  subsets: ["latin"],
  weight: "700",
  variable: "--font-brand",
  display: "swap",
});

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
      className={`h-full antialiased ${brandFont.variable}`}
      data-theme={theme.id}
      style={theme.variables as CSSProperties}
    >
      <body className="min-h-full flex flex-col">
        <VolumeUnitProvider value={volumeUnit}>{children}</VolumeUnitProvider>
      </body>
    </html>
  );
}
