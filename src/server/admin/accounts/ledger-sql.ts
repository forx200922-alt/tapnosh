export function paymentCoverageRecompute(database: D1Database, accountId: string): D1PreparedStatement {
  return database.prepare(`
    WITH RECURSIVE ordered AS (
      SELECT id, kind, plan_at_payment, paid_on, covers_to,
        ROW_NUMBER() OVER (ORDER BY paid_on, created_at, id) AS seq
      FROM payments
      WHERE account_id = ? AND voided_at IS NULL AND kind IN ('first', 'renewal', 'complimentary')
    ), ledger(seq, id, covers_from, covers_to) AS (
      SELECT seq, id, paid_on,
        CASE WHEN kind = 'complimentary' THEN covers_to
          ELSE date(paid_on, '+' || CASE plan_at_payment WHEN 'yearly' THEN 12 ELSE 1 END || ' months') END
      FROM ordered WHERE seq = 1
      UNION ALL
      SELECT p.seq, p.id,
        CASE WHEN l.covers_to IS NOT NULL AND date(l.covers_to, '+1 day') > p.paid_on THEN date(l.covers_to, '+1 day') ELSE p.paid_on END,
        CASE WHEN p.kind = 'complimentary' THEN p.covers_to
          ELSE date(CASE WHEN l.covers_to IS NOT NULL AND date(l.covers_to, '+1 day') > p.paid_on THEN date(l.covers_to, '+1 day') ELSE p.paid_on END,
            '+' || CASE p.plan_at_payment WHEN 'yearly' THEN 12 ELSE 1 END || ' months') END
      FROM ordered p JOIN ledger l ON p.seq = l.seq + 1
    )
    UPDATE payments SET
      covers_from = (SELECT covers_from FROM ledger WHERE ledger.id = payments.id),
      covers_to = (SELECT covers_to FROM ledger WHERE ledger.id = payments.id)
    WHERE account_id = ? AND voided_at IS NULL AND kind IN ('first', 'renewal', 'complimentary')
  `).bind(accountId, accountId);
}

export function accountStateRecompute(database: D1Database, accountId: string, todayKey: string): D1PreparedStatement {
  return database.prepare(`
    UPDATE accounts SET
      paid_until = (SELECT MAX(covers_to) FROM payments WHERE account_id = ? AND voided_at IS NULL AND kind IN ('first', 'renewal', 'complimentary')),
      pack_basic = EXISTS (SELECT 1 FROM payments WHERE account_id = ? AND voided_at IS NULL AND kind = 'pack' AND pack_key = 'basic')
        AND COALESCE((SELECT enabled FROM account_pack_selection WHERE account_id = accounts.id AND pack_key = 'basic'), 1),
      pack_premium = EXISTS (SELECT 1 FROM payments WHERE account_id = ? AND voided_at IS NULL AND kind = 'pack' AND pack_key = 'premium')
        AND COALESCE((SELECT enabled FROM account_pack_selection WHERE account_id = accounts.id AND pack_key = 'premium'), 1),
      pack_advanced = EXISTS (SELECT 1 FROM payments WHERE account_id = ? AND voided_at IS NULL AND kind = 'pack' AND pack_key = 'advanced')
        AND COALESCE((SELECT enabled FROM account_pack_selection WHERE account_id = accounts.id AND pack_key = 'advanced'), 1),
      status = CASE
        WHEN plan = 'onetime' THEN CASE
          WHEN EXISTS (SELECT 1 FROM payments WHERE account_id = ? AND voided_at IS NULL AND kind = 'onetime') THEN 'active'
          WHEN ? <= trial_ends_at THEN 'trial' ELSE 'paused' END
        WHEN status = 'cancelled' THEN 'cancelled'
        WHEN leave_reason IS NOT NULL AND (SELECT MAX(covers_to) FROM payments WHERE account_id = ? AND voided_at IS NULL AND kind IN ('first', 'renewal', 'complimentary')) IS NOT NULL THEN CASE WHEN ? <= (SELECT MAX(covers_to) FROM payments WHERE account_id = ? AND voided_at IS NULL AND kind IN ('first', 'renewal', 'complimentary')) THEN 'active' ELSE 'cancelled' END
        WHEN plan IN ('monthly', 'yearly') AND (SELECT MAX(covers_to) FROM payments WHERE account_id = ? AND voided_at IS NULL AND kind IN ('first', 'renewal', 'complimentary')) IS NOT NULL THEN CASE
          WHEN ? <= (SELECT MAX(covers_to) FROM payments WHERE account_id = ? AND voided_at IS NULL AND kind IN ('first', 'renewal', 'complimentary')) THEN 'active'
          WHEN ? <= date((SELECT MAX(covers_to) FROM payments WHERE account_id = ? AND voided_at IS NULL AND kind IN ('first', 'renewal', 'complimentary')), '+' || grace_days || ' days') THEN 'unpaid'
          ELSE 'paused' END
        WHEN ? <= trial_ends_at THEN 'trial'
        ELSE 'paused'
      END
    WHERE id = ?
  `).bind(
    accountId, accountId, accountId, accountId, accountId, todayKey,
    accountId, todayKey, accountId,
    accountId, todayKey, accountId, todayKey, accountId,
    todayKey, accountId,
  );
}

export function accountLedgerRecompute(database: D1Database, accountId: string, todayKey: string): D1PreparedStatement[] {
  return [paymentCoverageRecompute(database, accountId), accountStateRecompute(database, accountId, todayKey)];
}
