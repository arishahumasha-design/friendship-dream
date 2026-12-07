"use server";

import { revalidatePath } from "next/cache";
import { getCurrentProfile, isAdminRole } from "@/lib/auth";
import { getI18n } from "@/lib/i18n/server";
import { MAX_REFLECTIONS, MESSAGE_KINDS, REFLECTION_MAX, SHOW_IN, type MessageKind, type ShowIn } from "@/lib/messages";
import { createClient } from "@/lib/supabase/server";

/**
 * Welcome-page messages (hadith / Quran / quote). Any active admin. The actions run with the
 * signed-in user's own session: RLS, the table constraints and the audit trigger (016) do the rest.
 */
export type MessageResult = { ok: true } | { ok: false; message: string };

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const isUuid = (v: unknown): v is string => typeof v === "string" && UUID_RE.test(v);
const text = (v: unknown) => (typeof v === "string" ? v.trim() : "");

async function asAdmin() {
  const [{ t }, me] = await Promise.all([getI18n(), getCurrentProfile()]);
  if (!me || me.status !== "active" || !isAdminRole(me.role)) return { ok: false as const, message: t.content.errAdminOnly };
  return { ok: true as const, t, supabase: await createClient() };
}

function fail(t: Awaited<ReturnType<typeof getI18n>>["t"], error: { code?: string; message?: string }): MessageResult {
  if (error.code === "42501") return { ok: false, message: t.content.errNotAllowed };
  // reflection_bn missing: migration 017 not run yet
  if (error.code === "42703" || error.code === "PGRST204") {
    return { ok: false, message: error.message?.includes("show_in") ? t.messagesAdmin.notReady018 : t.messagesAdmin.notReady017 };
  }
  if (error.code === "23514" && error.message?.includes("messages_hadith_verified")) {
    return { ok: false, message: t.messagesAdmin.errVerify };
  }
  console.error("messages error code:", error.code ?? "unknown");
  return { ok: false, message: t.content.errGeneric };
}

function done(): MessageResult {
  revalidatePath("/");
  revalidatePath("/admin/messages");
  return { ok: true };
}

/** Create a message, or update it when `id` is given. */
export async function saveMessage(input: unknown): Promise<MessageResult> {
  const a = await asAdmin();
  if (!a.ok) return a;
  if (input === null || typeof input !== "object") return { ok: false, message: a.t.content.errGeneric };
  const i = input as Record<string, unknown>;
  const m = a.t.messagesAdmin;

  const kind = i.kind as MessageKind;
  const status = i.status === "published" ? "published" : "draft";
  const body = text(i.bodyBn);
  const arabic = text(i.arabic);
  const source = text(i.source);
  const category = text(i.category);
  const verified = i.verified === true;
  const sortOrder = Number(i.sortOrder);
  const showIn = (SHOW_IN as readonly unknown[]).includes(i.showIn) ? (i.showIn as ShowIn) : null;
  if (!showIn) return { ok: false, message: a.t.content.errGeneric };
  if (!Array.isArray(i.reflections) || i.reflections.length > MAX_REFLECTIONS) return { ok: false, message: a.t.content.errGeneric };
  const reflections = i.reflections.map(text).filter(Boolean);

  if (!MESSAGE_KINDS.includes(kind) || !Number.isInteger(sortOrder) || Math.abs(sortOrder) > 100000) {
    return { ok: false, message: a.t.content.errGeneric };
  }
  if (!body || body.length > 1000) return { ok: false, message: m.errBody };
  if (kind !== "quote" && !source) return { ok: false, message: m.errSource };
  if (arabic.length > 1000 || source.length > 200 || category.length > 40) return { ok: false, message: m.errLong };
  if (reflections.some((q) => q.length > REFLECTION_MAX)) return { ok: false, message: m.errReflection };
  if (kind === "hadith" && status === "published" && !verified) return { ok: false, message: m.errVerify };

  const row = {
    kind,
    status,
    body_bn: body,
    arabic: arabic || null,
    source: source || null,
    category: category || null,
    verified_by_admin: verified,
    sort_order: sortOrder,
    reflection_bn: reflections.length ? reflections : null,
  };
  const id = isUuid(i.id) ? i.id : null;
  const write = (values: Record<string, unknown>) =>
    id
      ? a.supabase.from("messages").update(values).eq("id", id).select("id")
      : a.supabase.from("messages").insert(values).select("id");

  let { data, error } = await write({ ...row, show_in: showIn });
  // 018 not run yet: 'both' is what every message means anyway, so save without the column
  if (error && (error.code === "PGRST204" || error.code === "42703") && error.message?.includes("show_in") && showIn === "both") {
    ({ data, error } = await write(row));
  }
  if (error) return fail(a.t, error);
  if (!data || data.length === 0) return { ok: false, message: a.t.content.errNotFound };
  return done();
}

/** Publish / unpublish, or pin / unpin (the database keeps only one pin, on a published message). */
export async function setMessageFlag(id: unknown, flag: unknown, on: unknown): Promise<MessageResult> {
  const a = await asAdmin();
  if (!a.ok) return a;
  if (!isUuid(id) || (flag !== "published" && flag !== "pinned") || typeof on !== "boolean") {
    return { ok: false, message: a.t.content.errGeneric };
  }
  const patch = flag === "published" ? { status: on ? "published" : "draft" } : { is_pinned: on };
  const { data, error } = await a.supabase.from("messages").update(patch).eq("id", id).select("id");
  if (error) return fail(a.t, error);
  if (!data || data.length === 0) return { ok: false, message: a.t.content.errNotFound };
  return done();
}

export async function deleteMessage(id: unknown): Promise<MessageResult> {
  const a = await asAdmin();
  if (!a.ok) return a;
  if (!isUuid(id)) return { ok: false, message: a.t.content.errGeneric };
  const { data, error } = await a.supabase.from("messages").delete().eq("id", id).select("id");
  if (error) return fail(a.t, error);
  if (!data || data.length === 0) return { ok: false, message: a.t.content.errNotFound };
  return done();
}
