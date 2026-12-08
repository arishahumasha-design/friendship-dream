"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { deleteMessage, saveMessage, setMessageFlag, type MessageResult } from "@/app/actions/messages";
import { MAX_REFLECTIONS, MESSAGE_KINDS, REFLECTION_MAX, SHOW_IN, type Message, type MessageKind, type ShowIn } from "@/lib/messages";
import { useBusy } from "@/lib/useBusy";
import { useI18n } from "./I18nProvider";
import { useToast } from "./Toast";
import { Alert, Button, Card, Chip, Field, Select, TextArea } from "./ui";

const CATEGORIES = ["business", "friendship", "success", "growth"];

/** New post form, or the edit form of one message (pass `message`). */
export function MessageForm({ message, onDone }: { message?: Message; onDone?: () => void }) {
  const { t } = useI18n();
  const router = useRouter();
  const m = t.messagesAdmin;
  const empty = {
    kind: "hadith" as MessageKind,
    bodyBn: "",
    arabic: "",
    source: "",
    category: "",
    status: "draft",
    sortOrder: "0",
    verified: false,
    reflections: ["", "", ""],
    showIn: "both" as ShowIn,
  };
  const [f, setF] = useState(
    message
      ? {
          kind: message.kind,
          bodyBn: message.bodyBn,
          arabic: message.arabic,
          source: message.source,
          category: message.category,
          status: message.published ? "published" : "draft",
          sortOrder: String(message.sortOrder),
          // after an edit the source has to be checked and ticked again
          verified: false,
          reflections: Array.from({ length: MAX_REFLECTIONS }, (_, k) => message.reflections[k] ?? ""),
          showIn: message.showIn,
        }
      : empty,
  );
  const [busy, runOnce] = useBusy();
  const [error, setError] = useState<string | null>(null);
  const toast = useToast();
  const id = message?.id ?? "new";
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF((s) => ({ ...s, [k]: e.target.value }));

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    // editing a published hadith: the source must be ticked as checked again (also enforced on the server)
    if (message && f.kind === "hadith" && f.status === "published" && !f.verified) {
      return setError(m.errVerify);
    }
    await runOnce(
      async () => {
        setError(null);
        const res = await saveMessage({ id: message?.id, ...f, sortOrder: Number(f.sortOrder || 0) });
        if (!res.ok) return setError(res.message);
        if (!message) setF(empty);
        toast.success(m.saved, { toTop: !message });
        router.refresh();
        onDone?.();
      },
      () => setError(t.errors.saveFailed),
    );
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4" noValidate>
      <Select id={`mk-${id}`} label={m.kind} value={f.kind} onChange={set("kind")}>
        {MESSAGE_KINDS.map((k) => (
          <option key={k} value={k}>
            {t.welcome[`kind_${k}`]}
          </option>
        ))}
      </Select>
      <TextArea id={`mb-${id}`} lang="bn" label={m.bodyBn} value={f.bodyBn} onChange={set("bodyBn")} rows={4} maxLength={1000} />
      {f.kind !== "quote" && (
        <TextArea id={`ma-${id}`} lang="ar" dir="rtl" label={m.arabic} hint={m.arabicHint} value={f.arabic} onChange={set("arabic")} maxLength={1000} />
      )}
      <Select id={`mw-${id}`} label={m.showIn} hint={m.showInHint} value={f.showIn} onChange={set("showIn")}>
        {SHOW_IN.map((p) => (
          <option key={p} value={p}>
            {m[`showIn_${p}`]}
          </option>
        ))}
      </Select>
      <Field id={`ms-${id}`} label={m.source} hint={m.sourceHint} value={f.source} onChange={set("source")} maxLength={200} />
      <div className="grid gap-4 sm:grid-cols-3">
        <Field id={`mc-${id}`} label={m.category} value={f.category} onChange={set("category")} maxLength={40} list="message-categories" />
        <Select id={`mt-${id}`} label={m.status} value={f.status} onChange={set("status")}>
          <option value="draft">{m.status_draft}</option>
          <option value="published">{m.status_published}</option>
        </Select>
        <Field id={`mo-${id}`} type="number" step={1} label={m.sortOrder} value={f.sortOrder} onChange={set("sortOrder")} />
      </div>
      <fieldset className="space-y-2">
        <legend className="text-sm font-medium">{m.reflections}</legend>
        <p className="text-xs text-muted">{m.reflectionsHint}</p>
        {f.reflections.map((q, k) => (
          <input
            key={k}
            aria-label={`${m.reflections} ${k + 1}`}
            lang="bn"
            value={q}
            maxLength={REFLECTION_MAX}
            onChange={(e) =>
              setF((s) => ({ ...s, reflections: s.reflections.map((x, j) => (j === k ? e.target.value : x)) }))
            }
            className="block h-11 w-full rounded-[14px] border border-border bg-surface-strong px-4 text-base text-fg focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/30"
          />
        ))}
      </fieldset>
      <datalist id="message-categories">
        {CATEGORIES.map((c) => (
          <option key={c} value={c} />
        ))}
      </datalist>
      <label htmlFor={`mv-${id}`} className="flex cursor-pointer items-start gap-3 rounded-xl border border-border px-4 py-3">
        <input
          id={`mv-${id}`}
          type="checkbox"
          checked={f.verified}
          onChange={(e) => setF((s) => ({ ...s, verified: e.target.checked }))}
          className="mt-1 size-4 accent-[var(--color-accent)]"
        />
        <span>
          <span className="block text-sm font-semibold">{m.verified}</span>
          <span className="block text-xs text-muted">{m.verifiedHint}</span>
        </span>
      </label>
      {error && <Alert>{error}</Alert>}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={busy} className="w-full sm:w-auto sm:min-w-40">
          {busy ? m.working : m.save}
        </Button>
        {onDone && (
          <Button type="button" variant="ghost" onClick={onDone} className="w-full sm:w-auto">
            {m.cancel}
          </Button>
        )}
      </div>
    </form>
  );
}

/** One message in the admin list: publish / unpublish, pin, edit, delete (with a confirm step). */
export function MessageAdminRow({ message }: { message: Message }) {
  const { t } = useI18n();
  const router = useRouter();
  const m = t.messagesAdmin;
  const [mode, setMode] = useState<"view" | "edit" | "confirmDelete">("view");
  const [busy, runOnce] = useBusy();
  const [error, setError] = useState<string | null>(null);
  const toast = useToast();

  function run(action: () => Promise<MessageResult>, done: string = m.saved) {
    return runOnce(
      async () => {
        setError(null);
        const res = await action();
        if (!res.ok) return setError(res.message);
        toast.success(done);
        router.refresh();
      },
      () => setError(t.errors.saveFailed),
    );
  }

  return (
    <Card className="space-y-3 p-4 sm:p-5">
      <div className="flex flex-wrap items-center gap-2">
        <Chip>{t.welcome[`kind_${message.kind}`]}</Chip>
        <Chip tone={message.published ? "accent" : "neutral"}>{message.published ? m.status_published : m.status_draft}</Chip>
        {message.pinned && <Chip tone="gold">{m.pinned}</Chip>}
        <Chip>{m[`showIn_${message.showIn}`]}</Chip>
        {message.category && <Chip>{message.category}</Chip>}
      </div>

      {mode === "edit" ? (
        <MessageForm message={message} onDone={() => setMode("view")} />
      ) : (
        <>
          {message.arabic && (
            <p dir="rtl" lang="ar" className="break-words text-lg leading-loose">
              {message.arabic}
            </p>
          )}
          <p lang="bn" className="whitespace-pre-line break-words">
            {message.bodyBn}
          </p>
          {message.source && <p className="text-sm text-muted">— {message.source}</p>}
          {message.reflections.length > 0 && (
            <ul lang="bn" className="list-inside list-disc text-sm text-muted">
              {message.reflections.map((q, k) => (
                <li key={k}>{q}</li>
              ))}
            </ul>
          )}
          {error && <Alert>{error}</Alert>}

          {mode === "confirmDelete" ? (
            <div className="flex flex-wrap items-center gap-2">
              <p className="w-full text-sm font-semibold">{m.confirmDelete}</p>
              <Button type="button" variant="danger" disabled={busy} onClick={() => run(() => deleteMessage(message.id), m.deleted)}>
                {busy ? m.working : m.yesDelete}
              </Button>
              <Button type="button" variant="ghost" onClick={() => setMode("view")}>
                {m.cancel}
              </Button>
            </div>
          ) : (
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant={message.published ? "secondary" : "primary"}
                disabled={busy}
                onClick={() => run(() => setMessageFlag(message.id, "published", !message.published))}
              >
                {message.published ? m.unpublish : m.publish}
              </Button>
              {message.published && (
                <Button
                  type="button"
                  variant="secondary"
                  disabled={busy}
                  onClick={() => run(() => setMessageFlag(message.id, "pinned", !message.pinned))}
                >
                  {message.pinned ? m.unpin : m.pin}
                </Button>
              )}
              <Button type="button" variant="secondary" onClick={() => { setError(null); setMode("edit"); }}>
                {m.edit}
              </Button>
              <Button type="button" variant="ghost" onClick={() => setMode("confirmDelete")} className="text-danger">
                {m.delete}
              </Button>
            </div>
          )}
        </>
      )}
    </Card>
  );
}
