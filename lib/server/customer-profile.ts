import 'server-only';
import {Prisma} from '@prisma/client';
import {prisma} from '@/lib/prisma';
import {customerProfileSchema,customerIdentityMatches} from '@/lib/business/customer-profile';
import {internalEmailSuffix} from '@/lib/business/auth-identity.mjs';
import {primaryRole} from '@/lib/business/access';
import {audit, enforceRateLimit, HttpError, serializable} from './security';

const select={id:true,displayName:true,email:true,phone:true,updatedAt:true,
 accounts:{where:{providerId:'credential',password:{not:null}},select:{id:true},take:1},
 customer:{select:{id:true,archivedAt:true,updatedAt:true,addresses:{orderBy:{id:'asc' as const},take:1,select:{id:true,address:true}}}},
} satisfies Prisma.UserSelect;
type ProfileRow=Prisma.UserGetPayload<{select:typeof select}>;
function publicProfile(user:ProfileRow){return {
 name:user.displayName,email:user.email.endsWith(internalEmailSuffix)?'':user.email,phone:user.phone||'',
 address:user.customer?.addresses[0]?.address||'',
 revision:user.updatedAt.toISOString()+'|'+(user.customer?.updatedAt.toISOString()||''),hasPassword:user.accounts.length>0,
};}
export async function readCustomerProfile(userId:string){
 const user=await prisma.user.findUnique({where:{id:userId},select});
 if(!user)throw new HttpError(401,'AUTHENTICATION_REQUIRED');
 return publicProfile(user);
}
export async function saveCustomerProfile(userId:string,sessionId:string,raw:unknown){
 const input=customerProfileSchema.parse(raw);
 await serializable(tx=>enforceRateLimit(tx,`customer-profile:${userId}`,10,15*60_000));
 const initial=await prisma.user.findUnique({where:{id:userId},select});
 if(!initial)throw new HttpError(401,'AUTHENTICATION_REQUIRED');
 if(!customerIdentityMatches({...initial,email:publicProfile(initial).email},input))throw new HttpError(403,'CONTACT_IMMUTABLE');
 try{return await serializable(async tx=>{
  const session=await tx.session.findFirst({where:{id:sessionId,userId,revokedAt:null,expiresAt:{gt:new Date()},user:{disabledAt:null}},select:{createdAt:true,user:{select:{roles:{select:{role:{select:{kind:true}}}}}}}});
  if(!session)throw new HttpError(401,'AUTHENTICATION_REQUIRED');
  if(primaryRole(session.user.roles.map(({role})=>role.kind))!=='CUSTOMER')throw new HttpError(403,'CUSTOMER_ACCOUNT_REQUIRED');
  const user=await tx.user.findUniqueOrThrow({where:{id:userId},select});
  if(publicProfile(user).revision!==input.revision)throw new HttpError(409,'PROFILE_CHANGED');
  if(user.customer?.archivedAt)throw new HttpError(409,'CUSTOMER_ARCHIVED');
  if(!customerIdentityMatches({...user,email:publicProfile(user).email},input))throw new HttpError(403,'CONTACT_IMMUTABLE');
  await tx.user.update({where:{id:userId},data:{displayName:input.name}});
  const customer=await tx.customer.upsert({where:{userId},create:{userId,name:input.name,email:input.email||null,phone:input.phone},update:{name:input.name,email:input.email||null,phone:input.phone}});
  const address=user.customer?.addresses[0];
  if(address)await tx.customerAddress.update({where:{id:address.id},data:{address:input.address,...(input.address!==address.address?{latitude:null,longitude:null,consentAt:null}:{})}});
  else if(input.address)await tx.customerAddress.create({data:{customerId:customer.id,label:'Primary address',address:input.address}});
  await audit(tx,userId,'customer.profile.update','Customer',customer.id,{identityChanged:false});
  return publicProfile(await tx.user.findUniqueOrThrow({where:{id:userId},select}));
 });}catch(error){
  if(error instanceof Prisma.PrismaClientKnownRequestError&&error.code==='P2002')throw new HttpError(409,'CONTACT_UNAVAILABLE');
  throw error;
 }
}
