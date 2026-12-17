import { randomUUID } from "node:crypto";
import { z, ZodError } from "zod";
import { primaryRole } from "@/lib/business/access";
import { sanitizeImage } from "@/lib/server/media-validation";
import { digest, putObject, storageConfiguration } from "@/lib/server/object-storage";
import {
  audit,
  enforceRateLimit,
  HttpError,
  jsonBody,
  requireOrigin,
  serializable,
  workspaceIdentity,
} from "@/lib/server/security";

const privateHeaders = {
  "Cache-Control": "private, no-store",
  "X-Robots-Tag": "noindex, nofollow",
};

const maxAvatarBytes = 4 * 1024 * 1024;
const imageExtensions: Record<string, RegExp> = {
  "image/jpeg": /\.jpe?g$/i,
  "image/png": /\.png$/i,
  "image/webp": /\.webp$/i,
};

async function readAvatarFile(request: Request): Promise<File> {
  const reader = request.body?.getReader();
  if (!reader) throw new HttpError(400, "FILE_REQUIRED");
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxAvatarBytes) {
        await reader.cancel();
        throw new HttpError(413, "UPLOAD_TOO_LARGE");
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  let form: FormData;
  try {
    form = await new Response(Buffer.concat(chunks), {
      headers: { "Content-Type": request.headers.get("content-type") || "" },
    }).formData();
  } catch {
    throw new HttpError(400, "INVALID_MULTIPART");
  }

  const keys = Array.from(form.keys());
  if (keys.length !== 1 || keys[0] !== "file") throw new HttpError(422, "INVALID_INPUT");
  const file = form.get("file");
  if (!(file instanceof File)) throw new HttpError(400, "FILE_REQUIRED");
  return file;
}

export async function POST(request: Request) {
  try {
    requireOrigin(request, "multipart");
    const identity = await workspaceIdentity(request.headers);
    if (!identity) throw new HttpError(401, "AUTHENTICATION_REQUIRED");
    if (identity.kind === "CUSTOMER") throw new HttpError(403, "PERMISSION_DENIED");
    storageConfiguration();

    await serializable((tx) =>
      enforceRateLimit(tx, `avatar-upload:${identity.id}`, 10, 15 * 60_000, "UPLOAD_LIMIT_REACHED"),
    );

    const file = await readAvatarFile(request);
    let image;
    try {
      if (!imageExtensions[file.type]?.test(file.name)) throw new Error("IMAGE_EXTENSION_REJECTED");
      image = await sanitizeImage(Buffer.from(await file.arrayBuffer()), file.type);
    } catch {
      throw new HttpError(422, "SAFE_JPEG_PNG_OR_WEBP_REQUIRED");
    }

    const key = `avatars/${randomUUID()}.webp`;
    const bucket = await putObject(key, image.data, "image/webp");
    const url = await serializable(async (tx) => {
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
      if (primaryRole(liveSession.user.roles.map(({ role }) => role.kind)) === "CUSTOMER") {
        throw new HttpError(403, "PERMISSION_DENIED");
      }

      const asset = await tx.mediaAsset.create({
        data: {
          objectKey: key,
          bucket,
          visibility: "PRIVATE",
          status: "READY",
          mimeType: "image/webp",
          bytes: image.data.length,
          sha256: digest(image.data),
          alt: { en: "Workspace account profile photo", bn: "", avatarOwnerId: identity.id },
          width: image.info.width,
          height: image.info.height,
        },
      });
      const avatarUrl = `/api/media/${asset.id}`;
      await tx.user.update({ where: { id: identity.id }, data: { image: avatarUrl } });
      await audit(tx, identity.id, "user.avatar.update", "User", identity.id, { assetId: asset.id });
      return avatarUrl;
    });

    return Response.json({ image: url }, { status: 201, headers: privateHeaders });
  } catch (error) {
    if (error instanceof HttpError) {
      return Response.json({ error: error.code }, { status: error.status, headers: privateHeaders });
    }
    if (error instanceof ZodError) {
      return Response.json({ error: "INVALID_INPUT" }, { status: 422, headers: privateHeaders });
    }
    return Response.json({ error: "STORAGE_UPLOAD_UNAVAILABLE" }, { status: 503, headers: privateHeaders });
  }
}

export async function DELETE(request: Request) {
  try {
    requireOrigin(request);
    const identity = await workspaceIdentity(request.headers);
    if (!identity) throw new HttpError(401, "AUTHENTICATION_REQUIRED");
    if (identity.kind === "CUSTOMER") throw new HttpError(403, "PERMISSION_DENIED");
    z.object({}).strict().parse(await jsonBody(request));

    await serializable((tx) =>
      enforceRateLimit(tx, `avatar-upload:${identity.id}`, 10, 15 * 60_000, "UPLOAD_LIMIT_REACHED"),
    );

    await serializable(async (tx) => {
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
      if (primaryRole(liveSession.user.roles.map(({ role }) => role.kind)) === "CUSTOMER") {
        throw new HttpError(403, "PERMISSION_DENIED");
      }
      await tx.user.update({ where: { id: identity.id }, data: { image: null } });
      await audit(tx, identity.id, "user.avatar.remove", "User", identity.id, {});
    });

    return Response.json({ image: null }, { headers: privateHeaders });
  } catch (error) {
    if (error instanceof HttpError) {
      return Response.json({ error: error.code }, { status: error.status, headers: privateHeaders });
    }
    if (error instanceof ZodError) {
      return Response.json({ error: "INVALID_INPUT" }, { status: 422, headers: privateHeaders });
    }
    return Response.json({ error: "SERVER_ERROR" }, { status: 500, headers: privateHeaders });
  }
}
