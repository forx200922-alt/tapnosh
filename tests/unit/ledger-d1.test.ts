import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { afterEach, describe, expect, it } from "vitest";
import { accountLedgerRecompute } from "../../src/server/admin/accounts/ledger-sql";

function createD1Harness() {
  const sql = new DatabaseSync(":memory:");
  const migrations = [
    "0001-better-auth.sql", "0002-phase1-foundation.sql", "0003-payment-audit-fields.sql",
    "0004-complimentary-payments.sql", "0005-payment-ledger.sql", "0006-phase2-public.sql", "0007-cover-position.sql", "0022-pack-selection.sql",
  ];
  for (const migration of migrations) {
    const contents = readFileSync(resolve(process.cwd(), "migrations", migration), "utf8");
    for (const statement of contents.split("--> statement-breakpoint")) {
      const trimmed = statement.trim();
      if (trimmed) sql.exec(trimmed);
    }
  }
  const database = {
    prepare(statement: string) {
      let values: unknown[] = [];
      return {
        bind(...parameters: unknown[]) { values = parameters; return this; },
        run() { return sql.prepare(statement).run(...values as (null | number | string | Uint8Array)[]); },
      };
    },
    batch(statements: Array<{ run(): unknown }>) {
      sql.exec("BEGIN");
      try {
        const result = statements.map((statement) => statement.run());
        sql.exec("COMMIT");
        return result;
      } catch (error) {
        sql.exec("ROLLBACK");
        throw error;
      }
    },
  } as unknown as D1Database;
  return { sql, database };
}

describe("D1 payment ledger SQL", () => {
  let sql: DatabaseSync;
  afterEach(() => { sql?.close(); });

  it("reflows later periods and account flags/status inside ledger updates", () => {
    const harness = createD1Harness();
    sql = harness.sql;
    sql.prepare(`INSERT INTO accounts (id, business_name, owner_name, owner_phone, plan, status, trial_ends_at, started_at, paid_until, grace_days, created_at)
      VALUES ('account-1', 'Cafe Noor', 'Amina', '+923001234567', 'monthly', 'trial', '2026-01-08', 1, NULL, 7, 1)`).run();
    const addPayment = sql.prepare(`INSERT INTO payments (id, account_id, kind, pack_key, plan_at_payment, amount_rs, paid_on, covers_from, covers_to, created_at, updated_at)
      VALUES (?, 'account-1', ?, NULL, 'monthly', 600, ?, NULL, NULL, ?, ?)`);
    addPayment.run("payment-1", "first", "2026-01-01", 1, 1);
    addPayment.run("payment-2", "renewal", "2026-02-01", 2, 2);
    addPayment.run("payment-3", "renewal", "2026-03-01", 3, 3);

    harness.database.batch(accountLedgerRecompute(harness.database, "account-1", "2026-03-10"));
    expect(sql.prepare("SELECT covers_from, covers_to FROM payments WHERE id = 'payment-3'").get()).toEqual({ covers_from: "2026-03-03", covers_to: "2026-04-03" });
    expect(sql.prepare("SELECT paid_until, status FROM accounts WHERE id = 'account-1'").get()).toEqual({ paid_until: "2026-04-03", status: "active" });

    sql.prepare("UPDATE payments SET voided_at = 4, void_reason = 'duplicate' WHERE id = 'payment-2'").run();
    sql.prepare(`INSERT INTO payments (id, account_id, kind, pack_key, plan_at_payment, amount_rs, paid_on, note, created_at, updated_at)
      VALUES ('pack-1', 'account-1', 'pack', 'basic', 'monthly', 0, '2026-03-05', 'pilot grant', 5, 5)`).run();
    harness.database.batch(accountLedgerRecompute(harness.database, "account-1", "2026-03-10"));
    expect(sql.prepare("SELECT covers_from, covers_to FROM payments WHERE id = 'payment-3'").get()).toEqual({ covers_from: "2026-03-01", covers_to: "2026-04-01" });
    expect(sql.prepare("SELECT paid_until, status, pack_basic FROM accounts WHERE id = 'account-1'").get()).toEqual({ paid_until: "2026-04-01", status: "active", pack_basic: 1 });

    sql.prepare("UPDATE payments SET voided_at = 6, void_reason = 'revoke' WHERE id = 'pack-1'").run();
    harness.database.batch(accountLedgerRecompute(harness.database, "account-1", "2026-03-10"));
    expect(sql.prepare("SELECT pack_basic FROM accounts WHERE id = 'account-1'").get()).toEqual({ pack_basic: 0 });
  });

  it("sets expired complimentary coverage to unpaid and a voided one-time plan back to trial", () => {
    const harness = createD1Harness();
    sql = harness.sql;
    sql.prepare(`INSERT INTO accounts (id, business_name, owner_name, owner_phone, plan, status, trial_ends_at, started_at, paid_until, grace_days, created_at)
      VALUES ('account-2', 'Pilot', 'Owner', '03001234567', 'monthly', 'trial', '2026-01-08', 1, NULL, 7, 1)`).run();
    sql.prepare(`INSERT INTO payments (id, account_id, kind, pack_key, plan_at_payment, amount_rs, paid_on, covers_from, covers_to, note, created_at, updated_at)
      VALUES ('comp-1', 'account-2', 'complimentary', NULL, 'monthly', 0, '2026-01-01', NULL, '2026-01-20', 'Free pilot', 2, 2)`).run();
    harness.database.batch(accountLedgerRecompute(harness.database, "account-2", "2026-01-21"));
    expect(sql.prepare("SELECT paid_until, status FROM accounts WHERE id = 'account-2'").get()).toEqual({ paid_until: "2026-01-20", status: "unpaid" });

    sql.prepare("UPDATE accounts SET plan = 'onetime' WHERE id = 'account-2'").run();
    sql.prepare(`INSERT INTO payments (id, account_id, kind, pack_key, plan_at_payment, amount_rs, paid_on, created_at, updated_at)
      VALUES ('one-1', 'account-2', 'onetime', NULL, 'onetime', 6000, '2026-01-21', 3, 3)`).run();
    harness.database.batch(accountLedgerRecompute(harness.database, "account-2", "2026-01-21"));
    expect(sql.prepare("SELECT plan, status FROM accounts WHERE id = 'account-2'").get()).toEqual({ plan: "onetime", status: "active" });
    sql.prepare("UPDATE payments SET voided_at = 4, void_reason = 'reversed' WHERE id = 'one-1'").run();
    harness.database.batch(accountLedgerRecompute(harness.database, "account-2", "2026-01-21"));
    expect(sql.prepare("SELECT plan, status FROM accounts WHERE id = 'account-2'").get()).toEqual({ plan: "onetime", status: "paused" });
  });

  it("marks a subscription active when paid, then due after that payment is voided", () => {
    const harness = createD1Harness();
    sql = harness.sql;
    sql.prepare(`INSERT INTO accounts (id, business_name, owner_name, owner_phone, plan, status, trial_ends_at, started_at, paid_until, grace_days, created_at)
      VALUES ('account-3', 'Pilot', 'Owner', '03001234567', 'monthly', 'paused', '2026-01-01', 1, NULL, 7, 1)`).run();
    sql.prepare(`INSERT INTO payments (id, account_id, kind, pack_key, plan_at_payment, amount_rs, paid_on, covers_from, covers_to, created_at, updated_at)
      VALUES ('first-3', 'account-3', 'first', NULL, 'monthly', 600, '2026-01-01', NULL, NULL, 1, 1)`).run();
    harness.database.batch(accountLedgerRecompute(harness.database, "account-3", "2026-01-31"));
    expect(sql.prepare("SELECT paid_until, status FROM accounts WHERE id = 'account-3'").get()).toEqual({ paid_until: "2026-02-01", status: "active" });

    sql.prepare(`INSERT INTO payments (id, account_id, kind, pack_key, plan_at_payment, amount_rs, paid_on, covers_from, covers_to, created_at, updated_at)
      VALUES ('renewal-3', 'account-3', 'renewal', NULL, 'monthly', 600, '2026-02-02', NULL, NULL, 2, 2)`).run();
    harness.database.batch(accountLedgerRecompute(harness.database, "account-3", "2026-02-02"));
    expect(sql.prepare("SELECT paid_until, status FROM accounts WHERE id = 'account-3'").get()).toEqual({ paid_until: "2026-03-02", status: "active" });

    sql.prepare("UPDATE payments SET voided_at = 3, void_reason = 'duplicate' WHERE id = 'renewal-3'").run();
    harness.database.batch(accountLedgerRecompute(harness.database, "account-3", "2026-02-05"));
    expect(sql.prepare("SELECT paid_until, status FROM accounts WHERE id = 'account-3'").get()).toEqual({ paid_until: "2026-02-01", status: "unpaid" });

    harness.database.batch(accountLedgerRecompute(harness.database, "account-3", "2026-02-09"));
    expect(sql.prepare("SELECT paid_until, status FROM accounts WHERE id = 'account-3'").get()).toEqual({ paid_until: "2026-02-01", status: "paused" });
  });
});
