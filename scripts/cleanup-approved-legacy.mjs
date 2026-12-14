import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { loadEnvFile } from 'node:process';
import { PrismaClient } from '@prisma/client';
import { englishContent } from '../lib/business/english-content.ts';
import { hasLegacyTranslations } from '../lib/business/legacy-translations.ts';
import { companyInput, contentInput, servicePublicSchema } from '../lib/business/validation.ts';

const [mode, backupFile] = process.argv.slice(2);
if (!['--plan', '--apply', '--verify'].includes(mode) || !backupFile) throw new Error('Usage: node scripts/cleanup-approved-legacy.mjs --plan|--apply|--verify <verified-backup.json>');
const backup = JSON.parse(await readFile(backupFile, 'utf8'));
const hash = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
if (hash(backup.data) !== backup.sha256) throw new Error('Backup checksum mismatch');
if (backup.data.content.length !== 3 || backup.data.services.length !== 5 || !backup.data.company) throw new Error('Unexpected backup scope');
if (backup.data.content.map(row => row.slug).sort().join(',') !== 'about,home,our-team') throw new Error('Unexpected content slugs');
if (existsSync('.env')) loadEnvFile('.env');
const prisma = new PrismaClient();
const same = (a, b) => hash(a) === hash(b);
const servicePaths = ['name.bn', 'description.bn', 'image.alt.bn', 'scope.0.bn', 'scope.1.bn'];
const legacyPaths = (value, prefix = '') => {
  if (Array.isArray(value)) return value.flatMap((item, index) => legacyPaths(item, `${prefix}.${index}`));
  if (!value || typeof value !== 'object') return [];
  return Object.entries(value).flatMap(([key, entry]) => key === 'bn'
    ? [`${prefix}.bn`]
    : legacyPaths(entry, prefix ? `${prefix}.${key}` : key));
};
const clean = (value, expectedPaths) => {
  if (!same(legacyPaths(value).sort(), expectedPaths.slice().sort())) throw new Error('Legacy fields differ from approved scope');
  const result = englishContent(value);
  if (hasLegacyTranslations(result)) throw new Error('Legacy text remains outside bn fields');
  return result;
};

try {
  const result = await prisma.$transaction(async tx => {
    if (mode !== '--apply') await tx.$executeRaw`SET TRANSACTION READ ONLY`;
    if (mode === '--verify') {
      for (const saved of backup.data.content) {
        const current = await tx.contentEntry.findUnique({ where: { id: saved.id } });
        const revision = await tx.contentRevision.findUnique({ where: { entryId_revision: { entryId: saved.id, revision: saved.revision } } });
        if (!current || current.revision !== saved.revision + 1 || !same(current.draft, clean(saved.draft, ['seo.bn', 'body.bn', 'title.bn'])) || !revision || !same(revision.snapshot, saved.draft)) throw new Error(`Content verification failed: ${saved.slug}`);
      }
      const savedCompany = backup.data.company;
      const company = await tx.companySettings.findUnique({ where: { id: savedCompany.id } });
      if (!company || company.revision !== savedCompany.revision + 1 || !same(company.draft, clean(savedCompany.draft, ['address.bn'])) || !same(company.contact, clean(savedCompany.contact, ['address.bn']))) throw new Error('Company verification failed');
      for (const saved of backup.data.services) {
        const current = await tx.service.findUnique({ where: { id: saved.id } });
        if (!current || current.revision !== saved.revision + 1 || !same(current.draft, clean(saved.draft, servicePaths)) || !same(current.publicData, clean(saved.publicData, servicePaths))) throw new Error(`Service verification failed: ${saved.slug}`);
      }
      return { content: backup.data.content.map(row => row.slug), company: true, services: backup.data.services.map(row => row.slug) };
    }
    const summary = { content: [], company: false, services: [] };
    for (const saved of backup.data.content) {
      const current = await tx.contentEntry.findUnique({ where: { id: saved.id } });
      if (!current || current.slug !== saved.slug || current.kind !== 'PAGE' || current.revision !== saved.revision || !same(current.draft, saved.draft)) throw new Error(`Content changed since backup: ${saved.slug}`);
      const draft = clean(current.draft, ['seo.bn', 'body.bn', 'title.bn']);
      if (!contentInput.safeParse(draft).success) throw new Error(`Content draft invalid after cleanup: ${saved.slug}`);
      if (!hasLegacyTranslations(current.draft) || same(draft, current.draft)) throw new Error(`Content already clean: ${saved.slug}`);
      if (mode === '--apply') {
        const prior = await tx.contentRevision.findUnique({ where: { entryId_revision: { entryId: current.id, revision: current.revision } } });
        if (prior) throw new Error(`Revision snapshot already exists: ${saved.slug}`);
        await tx.contentRevision.create({ data: { entryId: current.id, revision: current.revision, snapshot: current.draft, actorId: 'system' } });
        await tx.contentEntry.update({ where: { id: current.id }, data: { draft, revision: { increment: 1 } } });
        await tx.auditLog.create({ data: { action: 'legacy.translation.cleanup', entityType: 'ContentEntry', entityId: current.id, metadata: { backupSha256: backup.sha256 } } });
      }
      summary.content.push(saved.slug);
    }
    const savedCompany = backup.data.company;
    const company = await tx.companySettings.findUnique({ where: { id: savedCompany.id } });
    if (!company || company.revision !== savedCompany.revision || !same(company.draft, savedCompany.draft) || !same(company.contact, savedCompany.contact)) throw new Error('Company changed since backup');
    const companyDraft = clean(company.draft, ['address.bn']), contact = clean(company.contact, ['address.bn']);
    if (!companyInput.safeParse(companyDraft).success) throw new Error('Company draft invalid after cleanup');
    if (mode === '--apply') {
      await tx.companySettings.update({ where: { id: company.id }, data: { draft: companyDraft, contact, revision: { increment: 1 } } });
      await tx.auditLog.create({ data: { action: 'legacy.translation.cleanup', entityType: 'CompanySettings', entityId: company.id, metadata: { backupSha256: backup.sha256 } } });
    }
    summary.company = true;
    for (const saved of backup.data.services) {
      const current = await tx.service.findUnique({ where: { id: saved.id } });
      if (!current || current.slug !== saved.slug || current.revision !== saved.revision || !same(current.draft, saved.draft) || !same(current.publicData, saved.publicData)) throw new Error(`Service changed since backup: ${saved.slug}`);
      const draft = clean(current.draft, servicePaths), publicData = clean(current.publicData, servicePaths);
      if (!servicePublicSchema.safeParse(draft).success) throw new Error(`Service draft invalid after cleanup: ${saved.slug}`);
      if (mode === '--apply') {
        await tx.service.update({ where: { id: current.id }, data: { draft, publicData, revision: { increment: 1 } } });
        await tx.auditLog.create({ data: { action: 'legacy.translation.cleanup', entityType: 'Service', entityId: current.id, metadata: { backupSha256: backup.sha256 } } });
      }
      summary.services.push(saved.slug);
    }
    return summary;
  }, { isolationLevel: 'Serializable', timeout: 120_000 });
  console.log(JSON.stringify({ mode, backupSha256: backup.sha256, ...result }));
} finally {
  await prisma.$disconnect();
}
