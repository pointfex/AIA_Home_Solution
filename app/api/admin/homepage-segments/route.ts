import { revalidateTag } from "next/cache";
import { Prisma } from "@prisma/client";
import { ZodError } from "zod";
import { prisma } from "@/lib/prisma";
import { englishContent } from "@/lib/business/english-content";
import { applyHomepageSegment, homepageSegmentId, homepageSegmentSchema, homepageSegmentWrite, isHomepageBannerId, publicHomepageSegment, type HomepageEditorData, type HomepageSegmentVersion } from "@/lib/business/homepage-segments";
import { contentBodySchema, publishedContentBodySchema } from "@/lib/business/validation";
import { redactIdentities } from "@/lib/business/identity-redaction";
import { assertPublicIdentitySafe, privateIdentityEmails } from "@/lib/server/identity-privacy";
import { publicMediaReferences } from "@/lib/server/media-validation";
import { audit, authorize, HttpError, jsonBody, requireOrigin, serializable } from "@/lib/server/security";

const headers = { "Cache-Control": "private, no-store" };

function failure(error: unknown) {
  if (error instanceof HttpError) return Response.json({ error: error.code }, { status: error.status, headers });
  if (error instanceof ZodError) return Response.json({ error: "INVALID_INPUT", issues: error.issues }, { status: 422, headers });
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2021" && error.meta?.modelName === "HomepageSegment") {
    return Response.json({ error: "HOMEPAGE_MIGRATION_REQUIRED" }, { status: 503, headers });
  }
  return Response.json({ error: "HOMEPAGE_UNAVAILABLE" }, { status: 503, headers });
}

export async function GET(request: Request) {
  try {
    const actor = await authorize("content.view", request.headers);
    if (!prisma.homepageSegment) throw new HttpError(503, "HOMEPAGE_CLIENT_RESTART_REQUIRED");
    const respond = async (value: unknown) =>
      Response.json(actor.root ? value : redactIdentities(value, await privateIdentityEmails(prisma)), { headers });
    const segment = new URL(request.url).searchParams.get("segment");
    if (segment !== null) {
      const id = homepageSegmentId.parse(segment);
      const row = await prisma.homepageSegment.findUnique({ where: { id } });
      if (!row) throw new HttpError(404, "CONTENT_NOT_FOUND");
      const schema = homepageSegmentSchema(id);
      const version: HomepageSegmentVersion = {
        revision: row.revision,
        draft: schema.parse(row.draft),
        published: row.published === null ? null : schema.parse(row.published),
      };
      return await respond(version);
    }
    const [legacy, segments] = await Promise.all([
      prisma.contentEntry.findFirst({
        where: { kind: "PAGE", slug: "home", status: { not: "ARCHIVED" } },
        select: { draft: true, status: true, translations: { where: { locale: "en" }, select: { body: true } } },
      }),
      prisma.homepageSegment.findMany({ orderBy: { id: "asc" } }),
    ]);
    const publishedLegacy = publishedContentBodySchema.safeParse(legacy?.status === "PUBLISHED" ? legacy.translations[0]?.body : undefined);
    const published = publishedLegacy.success ? publishedLegacy.data : contentBodySchema.parse({});
    const legacyDraft = englishContent(legacy?.draft) as { body?: { en?: unknown } } | null;
    const state: HomepageEditorData = {
      draft: legacyDraft == null ? published : contentBodySchema.parse(legacyDraft.body?.en),
      published,
      revisions: {},
    };
    for (const row of segments) {
      const id = homepageSegmentId.parse(row.id);
      const schema = homepageSegmentSchema(id);
      state.draft = applyHomepageSegment(state.draft, id, schema.parse(row.draft));
      if (row.published !== null) state.published = applyHomepageSegment(state.published, id, schema.parse(row.published));
      state.revisions[id] = row.revision;
    }
    return await respond(state);
  } catch (error) {
    return failure(error);
  }
}

export async function POST(request: Request) {
  try {
    requireOrigin(request);
    const actor = await authorize("content.update", request.headers);
    if (!prisma.homepageSegment) throw new HttpError(503, "HOMEPAGE_CLIENT_RESTART_REQUIRED");
    const { id, revision, publish, data } = homepageSegmentWrite.parse(await jsonBody(request));
    if (publish) await authorize("content.publish", request.headers);
    const draft = homepageSegmentSchema(id).parse(data);
    const published = publish ? publicHomepageSegment(id, draft) : undefined;
    await serializable(async tx => {
      if (isHomepageBannerId(id) && revision === 0 && await tx.homepageSegment.count({ where: { id: { startsWith: "banner-" } } }) >= 20) {
        if (await tx.homepageSegment.findUnique({ where: { id }, select: { id: true } })) throw new HttpError(409, "STALE_REVISION");
        throw new HttpError(422, "HOMEPAGE_BANNER_LIMIT_REACHED");
      }
      await assertPublicIdentitySafe(tx, draft);
      if (published) await publicMediaReferences(tx, published);
      const segment = { draft, published };
      const saved = revision === 0
        ? await tx.homepageSegment.createMany({ data: { id, ...segment }, skipDuplicates: true })
        : await tx.homepageSegment.updateMany({ where: { id, revision }, data: { ...segment, revision: { increment: 1 } } });
      if (!saved.count) throw new HttpError(409, "STALE_REVISION");
      await audit(tx, actor.id, publish ? "homepage.segment.publish" : "homepage.segment.draft.save", "HomepageSegment", id, { revision: revision + 1 });
    });
    if (publish) revalidateTag("public-cms", { expire: 0 });
    return Response.json({ revision: revision + 1, data: draft }, { headers });
  } catch (error) {
    return failure(error);
  }
}
