"use server";

import { revalidatePath } from "next/cache";
import { getCurrentProfile, isAdminRole } from "@/lib/auth";
import { NOTICES_PAGE_SIZE } from "@/lib/content";
import { isNotificationType, notificationHref, type NotificationTarget } from "@/lib/notifications";
import { createClient } from "@/lib/supabase/server";

/**
 * Notification actions run with the signed-in user's own session. RLS only lets them see and mark
 * their own rows; the only write is the mark_notifications_read() function.
 */
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type OpenResult = { ok: true; href: string } | { ok: false; error: "missing" | "failed" };

async function activeMember() {
  const me = await getCurrentProfile();
  return me && me.status === "active" ? me : null;
}

/** Mark one notification read and say where it leads, or that the thing it was about is gone. */
export async function openNotification(id: unknown): Promise<OpenResult> {
  const me = await activeMember();
  if (!me || typeof id !== "string" || !UUID_RE.test(id)) return { ok: false, error: "failed" };

  const supabase = await createClient();
  const { data: row, error } = await supabase
    .from("notifications")
    .select("type, entity_id")
    .eq("id", id)
    .maybeSingle();
  if (error) return { ok: false, error: "failed" };
  if (!row || !isNotificationType(row.type)) return { ok: false, error: "missing" };

  // A failed "mark read" must not stop the member from reaching the page; the row just stays unread.
  const marked = await supabase.rpc("mark_notifications_read", { ids: [id] });
  if (marked.error) console.error("notification read error code:", marked.error.code ?? "unknown");
  revalidatePath("/notifications");

  let target: NotificationTarget;
  if (row.type === "notice_posted" || row.type === "notice_updated") {
    // same order as loadNotices(), so the page number matches
    const { data, error: listError } = await supabase
      .from("notices")
      .select("id")
      .order("pinned", { ascending: false })
      .order("pinned_at", { ascending: false, nullsFirst: false })
      .order("created_at", { ascending: false })
      .limit(1000);
    if (listError) return { ok: false, error: "failed" };
    const at = (data ?? []).findIndex((n) => n.id === row.entity_id);
    if (at < 0) return { ok: false, error: "missing" };
    target = { kind: "notice", id: row.entity_id, page: Math.floor(at / NOTICES_PAGE_SIZE) + 1 };
  } else {
    const { data: dep, error: depError } = await supabase
      .from("deposits")
      .select("id, member_id, status")
      .eq("id", row.entity_id)
      .maybeSingle();
    if (depError) return { ok: false, error: "failed" };
    const allowed = row.type === "deposit_submitted" ? isAdminRole(me.role) : dep?.member_id === me.id;
    if (!dep || !allowed) return { ok: false, error: "missing" };
    target = { kind: "deposit", id: dep.id, memberId: dep.member_id, status: dep.status };
  }
  return { ok: true, href: notificationHref(row.type, target) };
}

export async function markAllNotificationsRead(): Promise<{ ok: boolean }> {
  if (!(await activeMember())) return { ok: false };
  const supabase = await createClient();
  const { error } = await supabase.rpc("mark_notifications_read");
  if (error) {
    console.error("notification read-all error code:", error.code ?? "unknown");
    return { ok: false };
  }
  revalidatePath("/notifications");
  return { ok: true };
}
