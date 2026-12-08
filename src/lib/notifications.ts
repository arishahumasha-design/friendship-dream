/**
 * The one place that turns a stored notification (type + data snapshot) into words and a link.
 * The database stores no sentences, so wording can change without touching old rows.
 * Safe to import in server and client code.
 */
import { formatDate, formatTaka } from "./format";
import type { Lang } from "./i18n/types";

export const NOTIFICATION_TYPES = [
  "notice_posted",
  "notice_updated",
  "deposit_submitted",
  "deposit_approved",
  "deposit_rejected",
] as const;
export type NotificationType = (typeof NOTIFICATION_TYPES)[number];

export type NotificationData = {
  title?: string;
  member_name?: string | null;
  member_name_bn?: string | null;
  amount?: number | string;
  reason?: string | null;
};

/** Fired in the browser after rows were marked read, so the header bell counts again. */
export const NOTIFICATIONS_CHANGED = "fd:notifications-changed";

export const NOTIFICATIONS_PAGE_SIZE = 50;

export function isNotificationType(value: unknown): value is NotificationType {
  return (NOTIFICATION_TYPES as readonly unknown[]).includes(value);
}

type Text = (data: NotificationData, lang: Lang) => string;

const taka = (data: NotificationData) => (data.amount === undefined ? "" : formatTaka(data.amount));
const name = (data: NotificationData, lang: Lang) =>
  (lang === "bn" ? data.member_name_bn?.trim() || data.member_name?.trim() : data.member_name?.trim()) ||
  (lang === "bn" ? "একজন সদস্য" : "A member");

const TEXT: Record<NotificationType, Record<Lang, Text>> = {
  notice_posted: {
    bn: (d) => `নতুন নোটিশ: ${d.title ?? ""}`,
    en: (d) => `New notice: ${d.title ?? ""}`,
  },
  notice_updated: {
    bn: (d) => `নোটিশ আপডেট হয়েছে: ${d.title ?? ""}`,
    en: (d) => `Notice updated: ${d.title ?? ""}`,
  },
  deposit_submitted: {
    bn: (d, l) => `${name(d, l)} ${taka(d)} জমার অনুরোধ করেছেন`,
    en: (d, l) => `${name(d, l)} asked to deposit ${taka(d)}`,
  },
  deposit_approved: {
    bn: (d) => `আপনার ${taka(d)} জমা অনুমোদিত হয়েছে`,
    en: (d) => `Your deposit of ${taka(d)} was approved`,
  },
  deposit_rejected: {
    bn: (d) => `আপনার জমা বাতিল হয়েছে${d.reason ? ` — কারণ: ${d.reason}` : ""}`,
    en: (d) => `Your deposit was rejected${d.reason ? ` — reason: ${d.reason}` : ""}`,
  },
};

export function notificationText(type: NotificationType, data: NotificationData, lang: Lang) {
  return TEXT[type][lang](data, lang);
}

/** What the target looks like right now (looked up when the row is tapped). */
export type NotificationTarget =
  | { kind: "notice"; id: string; page: number }
  | { kind: "deposit"; id: string; memberId: string; status: "pending" | "approved" | "rejected" };

/** Deep link for a tapped notification. */
export function notificationHref(type: NotificationType, target: NotificationTarget) {
  if (target.kind === "notice") {
    return `/notices${target.page > 1 ? `?page=${target.page}` : ""}#notice-${target.id}`;
  }
  const anchor = `#deposit-${target.id}`;
  if (type !== "deposit_submitted") return `/deposits${anchor}`;
  // admins: the waiting queue, or (already reviewed) that member's row in the matching tab
  if (target.status === "pending") return `/admin/deposits${anchor}`;
  return `/admin/deposits?tab=${target.status}&member=${target.memberId}${anchor}`;
}

export type NotificationGroup = "today" | "yesterday" | "earlier";

const dhakaDay = (date: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Dhaka" }).format(date);

/** Today / yesterday / earlier, by the calendar day in Bangladesh. */
export function notificationGroup(iso: string, now = new Date()): NotificationGroup {
  const day = dhakaDay(new Date(iso));
  if (day >= dhakaDay(now)) return "today";
  // Bangladesh has no daylight saving, so 24 hours earlier is always the previous day
  return day === dhakaDay(new Date(now.getTime() - 86_400_000)) ? "yesterday" : "earlier";
}

/** "৫ মিনিট আগে" / "5 minutes ago"; older than a month shows the date. */
export function relativeTime(iso: string, lang: Lang, now = new Date()) {
  const seconds = Math.max(0, Math.round((now.getTime() - new Date(iso).getTime()) / 1000));
  if (seconds < 60) return lang === "bn" ? "এইমাত্র" : "just now";
  const format = new Intl.RelativeTimeFormat(lang === "bn" ? "bn-BD" : "en-GB", { numeric: "always" });
  if (seconds < 3600) return format.format(-Math.floor(seconds / 60), "minute");
  if (seconds < 86_400) return format.format(-Math.floor(seconds / 3600), "hour");
  if (seconds < 30 * 86_400) return format.format(-Math.floor(seconds / 86_400), "day");
  return formatDate(iso, lang);
}

/** Digits in the viewer's language (৩ / 3). */
export function formatCount(n: number, lang: Lang) {
  return new Intl.NumberFormat(lang === "bn" ? "bn-BD" : "en-GB", { useGrouping: false }).format(n);
}
