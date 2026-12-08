"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { formatCount, NOTIFICATIONS_CHANGED } from "@/lib/notifications";
import { createClient } from "@/lib/supabase/client";
import { useI18n } from "./I18nProvider";
import { cn } from "./ui";

const REFRESH_MS = 60_000;

/**
 * Header bell with the unread count. No Realtime: it counts on load, on every navigation, when the tab
 * becomes visible or focused, and every minute while visible. If the count cannot be read, no badge is shown.
 */
export function NotificationBell() {
  const pathname = usePathname();
  const [count, setCount] = useState(0);

  const refresh = useCallback(async () => {
    if (document.visibilityState !== "visible") return;
    try {
      // RLS limits this to the signed-in member's own rows
      const { count: unread, error } = await createClient()
        .from("notifications")
        .select("id", { count: "exact", head: true })
        .is("read_at", null);
      if (!error) setCount(unread ?? 0);
    } catch {
      // offline: keep the last number
    }
  }, []);

  useEffect(() => {
    const first = setTimeout(refresh, 0);
    return () => clearTimeout(first);
  }, [pathname, refresh]);

  useEffect(() => {
    const timer = setInterval(refresh, REFRESH_MS);
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("focus", refresh);
    window.addEventListener(NOTIFICATIONS_CHANGED, refresh);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("focus", refresh);
      window.removeEventListener(NOTIFICATIONS_CHANGED, refresh);
    };
  }, [refresh]);

  return <BellLink count={count} current={pathname === "/notifications"} />;
}

/** The button itself (no data fetching). */
export function BellLink({ count, current = false }: { count: number; current?: boolean }) {
  const { t, lang } = useI18n();
  const unread = count > 0 ? t.notifications.unreadCount.replace("{n}", formatCount(count, lang)) : "";
  const badge = count > 9 ? `${formatCount(9, lang)}+` : formatCount(count, lang);

  return (
    <>
      <Link
        href="/notifications"
        aria-label={unread ? `${t.notifications.title}, ${unread}` : t.notifications.title}
        aria-current={current ? "page" : undefined}
        className={cn(
          "fd-nav-press relative grid size-11 shrink-0 place-items-center rounded-[14px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
          current ? "bg-accent-soft text-fg" : "text-fg hover:bg-accent-soft",
        )}
      >
        <svg
          viewBox="0 0 24 24"
          className="size-[22px]"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.9"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden
        >
          <path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15zM10 20.5a2 2 0 0 0 4 0" />
        </svg>
        {count > 0 && (
          <span
            aria-hidden
            className="fd-pop absolute top-0.5 right-0 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-gold px-1 text-[11px] font-bold leading-none text-gold-fg ring-2 ring-bg"
          >
            {badge}
          </span>
        )}
      </Link>
      {/* always in the page, so screen readers hear the count when it changes */}
      <span className="sr-only" aria-live="polite">
        {unread}
      </span>
    </>
  );
}
