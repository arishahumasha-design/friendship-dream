"use client";

import { unstable_rethrow, useRouter } from "next/navigation";
import { useState, useTransition, type FormEvent } from "react";
import { saveInvestmentCosts, type CostSaveResult } from "@/app/actions/investmentCosts";
import { cleanAmount, L, takaBn, type CostLine } from "@/lib/investmentDetail";
import { fromCents, sumCents, toCents } from "@/lib/money";
import { useToast } from "./Toast";
import { Alert, Button, Card, cn, Field } from "./ui";

type Props = { investmentId: string; total: number; lines: CostLine[]; version: string | null };
type Result = CostSaveResult | null;

/** Admin only: edits the whole list at once. The database repeats every check. */
export function CostEditor(props: Props) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [result, setResult] = useState<Result>(null);

  return (
    <Card className="space-y-4">
      <Button
        type="button"
        variant="secondary"
        aria-expanded={open}
        onClick={() => {
          setOpen((v) => !v);
          setResult(null);
        }}
        className="h-auto min-h-11 w-full whitespace-normal py-2"
      >
        <span lang="bn">{open ? L.close.bn : L.edit.bn}</span>
        <span lang="en" className="text-xs font-normal text-muted">
          {open ? L.close.en : L.edit.en}
        </span>
      </Button>

      {result && !result.ok && (
        <div className="space-y-2">
          <Alert>{L[result.error].bn}</Alert>
          {result.error === "errStale" && (
            <Button
              type="button"
              variant="secondary"
              onClick={() => {
                setResult(null);
                router.refresh();
              }}
            >
              {L.reload.bn}
            </Button>
          )}
        </div>
      )}

      {/* a new database version rebuilds the form from the saved lines */}
      {open && <EditorForm key={props.version ?? "new"} {...props} onResult={setResult} />}
    </Card>
  );
}

type Draft = { key: number; id: string; labelBn: string; labelEn: string; amount: string; note: string };
const blank = (key: number): Draft => ({ key, id: "", labelBn: "", labelEn: "", amount: "", note: "" });

function EditorForm({ investmentId, total, lines, version, onResult }: Props & { onResult: (r: Result) => void }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const toast = useToast();
  const [rows, setRows] = useState<Draft[]>(() =>
    lines.length
      ? lines.map((l, key) => ({ key, id: l.id, labelBn: l.labelBn, labelEn: l.labelEn ?? "", amount: String(l.amount), note: l.note ?? "" }))
      : [blank(0)],
  );
  const [nextKey, setNextKey] = useState(() => Math.max(lines.length, 1));

  const set = (key: number, field: keyof Draft, value: string) => {
    onResult(null);
    setRows((all) => all.map((r) => (r.key === key ? { ...r, [field]: value } : r)));
  };

  const sum = sumCents(rows.map((r) => cleanAmount(r.amount)));
  const difference = toCents(total) - sum;
  const complete = rows.length > 0 && rows.every((r) => r.labelBn.trim() && cleanAmount(r.amount));
  const canSave = complete && difference === 0 && !pending;

  function save(e: FormEvent) {
    e.preventDefault();
    if (!canSave) return;
    start(async () => {
      try {
        const r = await saveInvestmentCosts({
          investmentId,
          version,
          lines: rows.map(({ id, labelBn, labelEn, amount, note }) => ({ id, labelBn, labelEn, amount, note })),
        });
        onResult(r);
        if (!r.ok) return;
        toast.success(L.saved.bn);
        router.refresh();
      } catch (error) {
        unstable_rethrow(error);
        onResult({ ok: false, error: "errGeneric" });
      }
    });
  }

  return (
    <form onSubmit={save} className="fd-fade-in space-y-4">
      <ul className="space-y-3">
        {rows.map((r, n) => (
          <li key={r.key} className="space-y-3 rounded-2xl border border-border p-4">
            <div className="flex items-center justify-between gap-3">
              <p className="text-sm font-bold text-muted">
                {L.line.bn} {new Intl.NumberFormat("bn-BD").format(n + 1)}
              </p>
              <Button
                type="button"
                variant="ghost"
                className="h-9 px-3 text-danger"
                disabled={rows.length === 1 || pending}
                onClick={() => {
                  onResult(null);
                  setRows((all) => all.filter((x) => x.key !== r.key));
                }}
              >
                {L.remove.bn}
              </Button>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field id={`bn-${r.key}`} label={L.nameBn.bn} maxLength={120} value={r.labelBn} onChange={(e) => set(r.key, "labelBn", e.target.value)} />
              <Field id={`amount-${r.key}`} label={L.amount.bn} inputMode="decimal" maxLength={20} value={r.amount} onChange={(e) => set(r.key, "amount", e.target.value)} />
              <Field id={`en-${r.key}`} label={L.nameEn.bn} maxLength={120} value={r.labelEn} onChange={(e) => set(r.key, "labelEn", e.target.value)} />
              <Field id={`note-${r.key}`} label={L.note.bn} maxLength={300} value={r.note} onChange={(e) => set(r.key, "note", e.target.value)} />
            </div>
          </li>
        ))}
      </ul>

      <Button
        type="button"
        variant="secondary"
        disabled={rows.length >= 50 || pending}
        onClick={() => {
          onResult(null);
          setRows((all) => [...all, blank(nextKey)]);
          setNextKey((k) => k + 1);
        }}
      >
        {L.add.bn}
      </Button>

      <div role="status" className={cn("rounded-2xl border px-4 py-3 text-sm", difference === 0 ? "border-border bg-accent-soft" : "border-gold/60 bg-gold/10")}>
        <p>
          {L.listSum.bn}: <span className="font-bold tabular-nums">{takaBn(fromCents(sum))}</span> / {L.invTotal.bn}:{" "}
          <span className="font-bold tabular-nums">{takaBn(total)}</span>
        </p>
        <p className="mt-1 font-semibold">
          {difference === 0 ? L.matched.bn : `${L.mismatch.bn} · ${L.difference.bn}: ${takaBn(fromCents(Math.abs(difference)))}`}
        </p>
        {!complete && <p className="mt-1 text-muted">{L.incomplete.bn}</p>}
      </div>

      <Button type="submit" disabled={!canSave} className="w-full sm:w-auto">
        {pending ? L.saving.bn : L.save.bn}
      </Button>
    </form>
  );
}
