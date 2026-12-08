// DEV ONLY. Tests migration 019 (investment details + cost lines) in a throw-away local Postgres (PGlite).
// Needs @electric-sql/pglite installed where you run it (see run.mjs); copy run.mjs and this file there.
// Fake members only. Usage: node test_019.mjs <project folder>
import { PGlite } from "@electric-sql/pglite";
import fs from "fs";
import path from "path";

const sb = path.join(process.argv[2], "supabase");
const read = (f) => fs.readFileSync(path.join(sb, f), "utf8");
const runner = fs.readFileSync(new URL("./run.mjs", import.meta.url), "utf8");
const part = (name) => { const a = runner.indexOf(`const ${name} = \``) + name.length + 10; return runner.slice(a, runner.indexOf("`;", a)); };

let pass = 0, fail = 0;
const ok = (name, cond, detail = "") => { cond ? pass++ : fail++; console.log(`${cond ? "PASS" : "FAIL"} ${name}${cond ? "" : "  -> " + detail}`); };

const db = new PGlite();
await db.exec(part("stubs"));
await db.exec(read("production_setup.sql"));          // includes 019 and its self-check
await db.exec(part("seed"));
ok("setup: production_setup.sql with 019 runs", true);
await db.exec(read("migrations/019_investment_details.sql"));
ok("setup: 019 can run a second time", true);

const q = async (sql, params) => (await db.query(sql, params)).rows;
const uid = async (email) => (await q("select id from public.profiles where email = $1", [email]))[0].id;
const member = await uid("fd.test.member@example.com");
const admin = await uid("fd.test.admin@example.com");
const admin2 = await uid("fd.test.admin2@example.com");
const pending = await uid("fd.test.pending3@example.com");
const INV = "3cbe9877-e3f4-4078-ad7c-ae6b5c2938d9";

/** run as a database role, optionally signed in as a user */
async function as(role, user, fn) {
  await db.exec(`set request.jwt.claim.sub = '${user ?? ""}'; set role ${role};`);
  try { return await fn(); } finally { await db.exec("reset role; reset request.jwt.claim.sub;"); }
}
const error = async (fn) => { try { await fn(); return null; } catch (e) { return e.message; } };

// a held investment with the real id and amounts (fake money behind it)
await db.exec(`
  insert into public.deposits (member_id, period_month, kind, amount, method, status, note)
  values ('${member}', date '2025-11-01', 'monthly', 2000000, 'cash', 'approved', 'test money');
  begin;
  select set_config('fd.posting', 'on', true);
  insert into public.investments (id, title, kind, purchase_date, cost, capitalized_costs, status)
  values ('${INV}', 'First land (test)', 'land', date '2025-12-09', 1125000, 116000, 'held');
  insert into public.investment_participation (investment_id, member_id, contribution_delta, capital_at_purchase,
                                               shares_at_purchase, free_at_purchase, reason)
  values ('${INV}', '${member}', 1241000, 2021700, 404, 2021700, 'purchase');
  commit;`);
const investmentRow = async () => JSON.stringify(await q("select * from public.investments where id = $1", [INV]));
const before = await investmentRow();

// ---------------- the INSERT script ----------------
await db.exec(read("insert_land_costs_REVIEW_then_run.sql"));
const lines = () => q(`select id, label_bn, label_en, amount::text as amount, note, is_deleted, updated_at::text as updated_at
                         from public.investment_cost_items where investment_id = '${INV}' order by is_deleted, sort_order`);
ok("insert script: 4 lines adding up to 1241000.00",
  (await q("select count(*)::int n, sum(amount)::text s from public.investment_cost_items"))[0].s === "1241000.00" && (await lines()).length === 4);
ok("insert script: a second run is refused", /already has details/.test(await error(() => db.exec(read("insert_land_costs_REVIEW_then_run.sql")))));
await db.exec("rollback").catch(() => {});
ok("insert script: the investment row is untouched", before === (await investmentRow()));

// ---------------- who can read ----------------
const readAll = async () => ({
  d: (await q("select * from public.investment_details")).length,
  c: (await q("select * from public.investment_cost_items")).length,
  f: (await q("select * from public.investment_costs_last_change($1)", [INV])).length,
});
const m = await as("authenticated", member, readAll);
ok("read: an active member sees details, lines and the last change", m.d === 1 && m.c === 4 && m.f === 1, JSON.stringify(m));
const p = await as("authenticated", pending, readAll);
ok("read: a pending account sees nothing", p.d === 0 && p.c === 0 && p.f === 0, JSON.stringify(p));
for (const [what, sql] of [
  ["details", "select * from public.investment_details"],
  ["cost lines", "select * from public.investment_cost_items"],
  ["last change", `select * from public.investment_costs_last_change('${INV}')`],
  ["save", `select public.save_investment_costs('${INV}', '[]'::jsonb, null)`],
]) {
  const e = await as("anon", null, () => error(() => db.query(sql)));
  ok(`read: anon is refused (${what})`, /permission denied/.test(e ?? ""), e);
}

// ---------------- saving ----------------
/** the exact string PostgREST would put in JSON: microseconds and offset */
const stamp = async () => (await q(`select to_json(max(updated_at)) #>> '{}' as s from public.investment_cost_items where investment_id = '${INV}'`))[0].s;
const asInput = async () => (await lines()).filter((l) => !l.is_deleted)
  .map(({ id, label_bn, label_en, amount, note }) => ({ id, label_bn, label_en, amount, note }));
const save = (user, items, expected) => as("authenticated", user, () =>
  db.query("select public.save_investment_costs($1, $2::jsonb, $3::timestamptz)", [INV, JSON.stringify(items), expected]));
const snapshot = async () => JSON.stringify(await lines());

let items = await asInput();
let s = await snapshot();
let e = await error(async () => save(member, items, await stamp()));
ok("save: a member is refused", /Only an active admin/.test(e ?? ""), e);
e = await error(async () => save(pending, items, await stamp()));
ok("save: a pending account is refused", /Only an active admin/.test(e ?? ""), e);

const wrong = items.map((x, i) => (i === 1 ? { ...x, amount: "113501", label_bn: "changed" } : x));
e = await error(async () => save(admin, [...wrong, { label_bn: "extra", amount: "10" }], await stamp()));
ok("save: a mismatched list is rejected", /add up to 1241011\.00/.test(e ?? ""), e);
ok("save: ...and nothing at all was saved", s === (await snapshot()));
e = await error(async () => save(admin, items.map((x, i) => (i === 3 ? { ...x, amount: "500.001" } : x)), await stamp()));
ok("save: more than 2 decimals is rejected, not rounded", /at most 2 decimals/.test(e ?? ""), e);

// force a value with real microseconds, so the exact-string test means something
// (three separate calls: the deferred check must run before the table can be altered again)
await db.exec("alter table public.investment_cost_items disable trigger investment_cost_items_stamp");
await db.exec("update public.investment_cost_items set updated_at = '2026-01-02 03:04:05.123456+00'");
await db.exec("alter table public.investment_cost_items enable trigger investment_cost_items_stamp");
const raw = await stamp();
ok("stamp: the database string keeps microseconds", raw.includes(".123456"), raw);
items = await asInput();
const renamed = items.map((x, i) => (i === 3 ? { ...x, label_bn: "অন্যান্য খরচ" } : x));
e = await error(() => save(admin, renamed, new Date(raw).toISOString()));
ok("stamp: the same time passed through a JS Date is rejected", /changed by someone else/.test(e ?? ""), e);
e = await error(() => save(admin, renamed, raw));
ok("stamp: save with the raw string succeeds", e === null, e);
e = await error(async () => save(admin, await asInput(), raw));
ok("stamp: a stale value is rejected", /changed by someone else/.test(e ?? ""), e);
e = await error(async () => save(admin, await asInput(), null));
ok("stamp: null is rejected when lines exist", /changed by someone else/.test(e ?? ""), e);
const touched = await q("select count(*)::int n from public.investment_cost_items where updated_by = $1", [admin]);
ok("save: only the changed line gets a new editor", touched[0].n === 1, JSON.stringify(touched));
const audit = await q(`select old_data ->> 'label_bn' as o, new_data ->> 'label_bn' as n from public.audit_log
                        where table_name = 'investment_cost_items' and action = 'UPDATE' and actor_id = $1`, [admin]);
ok("audit: old and new value recorded with the editor", audit.length === 1 && audit[0].o === "অন্যান্য" && audit[0].n === "অন্যান্য খরচ", JSON.stringify(audit));

// remove one line, move its amount into another
items = await asInput();
const merged = [items[0], { ...items[1], amount: "115500" }, items[3]];
e = await error(async () => save(admin, merged, await stamp()));
ok("save: removing a line (sum still right) succeeds", e === null, e);
ok("soft delete: the row stays, marked deleted", (await lines()).filter((l) => l.is_deleted).length === 1);
ok("soft delete: a member sees only active lines", (await as("authenticated", member, readAll)).c === 3);
ok("soft delete: an admin also sees the removed one", (await as("authenticated", admin, readAll)).c === 4);

// ---------------- no hard delete, no direct writes ----------------
e = await error(() => db.query("delete from public.investment_cost_items"));
ok("delete: even the database owner cannot delete a line", /never deleted/.test(e ?? ""), e);
e = await error(() => db.query("truncate public.investment_cost_items"));
ok("delete: truncate is refused", /never deleted/.test(e ?? ""), e);
for (const [what, sql] of [
  ["delete", "delete from public.investment_cost_items"],
  ["update", "update public.investment_cost_items set amount = 1"],
  ["insert", `insert into public.investment_cost_items (investment_id, label_bn, amount) values ('${INV}', 'x', 1)`],
]) {
  e = await as("authenticated", admin, () => error(() => db.query(sql)));
  ok(`direct write: an admin cannot ${what} without the function`, /permission denied/.test(e ?? ""), e);
}
e = await error(() => db.query("update public.investment_cost_items set amount = amount + 1 where sort_order = 1"));
ok("commit check: even the owner cannot leave a mismatched list", /add up to/.test(e ?? ""), e);

// ---------------- a later cost, and a later change of capitalized_costs ----------------
const total = async () => (await q("select (cost + capitalized_costs)::text t from public.investments where id = $1", [INV]))[0].t;
const target = INV;
const req = (await as("authenticated", admin, () => q("select public.add_investment_cost($1, 1000, 'later cost', current_date) as id", [target])))[0].id;
e = await error(() => as("authenticated", admin2, () => db.query("select public.approve_investment_cost($1)", [req])));
ok("later cost: approval works with 019 in place", e === null, e);
ok("later cost: on a held investment it does not change the total", (await total()) === "1241000.00", await total());

// the app's own guard freezes capitalized_costs; switch it off HERE ONLY to simulate a future change
await db.exec("alter table public.investments disable trigger investments_guard_trg");
e = await error(() => db.query("update public.investments set capitalized_costs = capitalized_costs + 1000 where id = $1", [INV]));
ok("later total change: NOT blocked by 019", e === null && (await total()) === "1242000.00", e);
await db.exec("alter table public.investments enable trigger investments_guard_trg");
items = await asInput();
e = await error(async () => save(admin, items, await stamp()));
ok("later total change: the old list is then rejected", /investment total is 1242000\.00/.test(e ?? ""), e);
e = await error(async () => save(admin, [...items, { label_bn: "later", amount: "1000" }], await stamp()));
ok("later total change: the updated list can be saved", e === null, e);

console.log(`\n${pass} PASS, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
