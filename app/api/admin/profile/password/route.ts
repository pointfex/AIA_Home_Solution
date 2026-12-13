import { ZodError } from "zod";
import { prisma } from "@/lib/prisma";
import { isAdminRole, primaryRole } from "@/lib/business/access";
import { adminPasswordChangeInput, TOTP_CODE_PATTERN } from "@/lib/business/admin-profile";
import { getAuth } from "@/lib/server/auth";
import { hashPassword, verifyPassword } from "@/lib/server/auth-password";
import { MFA_SETUP_PATH, verifyAndConsumeAdminTotp } from "@/lib/server/administration-step-up";
import {
  audit,
  workspaceIdentity,
  enforceRateLimit,
  HttpError,
  jsonBody,
  requireOrigin,
  serializable,
} from "@/lib/server/security";

const privateHeaders = {
  "Cache-Control": "private, no-store",
  "X-Robots-Tag": "noindex, nofollow",
};

export async function POST(request: Request) {
  try {
    requireOrigin(request);
    const identity = await workspaceIdentity(request.headers);
    if (!identity) throw new HttpError(401, "AUTHENTICATION_REQUIRED");
    if (!isAdminRole(identity.kind)) throw new HttpError(403, "PERMISSION_DENIED");
    if (!identity.enrolled) throw new HttpError(403, "ADMIN_MFA_SETUP_REQUIRED");

    const raw = await jsonBody(request);
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
      throw new HttpError(400, "INVALID_JSON");
    }
    const rawMfa = (raw as Record<string, unknown>).mfaCode;
    if (typeof rawMfa !== "string" || !TOTP_CODE_PATTERN.test(rawMfa)) {
      throw new HttpError(403, "ADMIN_MFA_CODE_REQUIRED");
    }

    const input = adminPasswordChangeInput.parse(raw);

    await serializable((tx) =>
      enforceRateLimit(tx, `admin-password-change:${identity.id}`, 5, 15 * 60_000),
    );

    const account = await prisma.account.findUnique({
      where: { providerId_accountId: { providerId: "credential", accountId: identity.id } },
      select: { id: true, password: true },
    });
    if (!account?.password) throw new HttpError(400, "CREDENTIAL_ACCOUNT_NOT_FOUND");

    if (!(await verifyPassword({ hash: account.password, password: input.currentPassword }))) {
      await prisma.auditLog.create({
        data: {
          actorId: identity.id,
          action: "auth.change-password",
          entityType: "Authentication",
          entityId: identity.id,
          metadata: { failed: true, source: "admin_profile" },
        },
      });
      throw new HttpError(403, "INVALID_PASSWORD");
    }

    const nextHash = await hashPassword(input.newPassword);
    const secretKey = (await getAuth().$context).secretConfig;

    await serializable(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(32751, 1)`;
      const liveSession = await tx.session.findFirst({
        where: {
          id: identity.sessionId,
          userId: identity.id,
          revokedAt: null,
          expiresAt: { gt: new Date() },
          user: { disabledAt: null },
        },
        select: { user: { select: { roles: { select: { role: { select: { kind: true } } } } } } },
      });
      if (!liveSession) throw new HttpError(401, "AUTHENTICATION_REQUIRED");
      const liveKind = primaryRole(liveSession.user.roles.map(({ role }) => role.kind));
      if (!isAdminRole(liveKind)) throw new HttpError(403, "PERMISSION_DENIED");

      await verifyAndConsumeAdminTotp(tx, {
        userId: identity.id,
        sessionId: identity.sessionId,
        expectedKind: liveKind,
        mfaCode: input.mfaCode,
        secretKey,
      });

      const updated = await tx.account.updateMany({
        where: { id: account.id, userId: identity.id, password: account.password },
        data: { password: nextHash },
      });
      if (!updated.count) throw new HttpError(409, "CREDENTIAL_CHANGED_RETRY");

      await tx.session.deleteMany({
        where: { userId: identity.id, id: { not: identity.sessionId } },
      });
      await tx.verification.deleteMany({
        where: {
          value: identity.id,
          identifier: { startsWith: "aia-sensitive:", not: `aia-sensitive:${identity.sessionId}` },
        },
      });
      await audit(tx, identity.id, "auth.change-password", "Authentication", identity.id, {
        failed: false,
        otherSessionsRevoked: true,
        source: "admin_profile",
      });
    });

    return Response.json(
      { updated: true, otherSessionsRevoked: true },
      { headers: privateHeaders },
    );
  } catch (error) {
    if (error instanceof HttpError) {
      return Response.json(
        {
          error: error.code,
          ...(error.code === "ADMIN_MFA_SETUP_REQUIRED" ? { redirectTo: MFA_SETUP_PATH } : {}),
        },
        { status: error.status, headers: privateHeaders },
      );
    }
    if (error instanceof ZodError) {
      return Response.json(
        { error: "INVALID_INPUT", message: error.issues[0]?.message ?? "Check your password details." },
        { status: 422, headers: privateHeaders },
      );
    }
    return Response.json({ error: "SERVER_ERROR" }, { status: 500, headers: privateHeaders });
  }
}

