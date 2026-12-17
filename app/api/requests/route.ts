import {cookies} from 'next/headers';
import {NextResponse} from 'next/server';
import {issueGuestReceipt,guestReceiptAge,guestReceiptCookie} from '@/lib/business/guest-receipts';
import {authConfiguration} from '@/lib/server/config';
import {ZodError} from "zod";
import {submitInquiry} from "@/lib/server/inquiries";
import {businessEnabled} from "@/lib/server/config";
import {requireOrigin,jsonBody,HttpError,limitPublicRequest} from "@/lib/server/security";
export async function POST(request:Request) {
  const headers={"Cache-Control":"private, no-store"};
  if(!businessEnabled())return Response.json({error:"REQUEST_SUBMISSION_NOT_CONFIGURED"},{status:503,headers});
  try {requireOrigin(request);await limitPublicRequest(request,"inquiry",30);const jar=await cookies();const config=authConfiguration();const receipt=issueGuestReceipt(jar.get(guestReceiptCookie)?.value,config.secret);const result=await submitInquiry(request,await jsonBody(request),receipt.hash);const response=NextResponse.json(result,{status:201,headers});
    response.cookies.set(guestReceiptCookie,receipt.value,{httpOnly:true,sameSite:'lax',secure:new URL(config.baseURL).protocol==='https:',path:'/',maxAge:guestReceiptAge});
    return response;}
  catch(error){const status=error instanceof HttpError?error.status:error instanceof ZodError?422:503;return Response.json({error:error instanceof HttpError?error.code:error instanceof ZodError?"INVALID_REQUEST":"REQUEST_SUBMISSION_UNAVAILABLE"},{status,headers});}
}
