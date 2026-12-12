-- Soft-archive for recruitment applications (Admin → Job Applications → Archive / Restore).
-- Additive and nullable: no existing rows are rewritten and the application_state CHECK is unchanged.
ALTER TABLE "CareerApplication" ADD COLUMN "archivedAt" TIMESTAMP(3);

CREATE INDEX "CareerApplication_archivedAt_createdAt_idx" ON "CareerApplication"("archivedAt", "createdAt");
