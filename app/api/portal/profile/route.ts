import {ZodError} from 'zod';
import {currentIdentity,HttpError,jsonBody,requireOrigin} from '@/lib/server/security';
import {readCustomerProfile,saveCustomerProfile} from '@/lib/server/customer-profile';

const headers={'Cache-Control':'private, no-store','X-Robots-Tag':'noindex, nofollow, noarchive'};
async function handle(request:Request){
 try{
  if(request.method==='PATCH')requireOrigin(request);
  const user=await currentIdentity(request.headers);
  if(!user?.phone)throw new HttpError(401,'AUTHENTICATION_REQUIRED');
  if(user.kind!=='CUSTOMER')throw new HttpError(403,'CUSTOMER_ACCOUNT_REQUIRED');
  const data=request.method==='PATCH'?await saveCustomerProfile(user.id,user.sessionId,await jsonBody(request)):await readCustomerProfile(user.id);
  return Response.json(data,{headers});
 }catch(error){return Response.json({error:error instanceof HttpError?error.code:error instanceof ZodError?'INVALID_INPUT':'PROFILE_UNAVAILABLE',...(error instanceof ZodError?{fields:error.flatten().fieldErrors}:{})},{status:error instanceof HttpError?error.status:error instanceof ZodError?422:503,headers});}
}
export const GET=handle;
export const PATCH=handle;
