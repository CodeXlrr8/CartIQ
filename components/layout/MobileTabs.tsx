"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { LayoutDashboard, SearchCheck, ShieldCheck } from "lucide-react";
import { cn } from "@/lib/cn";

const MOBILE_TABS = [
  { href: "/", label: "Dashboard", icon: LayoutDashboard },
  { href: "/pre-check", label: "Pre-Check", icon: SearchCheck },
  { href: "/post-guard", label: "Post-Guard", icon: ShieldCheck },
] as const;

export function MobileTabs() {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Mobile navigation"
      className="no-print fixed bottom-0 left-0 right-0 z-40 border-t border-cq-border bg-cq-bg/95 backdrop-blur-md md:hidden"
    >
      <div className="grid grid-cols-3 h-16">
        {MOBILE_TABS.map((tab) => {
          const active =
            tab.href === "/" ? pathname === "/" : pathname.startsWith(tab.href);
          const Icon = tab.icon;

          return (
            <Link
              key={tab.href}
              href={tab.href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "relative flex flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors",
                active ? "text-cq-text" : "text-cq-muted"
              )}
            >
              {active && (
                <span
                  aria-hidden="true"
                  className="absolute top-0 left-6 right-6 h-[3px] rounded-b-full bg-cq-red"
                />
              )}
              <Icon className="h-5 w-5" aria-hidden="true" />
              <span>{tab.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
