import {cookies} from 'next/headers';
import {z} from 'zod';
import {requireOrigin,jsonBody} from '@/lib/server/security';
import {authConfiguration} from '@/lib/server/config';
import {readGuestReceipt,guestReceiptCookie} from '@/lib/business/guest-receipts';
import {recoverGuestHistory} from '@/lib/server/guest-history';
import { principal, HttpError } from "@/lib/server/security";
import { portalHistory } from "@/lib/server/portal";

const headers = {
  "Cache-Control": "private, no-store",
  "X-Robots-Tag": "noindex, nofollow, noarchive",
};

export async function GET(request: Request) {
  try {
    const actor = await principal(request.headers);
    if (!actor) throw new HttpError(401, "AUTHENTICATION_REQUIRED");
    if (!actor.customerOnly) throw new HttpError(403, "CUSTOMER_ACCOUNT_REQUIRED");
    return Response.json(await portalHistory(actor), { headers });
  } catch (error) {
    return Response.json(
      { error: error instanceof HttpError ? error.code : "PORTAL_HISTORY_UNAVAILABLE" },
      { status: error instanceof HttpError ? error.status : 503, headers },
    );
  }
}

export async function POST(request:Request){
 try{
  requireOrigin(request);
  const actor=await principal(request.headers);
  if(!actor)throw new HttpError(401,'AUTHENTICATION_REQUIRED');
  if(!actor.customerOnly)throw new HttpError(403,'CUSTOMER_ACCOUNT_REQUIRED');
  const input=z.object({reference:z.string().trim().toUpperCase().regex(/^REQ-[0-9]{4}-[A-Z0-9-]{6,80}$/).optional()}).strict().parse(await jsonBody(request));
  const jar=await cookies();
  const receipt=readGuestReceipt(jar.get(guestReceiptCookie)?.value,authConfiguration().secret);
  return Response.json(await recoverGuestHistory(actor.id,receipt,input.reference),{headers});
 }catch(error){return Response.json({error:error instanceof HttpError?error.code:error instanceof z.ZodError?'INVALID_INPUT':'PORTAL_HISTORY_UNAVAILABLE'},{status:error instanceof HttpError?error.status:error instanceof z.ZodError?422:503,headers});}
}
