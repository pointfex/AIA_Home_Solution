import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile, readdir} from 'node:fs/promises';

test('English baseline proposal preserves the ordered migration SQL and protections', async () => {
  const root = new URL('../prisma/migrations/', import.meta.url);
  const entries = (await readdir(root, {withFileTypes:true})).filter(entry => entry.isDirectory()).map(entry => entry.name).sort();
  assert.equal(entries.length, 14, 'Review the proposal when the active migration chain changes.');
  const parts = ['-- PROPOSAL ONLY: not an active Prisma migration. Do not execute without approval.\n-- Generated from the existing migration chain in order, with English-only credit notes.\n-- Transaction boundaries are intentionally preserved pending isolated verification.\n'];
  for (const name of entries) {
    const sql = await readFile(new URL(`${name}/migration.sql`, root), 'utf8');
    parts.push(`\n-- Source: ${name}\n${sql.trimEnd()}\n`);
  }
  const old = `ALTER TABLE "CreditNote" ADD CONSTRAINT credit_note_locale CHECK (locale IN ('en','bn'));`;
  const replacement = `ALTER TABLE "CreditNote" ADD CONSTRAINT credit_note_locale CHECK (locale = 'en');`;
  const combined = parts.join('');
  assert.equal(combined.split(old).length, 2, 'Expected one credit-note locale constraint.');
  const proposal = await readFile(new URL('../prisma/proposals/english-only-baseline.sql', import.meta.url), 'utf8');
  assert.equal(proposal, combined.replace(old, replacement));
});
