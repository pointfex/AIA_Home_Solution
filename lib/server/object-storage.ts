import 'server-only';
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { addAbortSignal, Readable } from 'node:stream';
import { GetObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';

const storageMarker = 'aia-private-v1';
const maxObjectBytes = 10 * 1024 * 1024; // The largest supported asset is an archived PDF.
export const storageRequestSignal = () => AbortSignal.timeout(20_000);
export const digest = (bytes: Uint8Array) => createHash('sha256').update(bytes).digest('hex');

export function storageConfiguration() {
  if (process.env.AIA_STORAGE_DRIVER === 'local') {
    const loopback = ['localhost', '127.0.0.1'];
    const authHost = new URL(process.env.BETTER_AUTH_URL || 'https://invalid').hostname;
    const databaseHost = new URL(process.env.DATABASE_URL || 'https://invalid').hostname;
    if (process.env.VERCEL || !loopback.includes(authHost) || !loopback.includes(databaseHost)) {
      throw Error('LOCAL_STORAGE_FORBIDDEN');
    }
    return { driver: 'local' as const, bucket: 'local-private' };
  }

  const bucket = process.env.AIA_S3_BUCKET;
  const accessKeyId = process.env.AIA_S3_ACCESS_KEY_ID;
  const secretAccessKey = process.env.AIA_S3_SECRET_ACCESS_KEY;
  if (process.env.AIA_STORAGE_DRIVER !== 's3' || process.env.AIA_STORAGE_PRIVATE_VERIFIED !== 'true' ||
      !bucket || !accessKeyId || !secretAccessKey) {
    throw Error('PRIVATE_STORAGE_NOT_CONFIGURED');
  }
  if (!/^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$/.test(bucket) || bucket.includes('..') ||
      /^\d+\.\d+\.\d+\.\d+$/.test(bucket)) {
    throw Error('INVALID_STORAGE_BUCKET');
  }

  let endpoint: string | undefined;
  if (process.env.AIA_S3_ENDPOINT) {
    const url = new URL(process.env.AIA_S3_ENDPOINT);
    if (url.protocol !== 'https:') throw Error('STORAGE_HTTPS_REQUIRED');
    if (url.username || url.password || url.search || url.hash || url.pathname !== '/' ||
        url.hostname === 'r2.dev' || url.hostname.endsWith('.r2.dev')) {
      throw Error('INVALID_STORAGE_ENDPOINT');
    }
    endpoint = url.origin;
  }

  return { driver: 's3' as const, bucket, endpoint, credentials: { accessKeyId, secretAccessKey } };
}

export function createS3Client(config: Extract<ReturnType<typeof storageConfiguration>, { driver: 's3' }>) {
  return new S3Client({
    endpoint: config.endpoint,
    ignoreConfiguredEndpointUrls: true,
    region: process.env.AIA_S3_REGION || 'auto',
    forcePathStyle: process.env.AIA_S3_PATH_STYLE === 'true',
    requestHandler: { connectionTimeout: 5000 },
    credentials: config.credentials,
  });
}

function localPath(key: string) {
  if (!/^(images|documents|resumes|avatars)\/[a-f0-9-]+\.(webp|pdf|txt)$/.test(key)) {
    throw Error('INVALID_OBJECT_KEY');
  }
  return path.join(process.cwd(), '.media', 'objects', key);
}

export async function putObject(key: string, bytes: Buffer, mime: string) {
  const config = storageConfiguration();
  const file = localPath(key);
  if (config.driver === 'local') {
    await mkdir(path.dirname(file), { recursive: true, mode: 0o700 });
    await writeFile(file, bytes, { flag: 'wx', mode: 0o600 });
  } else {
    const client = createS3Client(config);
    try {
      await client.send(new PutObjectCommand({
        Bucket: config.bucket,
        Key: key,
        Body: bytes,
        ContentType: mime,
        CacheControl: 'private, no-store',
        IfNoneMatch: '*',
      }), { abortSignal: storageRequestSignal() });
    } finally {
      client.destroy();
    }
  }
  return storageMarker;
}

export async function getObject(key: string, bucket: string) {
  const config = storageConfiguration();
  const file = localPath(key);
  if (config.bucket !== bucket && bucket !== storageMarker) throw Error('STORAGE_BUCKET_CHANGED');
  if (config.driver === 'local') return readFile(file);

  const client = createS3Client(config);
  const abortSignal = storageRequestSignal();
  try {
    const { Body, ContentLength } = await client.send(
      new GetObjectCommand({ Bucket: config.bucket, Key: key }), { abortSignal },
    );
    if (!(Body instanceof Readable)) throw Error('OBJECT_UNAVAILABLE');
    addAbortSignal(abortSignal, Body);

    if (ContentLength !== undefined && ContentLength > maxObjectBytes) {
      Body.destroy();
      throw Error('OBJECT_TOO_LARGE');
    }

    const chunks: Buffer[] = [];
    let received = 0;
    for await (const chunk of Body) {
      received += chunk.length;
      if (received > maxObjectBytes) throw Error('OBJECT_TOO_LARGE');
      chunks.push(chunk);
    }
    return Buffer.concat(chunks, received);
  } finally {
    client.destroy();
  }
}
