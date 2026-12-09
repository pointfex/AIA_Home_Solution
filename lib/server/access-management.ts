import "server-only";
import type {Prisma} from "@prisma/client";
import {z} from "zod";
import {canManageUser,primaryRole,requiresMfa,roleLabels,type AccessProfile} from "@/lib/business/access";
import {accountStatus} from "@/lib/business/administration";
import {HttpError,audit} from "./security";

const userId=z.string().min(1).max(128);
const accessInput=z.union([
  z.object({userId,role:z.enum(["ADMIN","STAFF","CUSTOMER"]),active:z.boolean().optional()}).strict(),
  z.object({userId,status:z.enum(["active","suspended","deactivated"])}).strict(),
]);

export async function updateAccess(tx:Prisma.TransactionClient,actor:AccessProfile,raw:unknown) {
  const input=accessInput.parse(raw);
  const user=await tx.user.findUnique({where:{id:input.userId},include:{roles:{include:{role:true}}}});
  if(!user)throw new HttpError(404,"USER_NOT_FOUND");
  const before={role:primaryRole(user.roles.map(({role})=>role.kind)),status:accountStatus(user)};
  const nextRole="role" in input?input.role:before.role;
  const nextStatus="status" in input?input.status:input.active===undefined?before.status:input.active?"active":"deactivated";
  if(!actor.kind||!canManageUser(actor.kind,before.role,nextRole,user.isProtectedRoot)||
    actor.kind==="ADMIN"&&before.role==="CUSTOMER"&&before.status!==nextStatus){
    throw new HttpError(403,"USER_CHANGE_FORBIDDEN");
  }
  if(before.role===nextRole&&before.status===nextStatus)throw new HttpError(409,"USER_ACCESS_UNCHANGED");
  if(!user.phone&&nextRole!=="CUSTOMER"&&nextStatus==="active")throw new HttpError(409,"PHONE_REQUIRED");

  if(before.role!==nextRole){
    const role=await tx.role.upsert({
      where:{name:roleLabels[nextRole]},create:{name:roleLabels[nextRole],kind:nextRole},update:{},
    });
    if(role.kind!==nextRole)throw new HttpError(409,"ROLE_NAME_COLLISION");
    await tx.roleAssignment.deleteMany({where:{userId:user.id}});
    await tx.roleAssignment.create({data:{userId:user.id,roleId:role.id}});
    await tx.userPermission.deleteMany({where:{userId:user.id}});
  }
  const now=new Date();
  const mfaExempt=!requiresMfa(nextRole);
  await tx.user.update({where:{id:user.id},data:{
    disabledAt:nextStatus==="active"?null:user.disabledAt??now,
    suspendedAt:nextStatus==="suspended"?user.suspendedAt??now:null,
    ...(mfaExempt?{twoFactorEnabled:false}:{}),
  }});
  if(mfaExempt)await tx.twoFactor.updateMany({where:{userId:user.id},data:{verified:false}});
  await tx.staffInvitation.updateMany({where:{email:user.email,purpose:"RESET",consumedAt:null},data:{consumedAt:now}});
  await tx.session.deleteMany({where:{userId:user.id}});
  await tx.verification.deleteMany({where:{value:user.id,OR:[{identifier:{startsWith:"aia-mfa:"}},{identifier:{startsWith:"aia-sensitive:"}}]}});
  await audit(tx,actor.id,"user.access.update","User",user.id,{
    before,after:{role:nextRole,status:nextStatus},sessionsRevoked:true,
  });
  return {id:user.id,sessionsRevoked:true};
}
