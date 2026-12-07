import type { Metadata } from "next";
import Link from "next/link";
import { MessageAdminRow, MessageForm } from "@/components/MessageForms";
import { Alert, Card } from "@/components/ui";
import { requireAdmin } from "@/lib/auth";
import { getI18n } from "@/lib/i18n/server";
import { loadMessages } from "@/lib/messages";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Messages" };

/** Any admin manages the hadith / Quran / quote messages of the welcome page. */
export default async function AdminMessagesPage() {
  const [{ t }] = await Promise.all([getI18n(), requireAdmin()]);
  const { rows, failed } = await loadMessages(await createClient(), { publishedOnly: false });
  const m = t.messagesAdmin;

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-8 sm:py-10">
      <Link href="/admin" className="text-sm font-semibold text-accent hover:underline">
        ← {t.admin.title}
      </Link>
      <h1 className="mt-2 text-3xl font-bold tracking-tight">{m.title}</h1>
      <p className="mt-1.5 text-sm text-muted">{m.subtitle}</p>
      {failed ? (
        <div className="mt-6">
          <Alert tone="error">{m.notReady}</Alert>
        </div>
      ) : (
        <div className="mt-6 space-y-4">
          <Card className="space-y-4">
            <h2 className="text-lg font-bold">{m.newPost}</h2>
            <MessageForm />
          </Card>
          {rows.length === 0 ? (
            <Card className="text-center text-sm text-muted">{m.empty}</Card>
          ) : (
            <ul className="space-y-3">
              {rows.map((row) => (
                <li key={row.id}>
                  <MessageAdminRow message={row} />
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
