import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { pillClass } from "@/components/chrome";
import { VolumeUnitToggle } from "@/components/volume-unit-toggle";
import { getVolumeUnit } from "@/data/volume-unit";

/**
 * The second bar, the same on every page: where you are on the left; the
 * ml / fl oz switch, an optional status badge and your role on the right.
 */
export async function PageHeader({
  title,
  role,
  back = true,
  badge,
}: {
  title: string;
  role: string;
  /** A link back to the dashboard; off for the dashboard itself. */
  back?: boolean;
  /** A page-specific status, shown as a colored pill before the switch. */
  badge?: ReactNode;
}) {
  const volumeUnit = await getVolumeUnit();
  return (
    <header className="border-b border-border bg-surface">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-x-4 gap-y-2 px-6 py-3">
        <div className="flex min-w-0 items-center gap-3">
          {back ? (
            <Link
              aria-label="Back to dashboard"
              className="grid size-9 shrink-0 place-items-center rounded-full border border-border text-secondary hover:bg-surface-muted"
              href="/dashboard"
            >
              <ArrowLeft size={17} />
            </Link>
          ) : null}
          <p className="truncate text-lg font-semibold">{title}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {badge}
          <VolumeUnitToggle current={volumeUnit} />
          <span className={pillClass}>{role}</span>
        </div>
      </div>
    </header>
  );
}
