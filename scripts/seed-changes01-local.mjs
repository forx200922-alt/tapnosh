// Synthetic fixtures only. Writes SQL for the local Wrangler database, never a remote database.
import { mkdirSync, writeFileSync } from 'node:fs';
import { hashPassword } from 'better-auth/crypto';

const password = await hashPassword('Changes01-local-test-only');
const ownerPassword = await hashPassword('Changes01-owner-local-test-only');
mkdirSync('.wrangler', { recursive: true });
writeFileSync('.wrangler/changes01-seed.sql', `
INSERT OR IGNORE INTO user (id, name, email, emailVerified, createdAt, updatedAt, username, role, mustChangePassword)
VALUES ('changes01-admin', 'Test Admin', 'changes01@example.invalid', 1, 1, 1, 'changes01', 'admin', 0);
INSERT OR REPLACE INTO account (id, accountId, providerId, userId, password, createdAt, updatedAt)
VALUES ('changes01-auth', 'changes01-admin', 'credential', 'changes01-admin', '${password}', 1, 1);
INSERT OR REPLACE INTO user (id, name, email, emailVerified, createdAt, updatedAt, username, role, accountId, mustChangePassword)
VALUES ('changes01-owner', 'Test Owner', 'changes01-owner@example.invalid', 1, 1, 1, 'changes01owner', 'owner', '01J00000000000000000000001', 0);
INSERT OR REPLACE INTO account (id, accountId, providerId, userId, password, createdAt, updatedAt)
VALUES ('changes01-owner-auth', 'changes01-owner', 'credential', 'changes01-owner', '${ownerPassword}', 1, 1);
INSERT OR IGNORE INTO accounts (id, business_name, owner_name, owner_phone, plan, status, trial_ends_at, started_at, grace_days, pack_basic, pack_premium, pack_advanced, created_at)
VALUES ('01J00000000000000000000001', 'Changes01 Cafe', 'Test Owner', '+923000000000', 'monthly', 'trial', '2099-01-01', 1, 7, 1, 1, 1, 1);
UPDATE accounts SET all_features = 1 WHERE id = '01J00000000000000000000001';
INSERT OR IGNORE INTO restaurants (id, account_id, name, slug, created_at)
VALUES ('01J00000000000000000000002', '01J00000000000000000000001', 'Changes01 Cafe', 'changes01-cafe', 1);
`);
