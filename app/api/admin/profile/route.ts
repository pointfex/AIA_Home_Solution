import { ZodError } from "zod";
import { prisma } from "@/lib/prisma";
import { isAdminRole, primaryRole } from "@/lib/business/access";
import {
  adminProfileUpdateInput,
  diffAdminProfileFields,
  type AdminProfileSnapshot,
} from "@/lib/business/admin-profile";
import { accountAvatarUrl } from "@/lib/business/administration-avatar";
import { internalEmailSuffix } from "@/lib/business/auth-identity.mjs";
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

function toSnapshot(
  user: {
    id: string;
    displayName: string;
    email: string;
    phone: string | null;
    image: string | null;
    twoFactorEnabled: boolean;
    twoFactors: { id: string }[];
    accounts: { id: string }[];
  },
  role: "SUPER_ADMIN" | "ADMIN",
): AdminProfileSnapshot {
  return {
    id: user.id,
    displayName: user.displayName,
    email: user.email.endsWith(internalEmailSuffix) ? null : user.email,
    phone: user.phone,
    image: accountAvatarUrl(user.image),
    role,
    mfaEnrolled: user.twoFactorEnabled && user.twoFactors.length > 0,
    hasPassword: user.accounts.length > 0,
  };
}

function errorResponse(error: unknown) {
  if (error instanceof HttpError) {
    return Response.json({ error: error.code }, { status: error.status, headers: privateHeaders });
  }
  if (error instanceof ZodError) {
    return Response.json(
      { error: "INVALID_INPUT", message: error.issues[0]?.message ?? "Check your profile details." },
      { status: 422, headers: privateHeaders },
    );
  }
  return Response.json({ error: "SERVER_ERROR" }, { status: 500, headers: privateHeaders });
}

export async function GET(request: Request) {
  try {
    const identity = await workspaceIdentity(request.headers);
    if (!identity) throw new HttpError(401, "AUTHENTICATION_REQUIRED");
    if (!isAdminRole(identity.kind)) throw new HttpError(403, "PERMISSION_DENIED");

    const user = await prisma.user.findUnique({
      where: { id: identity.id },
      select: {
        id: true,
        displayName: true,
        email: true,
        phone: true,
        image: true,
        twoFactorEnabled: true,
        twoFactors: { where: { verified: true }, select: { id: true }, take: 1 },
        accounts: { where: { providerId: "credential", password: { not: null } }, select: { id: true }, take: 1 },
      },
    });
    if (!user) throw new HttpError(401, "AUTHENTICATION_REQUIRED");

    return Response.json(toSnapshot(user, identity.kind), { headers: privateHeaders });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function PATCH(request: Request) {
  try {
    requireOrigin(request);
    const identity = await workspaceIdentity(request.headers);
    if (!identity) throw new HttpError(401, "AUTHENTICATION_REQUIRED");
    if (!isAdminRole(identity.kind)) throw new HttpError(403, "PERMISSION_DENIED");

    const raw = await jsonBody(request);
    if (raw && typeof raw === "object" && !Array.isArray(raw) && Object.hasOwn(raw, "phone")) {
      throw new HttpError(403, "PHONE_IMMUTABLE");
    }
    const input = adminProfileUpdateInput.parse(raw);
    await serializable((tx) =>
      enforceRateLimit(tx, `admin-profile-update:${identity.id}`, 20, 15 * 60_000),
    );

    const updated = await serializable(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(32751, 1)`;
      const liveSession = await tx.session.findFirst({
        where: {
          id: identity.sessionId,
          userId: identity.id,
          revokedAt: null,
          expiresAt: { gt: new Date() },
          user: { disabledAt: null },
        },
        select: {
          user: {
            select: {
              id: true,
              displayName: true,
              email: true,
              phone: true,
              image: true,
              twoFactorEnabled: true,
              twoFactors: { where: { verified: true }, select: { id: true }, take: 1 },
              accounts: { where: { providerId: "credential", password: { not: null } }, select: { id: true }, take: 1 },
              roles: { select: { role: { select: { kind: true } } } },
            },
          },
        },
      });
      if (!liveSession) throw new HttpError(401, "AUTHENTICATION_REQUIRED");
      const liveKind = primaryRole(liveSession.user.roles.map(({ role }) => role.kind));
      if (!isAdminRole(liveKind)) throw new HttpError(403, "PERMISSION_DENIED");

      const { changedFields, data } = diffAdminProfileFields(liveSession.user, input);

      const saved =
        changedFields.length > 0
          ? await tx.user.update({
              where: { id: identity.id },
              data: { displayName: data.displayName },
              select: {
                id: true,
                displayName: true,
                email: true,
                phone: true,
                image: true,
                twoFactorEnabled: true,
                twoFactors: { where: { verified: true }, select: { id: true }, take: 1 },
                accounts: { where: { providerId: "credential", password: { not: null } }, select: { id: true }, take: 1 },
              },
            })
          : liveSession.user;

      if (changedFields.length > 0) {
        await audit(tx, identity.id, "admin.profile.update", "User", identity.id, {
          fields: changedFields,
        });
      }
      return toSnapshot(saved, liveKind);
    });

    return Response.json(updated, { headers: privateHeaders });
  } catch (error) {
    return errorResponse(error);
  }
}

