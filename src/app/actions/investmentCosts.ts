"use server";

import { revalidatePath } from "next/cache";
import { getCurrentProfile, isAdminRole } from "@/lib/auth";
import { cleanAmount } from "@/lib/investmentDetail";
import { createClient } from "@/lib/supabase/server";

/**
 * Saves the whole cost list through save_investment_costs() with the admin's own session.
 * The database checks everything again; raw database text is never sent to the browser.
 */
export type CostSaveResult = { ok: true } | { ok: false; error: "errStale" | "errMismatch" | "errInput" | "errAdmin" | "errGeneric" };

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
// a database timestamp, passed back EXACTLY as it came (never parsed into a Date: that loses microseconds)
const STAMP_RE = /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}:\d{2}(\.\d{1,6})?(Z|[+-]\d{2}(:?\d{2})?)$/;

const text = (v: unknown) => (typeof v === "string" ? v.trim() : "");

export async function saveInvestmentCosts(input: unknown): Promise<CostSaveResult> {
  const me = await getCurrentProfile();
  if (!me || me.status !== "active" || !isAdminRole(me.role)) return { ok: false, error: "errAdmin" };

  const i = (input ?? {}) as { investmentId?: unknown; version?: unknown; lines?: unknown };
  const id = text(i.investmentId);
  const version = i.version === null ? null : typeof i.version === "string" && STAMP_RE.test(i.version) ? i.version : undefined;
  if (!UUID_RE.test(id) || version === undefined || !Array.isArray(i.lines) || i.lines.length < 1 || i.lines.length > 50) {
    return { ok: false, error: "errInput" };
  }

  const items = [];
  for (const raw of i.lines) {
    const line = (raw ?? {}) as Record<string, unknown>;
    const labelBn = text(line.labelBn);
    const labelEn = text(line.labelEn);
    const note = text(line.note);
    const amount = cleanAmount(text(line.amount));
    const lineId = text(line.id);
    if (!labelBn || labelBn.length > 120 || labelEn.length > 120 || note.length > 300 || !amount || (lineId && !UUID_RE.test(lineId))) {
      return { ok: false, error: "errInput" };
    }
    items.push({ id: lineId || null, label_bn: labelBn, label_en: labelEn || null, amount, note: note || null });
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("save_investment_costs", { p_investment: id, p_items: items, p_expected: version });
  if (error) {
    const m = error.message ?? "";
    if (/changed by someone else/i.test(m)) return { ok: false, error: "errStale" };
    if (/add up to/i.test(m)) return { ok: false, error: "errMismatch" };
    if (/Only an active admin|permission denied/i.test(m)) return { ok: false, error: "errAdmin" };
    console.error("save_investment_costs error code:", error.code ?? "unknown");
    return { ok: false, error: "errGeneric" };
  }
  revalidatePath(`/investments/${id}`);
  return { ok: true };
}
