import 'server-only';
import { randomUUID } from 'node:crypto';
import { z, ZodError } from 'zod';
import { hasPublicImageTranslations } from '@/lib/business/legacy-translations';
import { prisma } from '@/lib/prisma';
import { assertPublicIdentitySafe } from '@/lib/server/identity-privacy';
import { sanitizeImage } from '@/lib/server/media-validation';
import { digest, putObject, storageConfiguration } from '@/lib/server/object-storage';
import { audit, authorize, enforceRateLimit, HttpError, requireOrigin, serializable } from '@/lib/server/security';

const maxMultipartBytes = 4 * 1024 * 1024;
const imageExtensions: Record<string, RegExp> = {
  'image/jpeg': /\.jpe?g$/i,
  'image/png': /\.png$/i,
  'image/webp': /\.webp$/i,
};

const imageUploadForm = z.object({
  file: z.instanceof(File),
  altEn: z.string().trim().min(1).max(500),
  altBn: z.string().max(500).default(''),
  visibility: z.enum(['PUBLIC', 'PRIVATE']).default('PRIVATE'),
}).strict();

async function readUploadForm(request: Request) {
  const reader = request.body?.getReader();
  if (!reader) throw new HttpError(400, 'FILE_REQUIRED');
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxMultipartBytes) {
        await reader.cancel();
        throw new HttpError(413, 'UPLOAD_TOO_LARGE');
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  let form: FormData;
  try {
    form = await new Response(Buffer.concat(chunks), {
      headers: { 'Content-Type': request.headers.get('content-type') || '' },
    }).formData();
  } catch {
    throw new HttpError(400, 'INVALID_MULTIPART');
  }
  const fields = new Set<string>();
  for (const key of form.keys()) {
    if (fields.has(key)) throw new HttpError(422, 'INVALID_INPUT');
    fields.add(key);
  }
  if (!(form.get('file') instanceof File)) throw new HttpError(400, 'FILE_REQUIRED');
  return imageUploadForm.parse(Object.fromEntries(form));
}

export async function uploadImage(request: Request) {
  const headers = { 'Cache-Control': 'private, no-store' };
  try {
    requireOrigin(request, 'multipart');
    const actor = await authorize('media.create', request.headers);
    storageConfiguration();
    await serializable(tx => enforceRateLimit(tx, `upload:${actor.id}`, 10, 15 * 60_000, 'UPLOAD_LIMIT_REACHED'));

    const { file, altEn, altBn, visibility } = await readUploadForm(request);
    if (visibility === 'PUBLIC') await authorize('media.publish', request.headers);
    const alt = { en: altEn, bn: altBn };
    if (hasPublicImageTranslations(visibility, alt)) throw new HttpError(422, 'ENGLISH_CONTENT_REQUIRED');
    await assertPublicIdentitySafe(prisma, alt);

    let image;
    try {
      if (!imageExtensions[file.type]?.test(file.name)) throw new Error('IMAGE_EXTENSION_REJECTED');
      image = await sanitizeImage(Buffer.from(await file.arrayBuffer()), file.type);
    } catch {
      throw new HttpError(422, 'SAFE_JPEG_PNG_OR_WEBP_REQUIRED');
    }

    const key = `images/${randomUUID()}.webp`;
    const bucket = await putObject(key, image.data, 'image/webp');
    const asset = await serializable(async tx => {
      const row = await tx.mediaAsset.create({
        data: {
          objectKey: key,
          bucket,
          visibility,
          status: 'READY',
          mimeType: 'image/webp',
          bytes: image.data.length,
          sha256: digest(image.data),
          alt,
          width: image.info.width,
          height: image.info.height,
        },
      });
      await audit(tx, actor.id, 'media.upload', 'MediaAsset', row.id, { visibility, sanitized: true });
      return row;
    });
    return Response.json({ id: asset.id, url: `/api/media/${asset.id}`, visibility }, { status: 201, headers });
  } catch (error) {
    if (error instanceof HttpError) return Response.json({ error: error.code }, { status: error.status, headers });
    if (error instanceof ZodError) return Response.json({ error: 'INVALID_INPUT' }, { status: 422, headers });
    return Response.json({ error: 'STORAGE_UPLOAD_UNAVAILABLE' }, { status: 503, headers });
  }
}
