"use client";

import {
  BarChart3,
  BookOpen,
  GlassWater,
  LayoutDashboard,
  Package,
  Settings,
  ShoppingCart,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

// `short` is only shown on phones, where seven tabs share one row.
const items: {
  label: string;
  short: string;
  href: string;
  icon: LucideIcon;
}[] = [
  { label: "Dashboard", short: "Home", href: "/dashboard", icon: LayoutDashboard },
  { label: "Service", short: "Service", href: "/service", icon: GlassWater },
  { label: "Cocktails", short: "Recipes", href: "/cocktails", icon: BookOpen },
  { label: "Inventory", short: "Stock", href: "/inventory", icon: Package },
  { label: "Purchasing", short: "Buy", href: "/purchasing", icon: ShoppingCart },
  { label: "Reports", short: "Reports", href: "/reports", icon: BarChart3 },
  { label: "Settings", short: "Settings", href: "/settings", icon: Settings },
];

/**
 * One list of links that is a left rail from tablet width up and a bottom tab
 * bar on phones, so there is a single "Workspace" navigation landmark.
 */
export function WorkspaceNavLinks() {
  const pathname = usePathname();
  return (
    <ul className="workspace-rail-list">
      {items.map(({ label, short, href, icon: Icon }) => {
        const active = pathname === href || pathname.startsWith(`${href}/`);
        return (
          <li key={href}>
            <Link
              aria-current={active ? "page" : undefined}
              className="workspace-rail-link"
              href={href}
            >
              <Icon aria-hidden="true" size={21} strokeWidth={active ? 2.2 : 1.8} />
              <span className="workspace-rail-label">
                <span className="short">{short}</span>
                <span className="long">{label}</span>
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
