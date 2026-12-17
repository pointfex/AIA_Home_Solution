import { z } from "zod";
import { principal, HttpError, requireOrigin, jsonBody } from "@/lib/server/security";
import { portalQuotations, portalPreview, acceptQuotation } from "@/lib/server/portal";

const headers = { "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex, nofollow, noarchive" };
const queryInput = z.object({
  version: z.string().regex(/^[a-zA-Z0-9_-]{1,200}$/).optional(),
  lang: z.literal("en").optional(),
}).strict();

export async function GET(request: Request) {
  try {
    const actor = await principal(request.headers);
    if (!actor) throw new HttpError(401, "AUTHENTICATION_REQUIRED");
    if (!actor.customerOnly) throw new HttpError(403, "CUSTOMER_ACCOUNT_REQUIRED");

    const params = new URL(request.url).searchParams;
    if (params.getAll("version").length > 1 || params.getAll("lang").length > 1) {
      throw new HttpError(422, "INVALID_INPUT");
    }
    if (params.has("lang") && params.get("lang") !== "en") throw new HttpError(422, "INVALID_LANGUAGE");
    const query = queryInput.safeParse(Object.fromEntries(params));
    if (!query.success) throw new HttpError(422, "INVALID_INPUT");

    const { version } = query.data;
    return Response.json(version ? await portalPreview(actor, version) : await portalQuotations(actor), { headers });
  } catch (error) {
    return Response.json({ error: error instanceof HttpError ? error.code : "PORTAL_UNAVAILABLE" }, {
      status: error instanceof HttpError ? error.status : 503,
      headers,
    });
  }
}

export async function POST(request:Request){
 try{
  requireOrigin(request);const actor=await principal(request.headers);
  if(!actor)throw new HttpError(401,'AUTHENTICATION_REQUIRED');if(!actor.customerOnly)throw new HttpError(403,'CUSTOMER_ACCOUNT_REQUIRED');
  const input=z.object({versionId:z.string().regex(/^[a-zA-Z0-9_-]{1,200}$/),confirm:z.literal(true)}).strict().parse(await jsonBody(request));
  return Response.json(await acceptQuotation(actor,input.versionId),{headers});
 }catch(error){return Response.json({error:error instanceof HttpError?error.code:error instanceof z.ZodError?'INVALID_INPUT':'PORTAL_UNAVAILABLE'},{status:error instanceof HttpError?error.status:error instanceof z.ZodError?422:503,headers});}
}
