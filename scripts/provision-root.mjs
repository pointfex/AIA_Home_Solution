// Explicit operator command; never called by builds, migrations or public APIs.
import {PrismaClient} from "@prisma/client";
import {loadEnvFile} from "node:process";
import {existsSync,mkdirSync,writeFileSync} from "node:fs";
import {randomBytes,createHash} from "node:crypto";
import {internalEmailSuffix,normalizePhone} from "../lib/business/auth-identity.mjs";

for(const file of [".env",".env.local"])if(existsSync(file))loadEnvFile(file);
const email=process.env.SUPER_ADMIN_EMAIL?.trim().toLowerCase();
const phone=normalizePhone(process.env.SUPER_ADMIN_PHONE);
if(!email||email.length>254||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||email.endsWith(internalEmailSuffix)||!phone){
  throw Error("Configure a valid SUPER_ADMIN_EMAIL and SUPER_ADMIN_PHONE.");
}
if(process.env.AIA_BUSINESS_ENABLED!=="true"||!process.env.BETTER_AUTH_URL)throw Error("Configure the approved database and authentication first.");
const origin=new URL(process.env.BETTER_AUTH_URL);
if(origin.protocol!=="https:"&&!(origin.protocol==="http:"&&["localhost","127.0.0.1","[::1]"].includes(origin.hostname)))throw Error("Use HTTPS for the onboarding URL.");

const prisma=new PrismaClient();
const token=randomBytes(32).toString("base64url");
try{
  const result=await prisma.$transaction(async tx=>{
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(32751, 1)`;
    const roots=await tx.user.findMany({where:{roles:{some:{role:{kind:"SUPER_ADMIN"}}}},include:{accounts:{where:{providerId:"credential"}}}});
    const existing=roots.find(user=>user.email===email);
    if(roots.length&&!existing)throw Error("A Super Admin exists with a different email. Review configuration.");
    if(existing&&(existing.disabledAt||existing.phone&&existing.phone!==phone))throw Error("The existing Super Admin does not match the active bootstrap identity.");
    if(existing){
      await tx.user.update({where:{id:existing.id},data:{phone,isProtectedRoot:true}});
      if(existing.accounts.length)return null;
    }else{
      if(await tx.user.count({where:{OR:[{email},{phone}]}}))throw Error("Bootstrap identity already belongs to another account.");
      const role=await tx.role.upsert({where:{name:"Root Admin"},create:{name:"Root Admin",kind:"SUPER_ADMIN"},update:{}});
      if(role.kind!=="SUPER_ADMIN")throw Error("Super Admin role name collision.");
      const user=await tx.user.create({data:{email,phone,displayName:"Super Admin",roles:{create:{roleId:role.id}}}});
      await tx.user.update({where:{id:user.id},data:{isProtectedRoot:true}});
    }
    const now=new Date();
    if(await tx.staffInvitation.count({where:{rootBootstrap:true,email,phone,consumedAt:null,expiresAt:{gt:now}}}))return null;
    await tx.staffInvitation.updateMany({where:{rootBootstrap:true,consumedAt:null},data:{consumedAt:now}});
    const row=await tx.staffInvitation.create({data:{email,phone,tokenHash:createHash("sha256").update(token).digest("hex"),
      purpose:"INVITE",rootBootstrap:true,expiresAt:new Date(now.getTime()+30*60*1000),
    }});
    await tx.auditLog.create({data:{action:"root.onboarding.prepared",entityType:"StaffInvitation",entityId:row.id,metadata:{operatorCommand:true}}});
    return row;
  });
  if(result){
    const file=`.onboarding/root-${result.id}.txt`;
    try{
      mkdirSync(".onboarding",{recursive:true,mode:0o700});
      writeFileSync(file,`${origin.origin}/en/onboarding#token=${token}\nExpires: ${result.expiresAt.toISOString()}\n`,{flag:"wx",mode:0o600});
    }catch(error){
      await prisma.staffInvitation.update({where:{id:result.id},data:{consumedAt:new Date()}});
      throw error;
    }
    console.log(`Private single-use onboarding link written to ${file}.`);
  }else{
    console.log("Super Admin already provisioned or has an active onboarding link.");
  }
}finally{
  await prisma.$disconnect();
}
