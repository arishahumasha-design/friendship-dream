import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import { formatDateTime, formatDay } from "@/lib/format";
import { L, linesMatch, linesSum, numBn, percentBn, takaBn, type InvestmentDetail } from "@/lib/investmentDetail";
import { fromCents, toCents } from "@/lib/money";
import { CostEditor } from "./CostEditor";
import { TakaCountUp } from "./TakaCountUp";
import { Alert, Card, cn } from "./ui";

/** Shares are told apart by theme colours only (gold, text and muted tones work in both themes). */
const SHADES = [
  "var(--fg)",
  "var(--gold)",
  "var(--muted)",
  "color-mix(in srgb, var(--gold) 45%, var(--surface))",
  "color-mix(in srgb, var(--fg) 40%, var(--surface))",
];
const shade = (i: number) => SHADES[i % SHADES.length];

function Both({ label, className }: { label: { bn: string; en: string }; className?: string }) {
  return (
    <span className={cn("block", className)}>
      <span lang="bn" className="block">
        {label.bn}
      </span>
      <span lang="en" className="block text-xs font-normal opacity-70">
        {label.en}
      </span>
    </span>
  );
}

function HeroChip({ children }: { children: ReactNode }) {
  return <span className="rounded-full border border-hero-border bg-hero-tile px-3.5 py-1 text-sm font-medium">{children}</span>;
}

/** Everything shown here comes from the props; the page loads them with the viewer's own session. */
export function InvestmentDetailView({ d, isAdmin }: { d: InvestmentDetail; isAdmin: boolean }) {
  const hasLines = d.lines.length > 0;
  const matched = hasLines && linesMatch(d);
  const sum = linesSum(d.lines);
  const share = (amount: number) => (d.total > 0 ? amount / d.total : 0);
  // computed from the stored amounts, rounded only here for display
  const perUnit = (amount: number) => {
    const value = amount / (d.areaValue as number);
    const rounded = Math.round(value);
    return { text: takaBn(rounded), exact: rounded === value };
  };

  // donut: each slice starts where the ones before it end (circle length = 100)
  const slices = d.lines.map((l, i) => ({
    length: share(l.amount) * 100,
    start: d.lines.slice(0, i).reduce((s, x) => s + share(x.amount) * 100, 0),
  }));

  return (
    <div className="mx-auto w-full max-w-4xl space-y-5 px-4 py-6 sm:py-10">
      <Link href="/investments" className="inline-block text-sm font-semibold text-accent hover:underline">
        ← <span lang="bn">{L.back.bn}</span>
      </Link>

      <header className="fd-fade-in overflow-hidden rounded-3xl border border-hero-border bg-hero p-6 text-hero-fg shadow-card sm:p-9">
        <span aria-hidden className="fd-grow-x mb-5 block h-1 w-16 rounded-full bg-gold" />
        <h1 lang={d.titleBn ? "bn" : "en"} className="break-words text-3xl font-bold sm:text-4xl">
          {d.titleBn ?? d.title}
        </h1>
        {d.titleBn && (
          <p lang="en" className="mt-1 break-words text-sm text-hero-muted">
            {d.title}
          </p>
        )}
        <div lang="bn" className="mt-4 flex flex-wrap gap-2">
          <HeroChip>{formatDay(d.purchaseDate, "bn").replace(",", "")}</HeroChip>
          {d.areaValue !== null && (
            <HeroChip>
              {numBn(d.areaValue)} {d.areaUnit}
              {d.areaNote && ` (${d.areaNote})`}
            </HeroChip>
          )}
        </div>
        <div className="mt-7">
          <Both label={L.total} className="text-sm text-hero-muted" />
          <TakaCountUp value={d.total} className="mt-1 block text-4xl font-bold sm:text-6xl" />
        </div>
        {(d.location || d.sellerName) && (
          <dl className="mt-6 grid gap-3 border-t border-hero-border pt-4 text-sm sm:grid-cols-2">
            {(
              [
                [L.location, d.location],
                [L.seller, d.sellerName],
              ] as const
            ).map(
              ([label, value]) =>
                value && (
                  <div key={label.en}>
                    <dt className="text-hero-muted">
                      {label.bn} / {label.en}
                    </dt>
                    <dd className="break-words font-semibold">{value}</dd>
                  </div>
                ),
            )}
          </dl>
        )}
      </header>

      {d.areaValue !== null && d.areaValue > 0 && (
        <dl className="grid gap-3 sm:grid-cols-2">
          {[
            { label: L.landPrice, v: perUnit(d.cost) },
            { label: L.allIn, v: perUnit(d.total) },
          ].map(({ label, v }) => (
            <Card key={label.en} className="p-5 sm:p-5">
              <dt className="text-sm text-muted">
                <Both label={{ bn: label.bn.replace("{unit}", d.areaUnit), en: label.en }} />
              </dt>
              <dd lang="bn" className="mt-2 text-2xl font-bold">
                {!v.exact && <span className="me-1 text-base font-medium text-muted">{L.about.bn}</span>}
                {v.text}
              </dd>
            </Card>
          ))}
        </dl>
      )}

      <Card className="space-y-5">
        <h2 className="text-xl font-bold">
          <Both label={L.breakdown} />
        </h2>

        {d.linesFailed && <Alert>{L.failed.bn}</Alert>}
        {!d.linesFailed && !hasLines && <p className="text-sm text-muted">{L.noLines.bn}</p>}

        {hasLines && !matched && (
          <div role="status" className="rounded-2xl border border-gold/60 bg-gold/10 px-4 py-3">
            <p className="font-bold text-gold-text">
              {L.mismatch.bn} <span className="text-xs font-normal">{L.mismatch.en}</span>
            </p>
            <p className="mt-1 text-sm">{isAdmin ? L.mismatchAdmin.bn : L.mismatchMember.bn}</p>
            <p className="mt-1 text-sm text-muted">
              {L.listSum.bn}: {takaBn(sum)} · {L.invTotal.bn}: {takaBn(d.total)} · {L.difference.bn}:{" "}
              {takaBn(Math.abs(fromCents(toCents(d.total) - toCents(sum))))}
            </p>
          </div>
        )}

        {hasLines && (
          <>
            <ul className="space-y-3">
              {d.lines.map((l, i) => (
                <li key={l.id} className="rounded-2xl border border-border bg-surface-strong px-4 py-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p lang="bn" className="break-words font-semibold">
                        {l.labelBn}
                      </p>
                      {l.labelEn && (
                        <p lang="en" className="break-words text-xs text-muted">
                          {l.labelEn}
                        </p>
                      )}
                    </div>
                    <div lang="bn" className="text-right">
                      <p className="whitespace-nowrap font-bold tabular-nums">{takaBn(l.amount)}</p>
                      <p className="text-xs text-muted">{percentBn(share(l.amount))}</p>
                    </div>
                  </div>
                  <div aria-hidden className="mt-2 h-2 overflow-hidden rounded-full bg-inactive">
                    <div
                      className="fd-grow-x h-full rounded-full"
                      style={{
                        width: `max(0.5rem, ${Math.min(share(l.amount), 1) * 100}%)`,
                        background: shade(i),
                        animationDelay: `${i * 80}ms`,
                      }}
                    />
                  </div>
                  {l.note && <p className="mt-2 whitespace-pre-line break-words text-sm text-muted">{l.note}</p>}
                </li>
              ))}
            </ul>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t-2 border-gold/60 pt-4">
              <Both label={L.sum} className="text-lg font-bold" />
              <p lang="bn" className="text-2xl font-bold tabular-nums">
                {takaBn(sum)}
              </p>
              {matched && (
                <p className="flex w-full items-center gap-2 rounded-2xl bg-accent-soft px-4 py-2.5 text-sm font-semibold text-accent">
                  <svg viewBox="0 0 24 24" className="size-5 shrink-0" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                    <path d="M5 12.5l4.5 4.5L19 7.5" />
                  </svg>
                  <span lang="bn">{L.matched.bn}</span>
                </p>
              )}
            </div>
          </>
        )}

        {d.lastChange && (
          <p className="text-xs text-muted">
            {L.lastChange.bn}: <span lang="bn">{formatDateTime(d.lastChange.at, "bn")}</span>
            {d.lastChange.by && ` · ${d.lastChange.by}`} · {L.audited.bn}
          </p>
        )}
      </Card>

      {matched && (
        <Card className="space-y-4">
          <h2 className="text-xl font-bold">
            <Both label={L.shares} />
          </h2>
          <div className="flex flex-col items-center gap-6 sm:flex-row">
            <svg viewBox="0 0 42 42" className="fd-pop size-44 shrink-0 -rotate-90" aria-hidden>
              {slices.map((s, i) => (
                <circle
                  key={d.lines[i].id}
                  cx="21"
                  cy="21"
                  r="15.9155"
                  fill="none"
                  strokeWidth="6"
                  style={{ stroke: shade(i) } as CSSProperties}
                  strokeDasharray={`${s.length} ${100 - s.length}`}
                  strokeDashoffset={-s.start}
                />
              ))}
            </svg>
            <ul className="w-full space-y-2 text-sm">
              {d.lines.map((l, i) => (
                <li key={l.id} className="flex items-center gap-2.5">
                  <span aria-hidden className="size-3 shrink-0 rounded-full" style={{ background: shade(i) }} />
                  <span lang="bn" className="min-w-0 flex-1 break-words">
                    {l.labelBn}
                  </span>
                  <span lang="bn" className="font-semibold tabular-nums">
                    {percentBn(share(l.amount))}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </Card>
      )}

      {isAdmin && !d.linesFailed && <CostEditor investmentId={d.id} total={d.total} lines={d.lines} version={d.version} />}
    </div>
  );
}
