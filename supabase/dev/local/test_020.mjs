// DEV ONLY. Tests migration 020 (notifications) in a throw-away local Postgres (PGlite).
// Needs @electric-sql/pglite installed where you run it (see run.mjs); copy run.mjs and this file there.
// Fake members only. Usage: node test_020.mjs <project folder>
import { PGlite } from "@electric-sql/pglite";
import fs from "fs";
import path from "path";

const sb = path.join(process.argv[2], "supabase");
const read = (f) => fs.readFileSync(path.join(sb, f), "utf8");
const runner = fs.readFileSync(new URL("./run.mjs", import.meta.url), "utf8");
const part = (name) => { const a = runner.indexOf(`const ${name} = \``) + name.length + 10; return runner.slice(a, runner.indexOf("`;", a)); };

let pass = 0, fail = 0;
const ok = (name, cond, detail = "") => { cond ? pass++ : fail++; console.log(`${cond ? "PASS" : "FAIL"} ${name}${cond ? "" : "  -> " + detail}`); };

const warnings = [];
const db = new PGlite();
await db.exec(part("stubs"));
await db.exec(read("production_setup.sql"));          // includes 020 and its self-check
await db.exec(part("seed"));
ok("setup: production_setup.sql with 020 runs", true);
await db.exec(read("migrations/020_notifications.sql"));
ok("setup: 020 can run a second time", true);

const q = async (sql) => (await db.query(sql)).rows;
const before = (await q("select count(*)::int n from public.deposits"))[0].n;

// the rolled-back SQL tests
const res = await db.exec(read("dev/test_020_notifications.sql"), { onNotice: (n) => warnings.push(n.message) });
for (const r of res[res.length - 1].rows) ok(r.test, r.result === "PASS", r.detail);
ok("rollback: the SQL tests left no deposit, notice or notification behind",
  (await q("select count(*)::int n from public.deposits"))[0].n === before &&
  (await q("select (select count(*) from public.notices) + (select count(*) from public.notifications) as n"))[0].n == 0);
ok("broken trigger: it was logged as a warning", warnings.some((w) => /notify_deposit_submitted failed/.test(w)), warnings.join(" | "));

// real COMMITs (not just inside one test transaction) with a broken notifications table
const uid = async (email) => (await q(`select id from public.profiles where email = '${email}'`))[0].id;
const member = await uid("fd.test.member@example.com");
const admin = await uid("fd.test.admin@example.com");
const as = async (user, sql) => {
  await db.exec(`set request.jwt.claim.sub = '${user}'; set role authenticated;`);
  try { await db.exec(`begin; ${sql}; commit;`); } finally { await db.exec("reset role; reset request.jwt.claim.sub;"); }
};
await db.exec("alter table public.notifications rename to notifications_gone");
await as(member, `insert into public.deposits (member_id, period_month, kind, amount, method, status)
                  values ('${member}', date_trunc('month', current_date)::date, 'monthly', 555, 'cash', 'pending')`);
await as(admin, "update public.deposits set status = 'approved' where amount = 555");
ok("commit: without a notifications table a deposit and its approval still commit",
  (await q("select status from public.deposits where amount = 555"))[0]?.status === "approved");
await db.exec("alter table public.notifications_gone rename to notifications");

console.log(`\n${pass} PASS, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
