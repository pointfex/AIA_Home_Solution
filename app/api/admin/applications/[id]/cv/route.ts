import { prisma } from "@/lib/prisma";
import { authorize, HttpError } from "@/lib/server/security";
import { digest, getObject } from "@/lib/server/object-storage";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const headers = {
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff",
    "Content-Security-Policy": "default-src 'none'; sandbox; frame-ancestors 'none'",
  };

  try {
    await authorize("applications.view", request.headers);
    await authorize("applications.export", request.headers);

    const { id } = await params;
    if (!/^[a-zA-Z0-9_-]{1,200}$/.test(id)) throw new HttpError(404, "FILE_NOT_FOUND");
    const application = await prisma.careerApplication.findUnique({
      where: { id },
      include: { resumeAsset: true },
    });

    const asset = application?.resumeAsset;
    if (!application || !asset || asset.archivedAt) {
      throw new HttpError(404, "FILE_NOT_FOUND");
    }
    if (asset.status === "QUARANTINED") {
      throw new HttpError(409, "RESUME_QUARANTINED");
    }

    const extensions = new Map([
      ["application/pdf", "pdf"],
      ["text/plain", "txt"],
      ["image/webp", "webp"],
      ["image/png", "png"],
      ["image/jpeg", "jpg"],
    ]);
    const ext = extensions.get(asset.mimeType);
    if (!ext || asset.status !== "READY" || asset.visibility !== "PRIVATE") {
      throw new HttpError(404, "FILE_NOT_FOUND");
    }

    const bytes = await getObject(asset.objectKey, asset.bucket);
    if (digest(bytes) !== asset.sha256) {
      throw new HttpError(503, "FILE_INTEGRITY_FAILED");
    }

    const safeRef = application.reference.replace(/[^A-Za-z0-9_-]/g, "");
    const filename = `cv-${safeRef || "attachment"}.${ext}`;

    return new Response(new Uint8Array(bytes), {
      headers: {
        ...headers,
        "Content-Type": asset.mimeType,
        "Content-Disposition": `attachment; filename="${filename}"`,
      },
    });
  } catch (error) {
    return Response.json(
      { error: error instanceof HttpError ? error.code : "FILE_UNAVAILABLE" },
      {
        status: error instanceof HttpError ? error.status : 503,
        headers,
      },
    );
  }
}
