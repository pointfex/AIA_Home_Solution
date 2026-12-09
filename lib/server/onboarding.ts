import "server-only";
import {createHash,randomBytes} from "node:crypto";
import {z} from "zod";
import type {Prisma} from "@prisma/client";
import {normalizePhone} from "@/lib/business/auth-identity.mjs";
import {primaryRole,type AccessProfile} from "@/lib/business/access";
import {prisma} from "@/lib/prisma";
import {hashPassword} from "./auth-password";
import {serializable,audit,HttpError} from "./security";

const tokenHash=(token:string)=>createHash("sha256").update(token).digest("hex");

export async function inviteStaff(tx:Prisma.TransactionClient,actor:AccessProfile,raw:unknown) {
  const input=z.object({purpose:z.literal("RESET"),userId:z.string().min(1).max(128)}).strict().parse(raw);
  if(actor.kind!=="SUPER_ADMIN"&&actor.kind!=="ADMIN")throw new HttpError(403,"PERMISSION_DENIED");

  const user=await tx.user.findUnique({where:{id:input.userId},include:{roles:{include:{role:true}}}});
  if(!user)throw new HttpError(404,"USER_NOT_FOUND");
  const role=primaryRole(user.roles.map(({role})=>role.kind));
  if(user.isProtectedRoot||role==="SUPER_ADMIN"||actor.kind==="ADMIN"&&role!=="STAFF"){
    throw new HttpError(403,"PASSWORD_RESET_FORBIDDEN");
  }
  if(user.disabledAt)throw new HttpError(409,"ACCOUNT_SUSPENDED");
  const {email,phone,id:targetId}=user;

  const token=randomBytes(32).toString("base64url");
  await tx.staffInvitation.updateMany({where:{rootBootstrap:false,consumedAt:null,OR:[{email},...(phone?[{phone}]:[])]},data:{consumedAt:new Date()}});
  const row=await tx.staffInvitation.create({data:{email,phone,tokenHash:tokenHash(token),purpose:input.purpose,
    expiresAt:new Date(Date.now()+60*60*1000),createdById:actor.id,
  }});
  await audit(tx,actor.id,"staff.invite.create","User",targetId,{purpose:input.purpose});
  return {token,expiresAt:row.expiresAt};
}

export async function acceptInvitation(raw:unknown) {
  const input=z.object({
    token:z.string().min(40).max(100),name:z.string().trim().min(2).max(120),
    password:z.string().min(12).max(128),phone:z.string().max(40).optional(),
  }).strict().parse(raw);
  const hash=tokenHash(input.token);
  const candidate=await prisma.staffInvitation.findUnique({where:{tokenHash:hash}});
  if(!candidate||candidate.consumedAt||candidate.expiresAt<=new Date()||(!candidate.rootBootstrap&&candidate.purpose!=="RESET")){
    throw new HttpError(410,"INVITATION_EXPIRED_OR_USED");
  }
  if(candidate.rootBootstrap&&input.password.length<16)throw new HttpError(422,"STRONGER_PASSWORD_REQUIRED");
  const password=await hashPassword(input.password);
  return serializable(async tx=>{
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(32751, 1)`;
    const invitation=await tx.staffInvitation.findUnique({where:{tokenHash:hash},include:{roles:{include:{role:true}}}});
    if(!invitation||invitation.consumedAt||invitation.expiresAt<=new Date()||(!invitation.rootBootstrap&&invitation.purpose!=="RESET")){
      throw new HttpError(410,"INVITATION_EXPIRED_OR_USED");
    }
    const old=await tx.user.findUnique({where:{email:invitation.email},include:{roles:{include:{role:true}},accounts:{where:{providerId:"credential"}}}});
    const root=old?.isProtectedRoot&&old.roles.some(assignment=>assignment.role.kind==="SUPER_ADMIN");
    if(invitation.rootBootstrap){
      if(!old||!root||old.phone!==invitation.phone||old.accounts.length)throw new HttpError(409,"ROOT_BOOTSTRAP_UNAVAILABLE");
    }else{
      if(root||old?.roles.some(assignment=>assignment.role.kind==="SUPER_ADMIN")||invitation.roles.some(assignment=>assignment.role.kind==="SUPER_ADMIN"))throw new HttpError(403,"ROOT_PROVISIONING_REQUIRED");
      if(!old)throw new HttpError(404,"ACCOUNT_NOT_FOUND");
      if(invitation.createdById){
        const issuer=await tx.user.findUnique({where:{id:invitation.createdById},include:{roles:{include:{role:true}}}});
        const issuerRole=primaryRole(issuer?.roles.map(({role})=>role.kind)??[]);
        const staffOnly=primaryRole(old.roles.map(({role})=>role.kind))==="STAFF";
        if(!issuer||issuer.disabledAt||(issuerRole!=="SUPER_ADMIN"&&!(issuerRole==="ADMIN"&&staffOnly))){
          throw new HttpError(410,"INVITATION_EXPIRED_OR_USED");
        }
      }
    }
    if(old?.disabledAt)throw new HttpError(403,"ACCOUNT_SUSPENDED");
    const phone=old.phone??invitation.phone??normalizePhone(input.phone);
    if(!phone)throw new HttpError(422,"PHONE_REQUIRED");
    const user=await tx.user.update({where:{id:old.id},data:{phone,...(invitation.rootBootstrap?{displayName:input.name}:{})}});
    await tx.account.upsert({where:{providerId_accountId:{providerId:"credential",accountId:user.id}},create:{providerId:"credential",accountId:user.id,userId:user.id,password},update:{password}});
    await tx.session.deleteMany({where:{userId:user.id}});
    await tx.staffInvitation.update({where:{id:invitation.id},data:{consumedAt:new Date()}});
    await audit(tx,invitation.createdById,"staff.onboarding.complete","User",user.id,{invitationId:invitation.id,purpose:invitation.purpose,rootBootstrap:invitation.rootBootstrap});
    return {completed:true};
  });
}
