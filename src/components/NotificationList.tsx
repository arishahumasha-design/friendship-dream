"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { markAllNotificationsRead, openNotification } from "@/app/actions/notifications";
import { NOTIFICATIONS_CHANGED, type NotificationGroup } from "@/lib/notifications";
import { useBusy } from "@/lib/useBusy";
import { useI18n } from "./I18nProvider";
import { useToast } from "./Toast";
import { Button, cn } from "./ui";

export type NotificationItem = {
  id: string;
  text: string;
  createdAt: string;
  /** "5 minutes ago", already in the viewer's language */
  relative: string;
  /** full date and time in Bangladesh, for the tooltip */
  absolute: string;
  group: NotificationGroup;
  unread: boolean;
};

const GROUPS: NotificationGroup[] = ["today", "yesterday", "earlier"];

export function NotificationList({ items, hasUnread }: { items: NotificationItem[]; hasUnread: boolean }) {
  const { t } = useI18n();
  const router = useRouter();
  const toast = useToast();
  const [busy, runOnce] = useBusy();
  // optimistic: what was marked read here, before the server's answer is on screen
  const [readIds, setReadIds] = useState<ReadonlySet<string>>(new Set());
  const [missingId, setMissingId] = useState<string | null>(null);
  const [markedAll, setMarkedAll] = useState(false);

  const isUnread = (n: NotificationItem) => n.unread && !readIds.has(n.id);
  // hasUnread also covers unread rows on other pages
  const anyUnread = items.some(isUnread) || (hasUnread && !markedAll);
  const changed = () => window.dispatchEvent(new Event(NOTIFICATIONS_CHANGED));

  function open(item: NotificationItem) {
    const before = readIds;
    const undo = () => {
      setReadIds(before);
      toast.error(t.notifications.failed);
    };
    void runOnce(async () => {
      setMissingId(null);
      setReadIds(new Set(before).add(item.id));
      const result = await openNotification(item.id);
      if (!result.ok && result.error === "failed") return undo();
      changed();
      if (result.ok) router.push(result.href);
      else setMissingId(item.id);
    }, undo);
  }

  function markAll() {
    const before = readIds;
    const undo = () => {
      setReadIds(before);
      setMarkedAll(false);
      toast.error(t.notifications.failed);
    };
    void runOnce(async () => {
      setReadIds(new Set(items.map((n) => n.id)));
      setMarkedAll(true);
      const result = await markAllNotificationsRead();
      if (!result.ok) return undo();
      changed();
    }, undo);
  }

  return (
    <div className="space-y-5">
      {anyUnread && (
        <div className="flex justify-end">
          <Button type="button" variant="secondary" onClick={markAll} disabled={busy}>
            {t.notifications.markAll}
          </Button>
        </div>
      )}
      {GROUPS.map((group) => {
        const rows = items.filter((n) => n.group === group);
        if (rows.length === 0) return null;
        return (
          <section key={group} aria-labelledby={`group-${group}`}>
            <h2 id={`group-${group}`} className="px-1 pb-2 text-sm font-bold text-muted">
              {t.notifications[group]}
            </h2>
            <div className="fd-fade-in overflow-hidden rounded-3xl border border-border bg-surface shadow-card">
              <ul className="divide-y divide-border">
                {rows.map((n) => {
                  const unread = isUnread(n);
                  return (
                    <li key={n.id}>
                      <button
                        type="button"
                        onClick={() => open(n)}
                        className={cn(
                          "fd-press flex min-h-16 w-full items-start gap-3 px-4 py-3 text-left focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent sm:px-5",
                          unread ? "bg-accent-soft hover:brightness-[0.97]" : "hover:bg-accent-soft/60",
                        )}
                      >
                        <span
                          aria-hidden
                          className={cn("mt-2 size-2.5 shrink-0 rounded-full", unread ? "bg-gold" : "bg-transparent")}
                        />
                        <span className="min-w-0 flex-1">
                          <span className={cn("block break-words text-[0.95rem] leading-snug", unread && "font-bold")}>
                            {unread && <span className="sr-only">{t.notifications.unread}: </span>}
                            {n.text}
                          </span>
                          <time dateTime={n.createdAt} title={n.absolute} className="mt-0.5 block text-xs text-muted">
                            {n.relative}
                          </time>
                        </span>
                      </button>
                      {missingId === n.id && (
                        <p role="status" className="px-4 pb-3 text-sm text-muted sm:px-5">
                          {t.notifications.missing}
                        </p>
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
          </section>
        );
      })}
    </div>
  );
}
