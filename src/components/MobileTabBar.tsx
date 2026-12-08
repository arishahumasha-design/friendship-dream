"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { useI18n } from "./I18nProvider";
import { cn } from "./ui";

/**
 * Floating bottom tab bar for phones (hidden from md up, where the header menu is used).
 * Only for logged-in ACTIVE members. The current tab is gold.
 */
export function MobileTabBar({ pinnedNotices = 0 }: { pinnedNotices?: number }) {
  const { t } = useI18n();
  const pathname = usePathname();

  const items: { href: string; label: string; icon: ReactNode }[] = [
    { href: "/home", label: t.nav.home, icon: <HomeIcon /> },
    { href: "/deposits", label: t.nav.deposits, icon: <WalletIcon /> },
    { href: "/members", label: t.nav.members, icon: <PeopleIcon /> },
    { href: "/notices", label: t.nav.notices, icon: <MegaphoneIcon /> },
    { href: "/profile", label: t.nav.profileShort, icon: <UserIcon /> },
  ];

  return (
    <nav
      aria-label={t.nav.mainMenu}
      className="fd-tabbar fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-40 md:hidden"
    >
      <ul className="mx-auto grid max-w-md grid-cols-5 rounded-3xl border border-border bg-surface/95 p-1.5 shadow-card backdrop-blur">
        {items.map((item) => {
          const current = pathname === item.href || pathname.startsWith(item.href + "/");
          return (
            <li key={item.href}>
              <Link
                href={item.href}
                aria-current={current ? "page" : undefined}
                className={cn(
                  "fd-nav-press relative flex h-14 flex-col items-center justify-center gap-0.5 rounded-2xl text-[11px] font-medium leading-none",
                  current ? "bg-gold text-gold-fg" : "text-muted hover:text-fg",
                )}
              >
                {item.icon}
                <span className="max-w-full truncate px-0.5">{item.label}</span>
                {item.href === "/notices" && pinnedNotices > 0 && (
                  <span
                    role="img"
                    aria-label={t.nav.pinnedBadge.replace("{n}", String(pinnedNotices))}
                    className="absolute top-1 right-[22%] grid h-4 min-w-4 place-items-center rounded-full bg-danger px-1 text-[10px] font-bold text-white"
                  >
                    {pinnedNotices > 9 ? "9+" : pinnedNotices}
                  </span>
                )}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

const iconProps = {
  viewBox: "0 0 24 24",
  className: "size-5",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.9,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  "aria-hidden": true,
};

function HomeIcon() {
  return (
    <svg {...iconProps}>
      <path d="m3 10.5 9-7 9 7V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z" />
    </svg>
  );
}
function WalletIcon() {
  return (
    <svg {...iconProps}>
      <rect x="3" y="6" width="18" height="14" rx="3" />
      <path d="M16 13h2M3 10h18M7 6V4.5A1.5 1.5 0 0 1 8.5 3H17" />
    </svg>
  );
}
function PeopleIcon() {
  return (
    <svg {...iconProps}>
      <circle cx="9" cy="8" r="3.5" />
      <path d="M2.5 20a6.5 6.5 0 0 1 13 0M16 4.5a3.5 3.5 0 0 1 0 7M18 14.5a6.5 6.5 0 0 1 3.5 5.5" />
    </svg>
  );
}
/** Notices are announcements; the bell belongs to the notifications button in the header. */
function MegaphoneIcon() {
  return (
    <svg {...iconProps}>
      <path d="M4 9.5h4L18 5v14L8 14.500H4a1 1 0 0 1-1-1v-3a1 1 0 0 1 1-1zM7 14.500 8.500 20h3L10 15.400M21 10v4" />
    </svg>
  );
}
function UserIcon() {
  return (
    <svg {...iconProps}>
      <circle cx="12" cy="8" r="4" />
      <path d="M4 21a8 8 0 0 1 16 0" />
    </svg>
  );
}
