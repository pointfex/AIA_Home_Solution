import test from 'node:test';
import assert from 'node:assert/strict';
import { scanEnglishInventory } from './lib/english-inventory.mjs';

test('inventory fails closed before scanning when a table is inaccessible', async () => {
  const calls = [];
  const tx = {
    $executeRawUnsafe: async sql => calls.push(sql),
    $queryRaw: async () => [{ relname: 'restricted' }],
    $queryRawUnsafe: async () => { throw new Error('Unexpected scan'); },
  };
  await assert.rejects(scanEnglishInventory(tx), /unrestricted read access/);
  assert.deepEqual(calls, ['SET TRANSACTION READ ONLY']);
});

test('inventory reports separate candidate counts and quotes database identifiers', async () => {
  const calls = [];
  let metadataQuery = 0;
  const columns = [
    { table_schema: 'public', table_name: 'translation', column_name: 'locale', data_type: 'character varying' },
    { table_schema: 'public', table_name: 'quoted"table', column_name: 'draft', data_type: 'jsonb' },
  ];
  const tx = {
    $executeRawUnsafe: async sql => calls.push([sql]),
    $queryRaw: async () => ++metadataQuery === 1 ? [] : columns,
    $queryRawUnsafe: async (sql, parameter) => {
      calls.push([sql, parameter]);
      if (parameter === 'bn') return [{ count: 2n }];
      if (parameter === '$.**.bn') return [{ count: 3n }];
      return [{ count: sql.includes('draft') ? 1n : 0n }];
    },
  };
  assert.deepEqual(await scanEnglishInventory(tx), {
    columnsScanned: 2,
    matches: [{ table: 'quoted"table', column: 'draft', rows: '1' }],
    localeMatches: [{ table: 'translation', column: 'locale', rows: '2' }],
    jsonKeyMatches: [{ table: 'quoted"table', column: 'draft', rows: '3' }],
  });
  assert.equal(calls[0][0], 'SET TRANSACTION READ ONLY');
  assert.ok(calls.some(([sql, value]) => sql.includes('"quoted""table"') && value === '$.**.bn'));
});
