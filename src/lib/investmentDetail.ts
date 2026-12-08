import type { SupabaseClient } from "@supabase/supabase-js";
import { fromCents, sumCents, toCents } from "./money";

/**
 * The investment detail view (migration 019). Display only: nothing here changes money data.
 * The view is Bengali first (Bengali digits) with small English labels, whatever the menu language is.
 */
export const L = {
  back: { bn: "সব বিনিয়োগ", en: "All investments" },
  total: { bn: "মোট বিনিয়োগ", en: "Total invested" },
  breakdown: { bn: "খরচের হিসাব", en: "Cost breakdown" },
  shares: { bn: "কোন খাতে কত", en: "Share of each cost" },
  sum: { bn: "মোট", en: "Total" },
  matched: { bn: "হিসাব মিলেছে", en: "The list matches the total" },
  mismatch: { bn: "হিসাব মেলেনি", en: "The list does not match the total" },
  mismatchMember: { bn: "খরচের তালিকাটি হালনাগাদ করা বাকি আছে।", en: "The cost list is waiting to be updated." },
  mismatchAdmin: { bn: "নিচের “খরচের তালিকা সম্পাদনা” থেকে তালিকাটি হালনাগাদ করুন।", en: "Please update the cost list below." },
  listSum: { bn: "তালিকার যোগফল", en: "List total" },
  invTotal: { bn: "বিনিয়োগের মোট", en: "Investment total" },
  difference: { bn: "পার্থক্য", en: "Difference" },
  noLines: { bn: "খরচের বিস্তারিত তালিকা এখনও যোগ করা হয়নি।", en: "The cost list has not been added yet." },
  failed: { bn: "খরচের তালিকা এখন লোড করা যাচ্ছে না।", en: "The cost list could not be loaded." },
  landPrice: { bn: "প্রতি {unit} জমির দাম", en: "Land price per unit" },
  allIn: { bn: "প্রতি {unit} সব খরচসহ", en: "All costs per unit" },
  about: { bn: "প্রায়", en: "about" },
  location: { bn: "অবস্থান", en: "Location" },
  seller: { bn: "বিক্রেতা", en: "Seller" },
  lastChange: { bn: "সর্বশেষ পরিবর্তন", en: "Last change" },
  audited: { bn: "তালিকার প্রতিটি পরিবর্তন রেকর্ডে থাকে।", en: "Every change to this list is recorded." },
  edit: { bn: "খরচের তালিকা সম্পাদনা", en: "Edit the cost list" },
  close: { bn: "বন্ধ করুন", en: "Close" },
  nameBn: { bn: "খরচের নাম", en: "Name (Bengali)" },
  nameEn: { bn: "ইংরেজি নাম (ঐচ্ছিক)", en: "English name (optional)" },
  amount: { bn: "টাকা", en: "Amount" },
  note: { bn: "নোট (ঐচ্ছিক)", en: "Note (optional)" },
  line: { bn: "লাইন", en: "Line" },
  add: { bn: "+ লাইন যোগ করুন", en: "Add a line" },
  remove: { bn: "বাদ দিন", en: "Remove" },
  save: { bn: "তালিকা সংরক্ষণ করুন", en: "Save the list" },
  saving: { bn: "সংরক্ষণ হচ্ছে…", en: "Saving…" },
  saved: { bn: "তালিকা সংরক্ষণ হয়েছে।", en: "Saved." },
  incomplete: { bn: "প্রতিটি লাইনে নাম ও টাকার অঙ্ক দিন।", en: "Every line needs a name and an amount." },
  reload: { bn: "আবার লোড করুন", en: "Reload" },
  errStale: { bn: "অন্য কেউ তালিকাটি বদলেছেন। আবার লোড করে চেষ্টা করুন। কিছু সংরক্ষণ হয়নি।", en: "Someone else changed the list. Nothing was saved." },
  errMismatch: { bn: "যোগফল বিনিয়োগের মোটের সমান নয়। কিছু সংরক্ষণ হয়নি।", en: "The sum is not equal to the total. Nothing was saved." },
  errInput: { bn: "নাম বা টাকার অঙ্ক ঠিক নেই। কিছু সংরক্ষণ হয়নি।", en: "A name or amount is not valid. Nothing was saved." },
  errAdmin: { bn: "শুধু অ্যাডমিন এটি করতে পারেন।", en: "Only an active admin can do this." },
  errGeneric: { bn: "সংরক্ষণ করা যায়নি। আবার চেষ্টা করুন।", en: "Could not save. Please try again." },
} as const;

const whole = new Intl.NumberFormat("bn-BD", { maximumFractionDigits: 0 });
const cents = new Intl.NumberFormat("bn-BD", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export const numBn = (n: number) => new Intl.NumberFormat("bn-BD", { maximumFractionDigits: 3 }).format(n);

/** ৳১২,৪১,০০০ (lakh grouping; paisa only when there are some). */
export const takaBn = (n: number) => `${n < 0 ? "-" : ""}৳${(Number.isInteger(n) ? whole : cents).format(Math.abs(n))}`;

/** share 0..1 → "৯০.৭%"; very small shares keep two decimals instead of becoming 0. */
export const percentBn = (share: number) =>
  new Intl.NumberFormat("bn-BD", { style: "percent", maximumFractionDigits: share < 0.01 ? 2 : 1 }).format(share);

/** "১,২৫,০০০" or "125000.5" typed by an admin → "125000.5"; null when it is not a positive amount. */
export function cleanAmount(text: string): string | null {
  const s = text.replace(/[০-৯]/g, (d) => String(d.charCodeAt(0) - 0x09e6)).replace(/[,\s৳]/g, "");
  return /^\d{1,12}(\.\d{1,2})?$/.test(s) && Number(s) > 0 ? s : null;
}

export type CostLine = { id: string; labelBn: string; labelEn: string | null; amount: number; note: string | null };

export type InvestmentDetail = {
  id: string;
  title: string;
  titleBn: string | null;
  status: "held" | "sold";
  purchaseDate: string;
  /** what the seller was paid */
  cost: number;
  /** cost + capitalized_costs */
  total: number;
  areaValue: number | null;
  areaUnit: string;
  areaNote: string | null;
  location: string | null;
  sellerName: string | null;
  /** active lines in display order */
  lines: CostLine[];
  linesFailed: boolean;
  /** newest updated_at of all lines this viewer can read: the RAW database string, never re-formatted */
  version: string | null;
  lastChange: { at: string; by: string | null } | null;
};

/** Do the active lines add up to the investment total? (compared in whole paisa) */
export const linesMatch = (d: Pick<InvestmentDetail, "lines" | "total">) =>
  sumCents(d.lines.map((l) => l.amount)) === toCents(d.total);

export const linesSum = (lines: CostLine[]) => fromCents(sumCents(lines.map((l) => l.amount)));

type Row = Record<string, unknown>;
const str = (v: unknown) => (typeof v === "string" && v.trim() ? v : null);

/** Everything is read with the viewer's own session, so RLS decides what comes back. */
export async function loadInvestmentDetail(supabase: SupabaseClient, id: string): Promise<InvestmentDetail | null> {
  const [inv, details, items, last] = await Promise.all([
    supabase.from("investments").select("id, title, status, purchase_date, cost, capitalized_costs").eq("id", id).maybeSingle(),
    supabase.from("investment_details").select("title_bn, area_value, area_unit, area_note, location, seller_name").eq("investment_id", id).maybeSingle(),
    supabase
      .from("investment_cost_items")
      .select("id, label_bn, label_en, amount, note, sort_order, is_deleted, updated_at")
      .eq("investment_id", id)
      .order("updated_at", { ascending: false }),
    supabase.rpc("investment_costs_last_change", { p_investment: id }),
  ]);
  for (const r of [inv, details, items, last]) if (r.error) console.error("investment detail error code:", r.error.code ?? "unknown");
  if (!inv.data) return null;

  const i = inv.data as Row;
  const d = (details.data ?? {}) as Row;
  const all = (items.data ?? []) as Row[];
  const change = ((last.data ?? []) as Row[])[0];

  return {
    id: String(i.id),
    title: String(i.title),
    titleBn: str(d.title_bn),
    status: i.status === "sold" ? "sold" : "held",
    purchaseDate: String(i.purchase_date),
    cost: Number(i.cost),
    total: fromCents(toCents(i.cost as number) + toCents(i.capitalized_costs as number)),
    areaValue: d.area_value == null ? null : Number(d.area_value),
    areaUnit: str(d.area_unit) ?? "শতাংশ",
    areaNote: str(d.area_note),
    location: str(d.location),
    sellerName: str(d.seller_name),
    lines: all
      .filter((r) => !r.is_deleted)
      .sort((a, b) => Number(a.sort_order) - Number(b.sort_order))
      .map((r) => ({ id: String(r.id), labelBn: String(r.label_bn), labelEn: str(r.label_en), amount: Number(r.amount), note: str(r.note) })),
    linesFailed: !!items.error,
    version: all.length ? String(all[0].updated_at) : null,
    lastChange: change ? { at: String(change.changed_at), by: str(change.changed_by_name) } : null,
  };
}
