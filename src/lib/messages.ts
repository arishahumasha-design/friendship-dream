import type { SupabaseClient } from "@supabase/supabase-js";

/** Hadith / Quran / quote shown on the public welcome page (table public.messages, migration 016). */
export const MESSAGE_KINDS = ["hadith", "quran", "quote"] as const;
export type MessageKind = (typeof MESSAGE_KINDS)[number];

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
};

/** Only columns anon is allowed to read (not created_by). */
const COLUMNS = "id, kind, body_bn, arabic, source, category, status, is_pinned, sort_order, verified_by_admin";

/**
 * `publishedOnly` filters explicitly: admins may also read drafts, and drafts must never
 * show on the welcome page. `failed` is true if the table cannot be read (e.g. 016 not run yet).
 */
export async function loadMessages(supabase: SupabaseClient, { publishedOnly }: { publishedOnly: boolean }) {
  let q = supabase
    .from("messages")
    .select(COLUMNS)
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: true });
  if (publishedOnly) q = q.eq("status", "published");
  const { data, error } = await q;
  if (error) console.error("messages error code:", error.code ?? "unknown");
  const rows: Message[] = ((data ?? []) as Record<string, unknown>[]).map((r) => ({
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
  }));
  return { rows, failed: !!error };
}

/** 1 for 1 January, by the calendar date in Bangladesh. */
export function dayOfYear(now = new Date()) {
  const [y, m, d] = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Dhaka" }).format(now).split("-").map(Number);
  return Math.round((Date.UTC(y, m - 1, d) - Date.UTC(y, 0, 0)) / 86_400_000);
}

/** The pinned message if there is one, otherwise one picked by the date, so it changes every day. */
export function messageOfTheDay(published: Message[], day = dayOfYear()): Message | null {
  if (published.length === 0) return null;
  return published.find((m) => m.pinned) ?? published[day % published.length];
}
