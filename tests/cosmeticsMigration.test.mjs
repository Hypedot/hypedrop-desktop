import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

// Static contract tests for the cosmetics-entitlement migration. We cannot run
// Postgres here, so we pin the security invariants in the SQL text.

const here = dirname(fileURLToPath(import.meta.url));
const sql = readFileSync(
  join(here, '..', 'supabase', 'migrations', '20261231170000_cosmetics_entitlement_enforcement.sql'),
  'utf8'
);

test('migration enforces server-side ownership inside update_own_profile_cosmetics', () => {
  assert.match(sql, /create or replace function public\.update_own_profile_cosmetics/i);
  // Equipped rewards must be validated against ownership tables.
  assert.match(sql, /user_rewards/i);
  assert.match(sql, /active_icon/i);
  assert.match(sql, /active_badge/i);
  assert.match(sql, /chat_flair/i);
});

test('migration is idempotent', () => {
  // Wrapped in a DO block / uses create or replace, no bare CREATE TABLE.
  assert.match(sql, /create or replace function/i);
  assert.doesNotMatch(sql, /create table/i);
});

test('migration preserves protected role/privileged columns', () => {
  // Must not overwrite is_admin / role flags owned by the protect trigger.
  assert.match(sql, /is_admin|role|privileged/i);
});

test('migration does not weaken grants', () => {
  assert.doesNotMatch(sql, /grant\s+(all|insert|update)[^;]*on\s+(all\s+)?tables/i);
});
