import { PrismaClient } from "@prisma/client";

// Counts only: never print record values, identifiers, or database connection strings.
const prisma = new PrismaClient();
const identifier = (value) => `"${value.replaceAll('"', '""')}"`;
const pattern = `[${String.fromCodePoint(0x0980)}-${String.fromCodePoint(0x09ff)}]`;

try {
  const report = await prisma.$transaction(async (tx) => {
    await tx.$executeRawUnsafe("SET TRANSACTION READ ONLY");
    const inaccessible = await tx.$queryRaw`
      SELECT c.relname FROM pg_class c
      JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p')
        AND (NOT has_table_privilege(c.oid, 'SELECT') OR row_security_active(c.oid))`;
    if (inaccessible.length) throw new Error("Inventory requires unrestricted read access to all public tables.");
    const columns = await tx.$queryRaw`
      SELECT c.table_schema, c.table_name, c.column_name, c.data_type
      FROM information_schema.columns c
      JOIN information_schema.tables t
        ON t.table_schema = c.table_schema AND t.table_name = c.table_name
      WHERE c.table_schema = 'public' AND t.table_type = 'BASE TABLE'
        AND (c.data_type IN ('text', 'character varying', 'character', 'json', 'jsonb')
          OR c.udt_name IN ('_text', '_varchar', '_bpchar'))
      ORDER BY c.table_schema, c.table_name, c.ordinal_position`;
    const matches = [];
    const localeMatches = [];
    const jsonKeyMatches = [];
    for (const column of columns) {
      const table = `${identifier(column.table_schema)}.${identifier(column.table_name)}`;
      const field = identifier(column.column_name);
      const [row] = await tx.$queryRawUnsafe(
        `SELECT count(*) AS count FROM ${table} WHERE ${field}::text ~ $1`, pattern,
      );
      if (row.count > 0n) matches.push({
        table: column.table_name,
        column: column.column_name,
        rows: row.count.toString(),
      });
      if (column.column_name === 'locale') {
        const [localeRow] = await tx.$queryRawUnsafe(
          `SELECT count(*) AS count FROM ${table} WHERE ${field}::text = $1`, 'bn',
        );
        if (localeRow.count > 0n) localeMatches.push({
          table: column.table_name,
          column: column.column_name,
          rows: localeRow.count.toString(),
        });
      }
      if (column.data_type === 'json' || column.data_type === 'jsonb') {
        const [jsonRow] = await tx.$queryRawUnsafe(
          `SELECT count(*) AS count FROM ${table} WHERE jsonb_path_exists(${field}::jsonb, $1::jsonpath)`, '$.**.bn',
        );
        if (jsonRow.count > 0n) jsonKeyMatches.push({
          table: column.table_name,
          column: column.column_name,
          rows: jsonRow.count.toString(),
        });
      }
    }
    return { columnsScanned: columns.length, matches, localeMatches, jsonKeyMatches };
  }, { isolationLevel: "RepeatableRead", timeout: 120000 });
  console.log(JSON.stringify({
    ...report,
    limitations: "Counts can overlap across columns. Binary files, PDFs, object storage, backups, and databases outside the public schema are not scanned.",
  }, null, 2));
} catch {
  console.error("Inventory failed. Check database availability, read permissions, and query timeout; no records were changed.");
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
