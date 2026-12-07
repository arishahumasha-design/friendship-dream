import type { SupabaseClient } from "@supabase/supabase-js";

/** Hadith / Quran / quote shown on the public welcome page (table public.messages, migration 016). */
export const MESSAGE_KINDS = ["hadith", "quran", "quote"] as const;
export type MessageKind = (typeof MESSAGE_KINDS)[number];

/** Where a message appears on the welcome page (migration 018). */
export const SHOW_IN = ["both", "daily", "showcase"] as const;
export type ShowIn = (typeof SHOW_IN)[number];

export type Message = {
  id: string;
  kind: MessageKind;
  bodyBn: string;
  arabic: string;
  source: string;
  category: string;
  published: boolean;
  pinned: boolean;
  sortOrder: number;
  verified: boolean;
  /** 0 to 3 "ask yourself" questions (migration 017). */
  reflections: string[];
  /** 'both' until migration 018 is run. */
  showIn: ShowIn;
};

/** At most this many questions per message, each at most REFLECTION_MAX characters. */
export const MAX_REFLECTIONS = 3;
export const REFLECTION_MAX = 140;

/** Shown when a message has no questions of its own. */
export const FALLBACK_REFLECTIONS = ["আজ কি একটা ভালো কাজ করেছি?", "আজ কি আল্লাহকে স্মরণ করেছি?"];

/** Only columns anon is allowed to read (not created_by). */
const BASE_COLUMNS = "id, kind, body_bn, arabic, source, category, status, is_pinned, sort_order, verified_by_admin";
// newest first: if a column is missing (migration not run yet) the next, shorter list is tried
const COLUMN_SETS = [`${BASE_COLUMNS}, reflection_bn, show_in`, `${BASE_COLUMNS}, reflection_bn`, BASE_COLUMNS];

/**
 * `publishedOnly` filters explicitly: admins may also read drafts, and drafts must never
 * show on the welcome page. `failed` is true if the table cannot be read (e.g. 016 not run yet).
 */
export async function loadMessages(supabase: SupabaseClient, { publishedOnly }: { publishedOnly: boolean }) {
  const query = (columns: string) => {
    let q = supabase
      .from("messages")
      .select(columns)
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: true });
    if (publishedOnly) q = q.eq("status", "published");
    return q;
  };
  let { data, error } = await query(COLUMN_SETS[0]);
  // 017 / 018 not run yet: the column does not exist, so read without it
  for (const columns of COLUMN_SETS.slice(1)) {
    if (error?.code !== "42703") break;
    ({ data, error } = await query(columns));
  }
  if (error) console.error("messages error code:", error.code ?? "unknown");
  const rows: Message[] = ((data ?? []) as unknown as Record<string, unknown>[]).map((r) => ({
    id: String(r.id),
    kind: r.kind as MessageKind,
    bodyBn: String(r.body_bn),
    arabic: r.arabic ? String(r.arabic) : "",
    source: r.source ? String(r.source) : "",
    category: r.category ? String(r.category) : "",
    published: r.status === "published",
    pinned: r.is_pinned === true,
    sortOrder: Number(r.sort_order),
    verified: r.verified_by_admin === true,
    reflections: Array.isArray(r.reflection_bn)
      ? (r.reflection_bn as unknown[]).filter((q): q is string => typeof q === "string" && q.trim() !== "").slice(0, MAX_REFLECTIONS)
      : [],
    showIn: (SHOW_IN as readonly unknown[]).includes(r.show_in) ? (r.show_in as ShowIn) : "both",
  }));
  return { rows, failed: !!error };
}

/** Hour (0-23) and weekday (0 = Sunday, 5 = Friday) in Bangladesh. */
export function dhakaClock(now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Dhaka", hour: "numeric", hourCycle: "h23", weekday: "short" }).formatToParts(now);
  const hour = Number(parts.find((p) => p.type === "hour")?.value ?? 0) % 24;
  const weekday = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(parts.find((p) => p.type === "weekday")?.value ?? "");
  return { hour, weekday };
}

export type DayPart = "morning" | "noon" | "afternoon" | "evening" | "night";
export function dayPart(hour: number): DayPart {
  if (hour >= 5 && hour < 12) return "morning";
  if (hour >= 12 && hour < 15) return "noon";
  if (hour >= 15 && hour < 18) return "afternoon";
  if (hour >= 18 && hour < 20) return "evening";
  return "night";
}

/** 1 for 1 January, by the calendar date in Bangladesh. */
export function dayOfYear(now = new Date()) {
  const [y, m, d] = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Dhaka" }).format(now).split("-").map(Number);
  return Math.round((Date.UTC(y, m - 1, d) - Date.UTC(y, 0, 0)) / 86_400_000);
}

/**
 * The messages for one place on the welcome page. Falls back to all of them
 * when none is marked for that place, so the place is never empty while messages exist.
 */
export function messagesFor(place: "daily" | "showcase", published: Message[]) {
  const mine = published.filter((m) => m.showIn === place || m.showIn === "both");
  return mine.length ? mine : published;
}

/** The pinned message if there is one, otherwise one picked by the date, so it changes every day. */
export function messageOfTheDay(published: Message[], day = dayOfYear()): Message | null {
  if (published.length === 0) return null;
  return published.find((m) => m.pinned) ?? published[day % published.length];
}
