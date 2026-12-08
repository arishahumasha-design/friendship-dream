import type { Metadata } from "next";
import Link from "next/link";
import { CountUp } from "@/components/CountUp";
import { Avatar } from "@/components/MemberBits";
import { Alert, ButtonLink, Card, cn } from "@/components/ui";
import { fromCents, sumCents } from "@/lib/money";
import { loadCategories } from "@/lib/moneyData";
import { isAdminRole, requireActiveMember } from "@/lib/auth";
import { loadFundSummary, loadLedger, loadMemberTotals, signAvatars } from "@/lib/dashboard";
import { currentMonthDhaka, daysUntil, formatDay, formatMonth, formatTaka, monthDeadlineDhaka } from "@/lib/format";
import { getI18n } from "@/lib/i18n/server";
import { loadSettings } from "@/lib/settings";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Home" };

/** Member home: the fund numbers, this month's collection and a ring of member photos. */
export default async function HomePage() {
  const supabase = await createClient();
  const monthStart = currentMonthDhaka();

  // The page guard (active member) runs at the same time as the data queries instead of before them.
  // The queries use the member's own session, so RLS decides what comes back either way,
  // and nothing is shown unless the guard passes (it redirects otherwise).
  const [{ t, lang }, profile, [fund, totals, ledger, settings, categories, monthExpenses, investmentRows]] = await Promise.all([
    getI18n(),
    requireActiveMember(),
    Promise.all([
      loadFundSummary(supabase),
      loadMemberTotals(supabase),
      loadLedger(supabase),
      loadSettings(supabase),
      loadCategories(supabase),
      // this month's approved expenses (reversals are negative rows, so the sums are net)
      supabase.from("expenses").select("amount, category_id").eq("status", "approved").gte("spent_on", monthStart),
      supabase.from("investments").select("status"),
    ]),
  ]);
  const isAdmin = isAdminRole(profile.role);

  // Expenses by category: the stored amounts added up in whole cents (display only).
  const catName = new Map(categories.map((c) => [c.id, c.name]));
  const byCat = new Map<string, number[]>();
  for (const e of (monthExpenses.data ?? []) as { amount: number; category_id: number | null }[]) {
    const key = e.category_id === null ? "" : String(e.category_id);
    byCat.set(key, [...(byCat.get(key) ?? []), Number(e.amount)]);
  }
  const categoryRows = [...byCat]
    .map(([key, v]) => ({ name: key === "" ? t.money.uncategorized : (catName.get(Number(key)) ?? t.money.uncategorized), total: fromCents(sumCents(v)) }))
    .filter((r) => r.total !== 0)
    .sort((a, b) => b.total - a.total);
  const maxCategory = Math.max(1, ...categoryRows.map((r) => Math.abs(r.total)));
  const heldCount = ((investmentRows.data ?? []) as { status: string }[]).filter((i) => i.status === "held").length;
  const soldCount = ((investmentRows.data ?? []) as { status: string }[]).filter((i) => i.status === "sold").length;

  const active = (totals ?? []).filter((m) => m.status === "active");
  const avatars = await signAvatars(supabase, active);

  // If members may not see each other, a normal member only gets their own row from the RPCs,
  // so "how many paid" and "total collected" would be wrong: hide that card for them.
  const canSeeAll = isAdmin || settings.membersCanSeeOthers;
  const month = currentMonthDhaka();
  const paidCount = active.filter((m) => m.paidThisMonth).length;
  const collected = (ledger ?? [])
    .filter((r) => r.kind === "monthly" && r.periodMonth === month)
    .reduce((sum, r) => sum + r.amount, 0);
  const target = fund ? fund.monthlyAmount * fund.memberCount : 0;
  const percent = target > 0 ? Math.max(0, Math.min(100, Math.round((collected / target) * 100))) : 0;
  const deadline = monthDeadlineDhaka();
  const left = daysUntil(deadline);
  const leftText = left <= 0 ? t.home.lastDay : left === 1 ? t.home.oneDayLeft : `${left} ${t.home.daysLeft}`;

  // Display-only figures taken straight from the RPC rows (no new money calculation).
  const me = (totals ?? []).find((m) => m.id === profile.id);
  const monthExpenseTotal = fromCents(sumCents(((monthExpenses.data ?? []) as { amount: number }[]).map((e) => Number(e.amount))));
  const unpaidCount = Math.max(0, active.length - paidCount);
  const myName = profile.fullName || profile.email || "";

  return (
    <div className="fd-stagger fd-stagger-home mx-auto w-full max-w-6xl space-y-5 px-4 py-6 sm:py-10">
      {/* 1) Greeting */}
      <div className="flex items-center gap-3">
        <Avatar url={avatars.get(profile.id)} name={myName} size={48} />
        <div className="min-w-0">
          <p className="text-sm text-muted">{t.home.greeting}</p>
          <h1 className="truncate text-2xl font-bold tracking-tight">{myName}</h1>
        </div>
      </div>

      {/* 2) Total fund hero: navy in light mode, bordered card in dark mode */}
      <section className="rounded-3xl border border-hero-border bg-hero p-5 text-hero-fg shadow-card sm:p-7">
        {fund ? (
          <>
            <p className="text-sm font-medium text-hero-muted">{t.home.totalFund}</p>
            <p className="mt-1 truncate text-4xl font-bold tracking-tight sm:text-5xl">{formatTaka(fund.totalFund)}</p>
            <div className="mt-5 grid grid-cols-2 gap-3">
              <div className="min-w-0 rounded-2xl bg-hero-tile p-3.5">
                <p className="text-xs font-medium text-hero-muted">{t.home.invested}</p>
                <p className="mt-0.5 truncate text-lg font-bold sm:text-xl">{formatTaka(fund.invested)}</p>
                <p className="mt-0.5 text-[11px] leading-tight text-hero-muted">{t.home.investedHint}</p>
              </div>
              <div className="min-w-0 rounded-2xl bg-hero-tile p-3.5">
                <p className="text-xs font-medium text-hero-muted">{t.home.cashAvailable}</p>
                <p className="mt-0.5 truncate text-lg font-bold text-gold sm:text-xl">{formatTaka(fund.cashAvailable)}</p>
                <p className="mt-0.5 text-[11px] leading-tight text-hero-muted">{t.home.cashHint}</p>
              </div>
            </div>

            {/* Breakdown exactly as fund_summary() returns it; the reserve is already inside the total */}
            <details className="mt-4 text-sm">
              <summary className="cursor-pointer font-semibold text-hero-muted hover:text-hero-fg">{t.money.fundBreakdown}</summary>
              <dl className="mt-3 grid gap-x-8 gap-y-1.5 sm:grid-cols-2">
                {[
                  [t.money.capitalLabel, fund.capital],
                  [t.money.lateFeesLabel, fund.lateFees],
                  [t.money.incomeLabel, fund.investmentIncome],
                  [t.money.profitLabel, fund.realizedProfit],
                  [t.money.expensesLabel, -fund.expenses],
                ].map(([label, value]) => (
                  <div key={String(label)} className="flex justify-between gap-3">
                    <dt className="text-hero-muted">{label}</dt>
                    <dd className="font-medium">{formatTaka(Number(value))}</dd>
                  </div>
                ))}
              </dl>
              <div className="mt-4 rounded-2xl bg-hero-tile px-4 py-3">
                <p className="font-semibold">{t.money.reserveTitle}: {formatTaka(fund.reserve)}</p>
                <p className="mt-0.5 text-xs text-hero-muted">{t.money.reserveNote}</p>
                <dl className="mt-2 grid gap-y-1 text-xs sm:grid-cols-3">
                  <div><dt className="text-hero-muted">{t.money.reserveLate}</dt><dd className="font-medium">{formatTaka(fund.reserveLateFees)}</dd></div>
                  <div><dt className="text-hero-muted">{t.money.reserveRounding}</dt><dd className="font-medium">{formatTaka(fund.reserveRounding)}</dd></div>
                  <div><dt className="text-hero-muted">{t.money.reserveOther}</dt><dd className="font-medium">{formatTaka(fund.reserveOther)}</dd></div>
                </dl>
              </div>
              <div className="mt-3 space-y-1 text-xs text-hero-muted">
                <p>{t.home.formulaFund}</p>
                <p>{t.home.formulaCash}</p>
              </div>
            </details>
          </>
        ) : (
          <p className="rounded-2xl bg-hero-tile px-4 py-3 text-sm">{t.home.loadError}</p>
        )}
      </section>

      <div className="grid gap-5 lg:grid-cols-2">
        {/* 3) This month's collection */}
        <Card className="space-y-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-lg font-bold">{t.home.collectionTitle}</h2>
            <p className="text-sm font-medium text-muted">{formatMonth(month, lang)}</p>
          </div>
          {canSeeAll && fund && totals && ledger ? (
            <>
              <div className="flex items-center gap-4">
                <ProgressRing percent={percent} label={t.home.collectionTitle} />
                <div className="min-w-0 flex-1 space-y-1">
                  <p className="truncate text-2xl font-bold">{formatTaka(collected)}</p>
                  <p className="text-xs text-muted">
                    {t.home.targetLabel} {formatTaka(target)}
                  </p>
                  <p className="text-sm">
                    <span className="font-semibold"><CountUp value={paidCount} /> {t.home.paidWord}</span>
                    <span className="text-muted"> · {unpaidCount} {t.home.leftWord}</span>
                  </p>
                </div>
              </div>
              <div
                role="progressbar"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={percent}
                aria-label={t.home.collectionTitle}
                className="h-2.5 overflow-hidden rounded-full bg-inactive"
              >
                <div className="fd-grow-x h-full rounded-full bg-gold" style={{ width: `${percent}%` }} />
              </div>
              <p className="flex flex-wrap items-center justify-between gap-2 text-sm">
                <span>
                  <span className="text-muted">{t.home.deadlineLabel}:</span> {formatDay(deadline, lang)}
                </span>
                <span className="rounded-full bg-accent-soft px-2.5 py-0.5 text-xs font-semibold text-paid-fg">{leftText}</span>
              </p>
            </>
          ) : (
            <p className="rounded-2xl bg-inactive px-4 py-3 text-sm text-muted">{t.home.collectionHidden}</p>
          )}
          <ButtonLink href="/deposits" className="w-full bg-accent">
            {t.home.depositButton}
          </ButtonLink>
        </Card>

        {/* 4) Members: paid ones highlighted */}
        <Card className="space-y-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-lg font-bold">{t.home.ringTitle}</h2>
            <p className="text-sm text-muted">
              <CountUp value={fund?.memberCount ?? active.length} /> {t.home.ringMembers}
            </p>
          </div>
          {totals ? (
            <ul className="grid grid-cols-5 justify-items-center gap-3 sm:grid-cols-6">
              {active.map((m) => {
                const url = avatars.get(m.id);
                return (
                  <li key={m.id}>
                    <Link
                      href={`/members/${m.id}`}
                      title={m.name || "—"}
                      aria-label={`${m.name || "—"}: ${m.paidThisMonth ? t.home.legendPaid : t.home.legendUnpaid}`}
                      className={cn(
                        "fd-press fd-pop grid size-12 place-items-center overflow-hidden rounded-full text-sm font-bold outline-offset-2 focus-visible:outline-2 focus-visible:outline-accent",
                        m.paidThisMonth ? "bg-paid text-paid-fg ring-2 ring-paid-fg/40" : "bg-inactive text-muted",
                      )}
                    >
                      {url ? (
                        // eslint-disable-next-line @next/next/no-img-element -- private signed URL
                        <img
                          src={url}
                          alt=""
                          width={48}
                          height={48}
                          loading="lazy"
                          decoding="async"
                          className={cn("size-full object-cover object-[center_30%]", !m.paidThisMonth && "opacity-60 grayscale")}
                        />
                      ) : (
                        m.memberNo
                      )}
                    </Link>
                  </li>
                );
              })}
            </ul>
          ) : (
            <Alert>{t.directory.loadError}</Alert>
          )}
          <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-muted">
            <span className="flex items-center gap-3">
              <span className="flex items-center gap-1.5"><span className="size-3 rounded-full bg-paid ring-2 ring-paid-fg/40" />{t.home.legendPaid}</span>
              <span className="flex items-center gap-1.5"><span className="size-3 rounded-full bg-inactive" />{t.home.legendUnpaid}</span>
            </span>
            <Link href="/members" className="font-semibold text-accent hover:underline">
              {t.home.seeAllMembers} →
            </Link>
          </div>
        </Card>
      </div>

      {/* 5) Two small stats */}
      <div className="grid grid-cols-2 gap-4">
        <Card className="p-4 sm:p-5">
          <p className="text-xs font-medium text-muted">{t.home.myTotalDeposit}</p>
          <p className="mt-1 truncate text-xl font-bold sm:text-2xl">{me ? formatTaka(me.capital) : "—"}</p>
        </Card>
        <Card className="p-4 sm:p-5">
          <p className="text-xs font-medium text-muted">{t.home.monthExpenses}</p>
          <p className="mt-1 truncate text-xl font-bold sm:text-2xl">{formatTaka(monthExpenseTotal)}</p>
        </Card>
      </div>

      {/* Expenses by category and investments */}
      <div className="grid gap-5 lg:grid-cols-2">
        <Card className="space-y-3">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-lg font-bold">{t.home.expensesTitle}</h2>
            <p className="text-sm font-medium text-muted">{formatMonth(monthStart, lang)}</p>
          </div>
          {categoryRows.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-border px-4 py-8 text-center text-sm text-muted">
              {t.money.noExpensesThisMonth}
            </p>
          ) : (
            <ul className="space-y-3">
              {categoryRows.map((r) => (
                <li key={r.name}>
                  <div className="flex items-baseline justify-between gap-3 text-sm">
                    <span className="truncate font-medium">{r.name}</span>
                    <span className="font-bold">{formatTaka(r.total)}</span>
                  </div>
                  <div className="mt-1 h-2 overflow-hidden rounded-full bg-inactive" aria-hidden>
                    <div className="fd-grow-x h-full rounded-full bg-accent" style={{ width: `${Math.max(3, Math.round((Math.abs(r.total) / maxCategory) * 100))}%` }} />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card className="space-y-3">
          <h2 className="text-lg font-bold">{t.home.investmentsTitle}</h2>
          {fund && heldCount + soldCount === 0 ? (
            <p className="rounded-2xl border border-dashed border-border px-4 py-8 text-center text-sm text-muted">
              {t.money.noInvestments}
            </p>
          ) : fund ? (
            <dl className="grid grid-cols-2 gap-3 text-sm">
              <div className="rounded-2xl bg-inactive p-3">
                <dt className="text-xs text-muted">{t.money.heldInvestments}</dt>
                <dd className="mt-0.5 text-lg font-bold"><CountUp value={heldCount} /></dd>
              </div>
              <div className="rounded-2xl bg-inactive p-3">
                <dt className="text-xs text-muted">{t.money.heldCost}</dt>
                <dd className="mt-0.5 truncate text-lg font-bold">{formatTaka(fund.invested)}</dd>
              </div>
              <div className="rounded-2xl bg-inactive p-3">
                <dt className="text-xs text-muted">{t.money.soldInvestments}</dt>
                <dd className="mt-0.5 text-lg font-bold"><CountUp value={soldCount} /></dd>
              </div>
              <div className="rounded-2xl bg-inactive p-3">
                <dt className="text-xs text-muted">{t.money.realizedProfit}</dt>
                <dd className={`mt-0.5 truncate text-lg font-bold ${fund.realizedProfit < 0 ? "text-danger" : ""}`}>{formatTaka(fund.realizedProfit)}</dd>
              </div>
            </dl>
          ) : (
            <Alert>{t.home.loadError}</Alert>
          )}
          <Link href="/investments" className="inline-block text-sm font-semibold text-accent hover:underline">
            {t.money.seeInvestments} →
          </Link>
        </Card>
      </div>

      {/* Admin shortcuts (admins only, as before) */}
      {isAdmin && (
        <div>
          <h2 className="mb-3 text-lg font-bold">{t.home.adminLinks}</h2>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {[
              { href: "/admin/members", title: t.admin.membersCardTitle, body: t.admin.membersCardBody },
              { href: "/admin/deposits", title: t.admin.depositsCardTitle, body: t.admin.depositsCardBody },
              { href: "/admin/expenses", title: t.admin.expensesCardTitle, body: t.admin.expensesCardBody },
              { href: "/admin/investments", title: t.admin.investmentsCardTitle, body: t.admin.investmentsCardBody },
            ].map((l) => (
              <Link key={l.href} href={l.href} className="fd-press group block">
                <Card className="h-full p-4 transition group-hover:border-gold sm:p-5">
                  <p className="font-bold">{l.title}</p>
                  <p className="mt-1 text-xs text-muted sm:text-sm">{l.body}</p>
                </Card>
              </Link>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

/** Gold ring that fills to the collection percentage once (CSS, see .fd-ring-progress). */
function ProgressRing({ percent, label }: { percent: number; label: string }) {
  const r = 30;
  const c = 2 * Math.PI * r;
  return (
    <div className="relative size-20 shrink-0" aria-hidden title={label}>
      <svg viewBox="0 0 72 72" className="size-full -rotate-90">
        <circle cx="36" cy="36" r={r} fill="none" strokeWidth="7" className="stroke-inactive" />
        <circle
          cx="36"
          cy="36"
          r={r}
          fill="none"
          strokeWidth="7"
          strokeLinecap="round"
          className="fd-ring-progress stroke-gold"
          style={{ ["--c" as string]: c, ["--to" as string]: c * (1 - percent / 100), strokeDasharray: c, strokeDashoffset: c * (1 - percent / 100) }}
        />
      </svg>
      <span className="absolute inset-0 grid place-items-center text-sm font-bold">{percent}%</span>
    </div>
  );
}
