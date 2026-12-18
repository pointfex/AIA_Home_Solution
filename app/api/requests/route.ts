import {cookies} from 'next/headers';
import {NextResponse} from 'next/server';
import {issueGuestReceipt,guestReceiptAge,guestReceiptCookie} from '@/lib/business/guest-receipts';
import {authConfiguration,businessEnabled} from '@/lib/server/config';
import {readCustomerProfile} from '@/lib/server/customer-profile';
import {ZodError} from "zod";
import {submitInquiry} from "@/lib/server/inquiries";
import {currentIdentity,requireOrigin,jsonBody,HttpError,limitPublicRequest} from "@/lib/server/security";
const privateHeaders={"Cache-Control":"private, no-store","X-Robots-Tag":"noindex, nofollow, noarchive"};
export async function GET(request:Request) {
  if(!businessEnabled())return Response.json({profile:null},{headers:privateHeaders});
  try {
    const user=await currentIdentity(request.headers);
    if(!user)return Response.json({profile:null},{headers:privateHeaders});
    const profile=await readCustomerProfile(user.id);
    return Response.json({
      profile:{
        name:profile.name,
        email:profile.email,
        phone:profile.phone,
        address:profile.address,
      },
    },{headers:privateHeaders});
  } catch {
    return Response.json({profile:null},{headers:privateHeaders});
  }
}
export async function POST(request:Request) {
  const headers={"Cache-Control":"private, no-store"};
  if(!businessEnabled())return Response.json({error:"REQUEST_SUBMISSION_NOT_CONFIGURED"},{status:503,headers});
  try {requireOrigin(request);await limitPublicRequest(request,"inquiry",30);const jar=await cookies();const config=authConfiguration();const receipt=issueGuestReceipt(jar.get(guestReceiptCookie)?.value,config.secret);const result=await submitInquiry(request,await jsonBody(request),receipt.hash);const response=NextResponse.json(result,{status:201,headers});
    response.cookies.set(guestReceiptCookie,receipt.value,{httpOnly:true,sameSite:'lax',secure:new URL(config.baseURL).protocol==='https:',path:'/',maxAge:guestReceiptAge});
    return response;}
  catch(error){const status=error instanceof HttpError?error.status:error instanceof ZodError?422:503;return Response.json({error:error instanceof HttpError?error.code:error instanceof ZodError?"INVALID_REQUEST":"REQUEST_SUBMISSION_UNAVAILABLE"},{status,headers});}
}
