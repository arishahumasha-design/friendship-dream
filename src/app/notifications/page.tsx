import type { Metadata } from "next";
import { NotificationList, type NotificationItem } from "@/components/NotificationList";
import { Pager } from "@/components/Pager";
import { Alert, Card } from "@/components/ui";
import { requireActiveMember } from "@/lib/auth";
import { formatDateTime } from "@/lib/format";
import { getI18n } from "@/lib/i18n/server";
import {
  isNotificationType,
  NOTIFICATIONS_PAGE_SIZE,
  notificationGroup,
  notificationText,
  relativeTime,
  type NotificationData,
} from "@/lib/notifications";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Notifications" };

/** The signed-in member's own notifications (RLS), newest first. */
export default async function NotificationsPage({ searchParams }: PageProps<"/notifications">) {
  const [{ t, lang }] = await Promise.all([getI18n(), requireActiveMember()]);
  const sp = await searchParams;
  const page = Math.max(1, Math.floor(Number(typeof sp.page === "string" ? sp.page : 1)) || 1);
  const supabase = await createClient();

  const [list, unread] = await Promise.all([
    supabase
      .from("notifications")
      .select("id, type, data, created_at, read_at", { count: "exact" })
      .order("created_at", { ascending: false })
      .order("id")
      .range((page - 1) * NOTIFICATIONS_PAGE_SIZE, page * NOTIFICATIONS_PAGE_SIZE - 1),
    supabase.from("notifications").select("id", { count: "exact", head: true }).is("read_at", null),
  ]);
  if (list.error) console.error("notifications error code:", list.error.code ?? "unknown");

  const now = new Date();
  const items: NotificationItem[] = (list.data ?? []).flatMap((r) =>
    isNotificationType(r.type)
      ? [
          {
            id: r.id as string,
            text: notificationText(r.type, (r.data ?? {}) as NotificationData, lang),
            createdAt: r.created_at as string,
            relative: relativeTime(r.created_at as string, lang, now),
            absolute: formatDateTime(r.created_at as string, lang),
            group: notificationGroup(r.created_at as string, now),
            unread: r.read_at === null,
          },
        ]
      : [],
  );

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-8 sm:py-10">
      <h1 className="text-3xl font-bold tracking-tight">{t.notifications.title}</h1>
      <div className="mt-6 space-y-4">
        {list.error ? (
          <Alert>{t.notifications.loadError}</Alert>
        ) : items.length === 0 ? (
          <Card className="text-center text-sm text-muted">{t.notifications.empty}</Card>
        ) : (
          // key: a new page of rows starts with a clean optimistic state
          <NotificationList key={page} items={items} hasUnread={(unread.count ?? 0) > 0} />
        )}
        <Pager
          page={page}
          totalPages={Math.max(1, Math.ceil((list.count ?? 0) / NOTIFICATIONS_PAGE_SIZE))}
          hrefFor={(p) => `/notifications?page=${p}`}
        />
      </div>
    </div>
  );
}
