import "server-only";
import {createHmac} from "node:crypto";
import {isIP} from "node:net";
import {headers} from "next/headers";
import {Prisma} from "@prisma/client";
import {maxJsonBodyBytes} from "@/lib/business/validation";
import {prisma} from "@/lib/prisma";
import {allScopes,hasAccess,primaryRole,roleLabels,staffScopes,type AccessProfile} from "@/lib/business/access";
import {businessEnabled,authConfiguration} from "./config";
import {getAuth} from "./auth";
import {mfaProof} from "./mfa-policy";
export class HttpError extends Error {constructor(public status:number,public code:string){super(code);}}
export async function currentIdentity(requestHeaders?:Headers) {
  if(!businessEnabled())return null;
  const session=await getAuth().api.getSession({headers:requestHeaders||await headers(),query:{disableCookieCache:true}});
  if(!session)return null;
  const user=await prisma.user.findUnique({where:{id:session.user.id},select:{
    id:true,phone:true,disabledAt:true,twoFactorEnabled:true,
    twoFactors:{where:{verified:true},select:{id:true},take:1},
    accounts:{where:{providerId:"credential",password:{not:null}},select:{id:true},take:1},
    roles:{select:{role:{select:{kind:true}}}},
  }});
  if(!user||user.disabledAt)return null;
  const kind=primaryRole(user.roles.map(a=>a.role.kind));
  return {...user,kind,sessionId:session.session.id,enrolled:user.twoFactorEnabled&&user.twoFactors.length>0};
}
export async function workspaceIdentity(requestHeaders?:Headers) {
  const user=await currentIdentity(requestHeaders);
  if(!user?.phone)return null;
  if(user.kind==="SUPER_ADMIN"&&!await mfaProof(user.sessionId,user.id))return null;
  return user;
}
export async function principal(requestHeaders?:Headers):Promise<AccessProfile|null> {
  const user=await workspaceIdentity(requestHeaders);
  if(!user)return null;
  const {kind}=user;
  const allowed=kind==="STAFF"?staffScopes:kind==="CUSTOMER"?[]:
    allScopes.filter(scope=>kind==="SUPER_ADMIN"||!scope.startsWith("roles.")&&!scope.startsWith("audit."));
  return {id:user.id,kind,active:true,root:kind==="SUPER_ADMIN",customerOnly:kind==="CUSTOMER",roles:[roleLabels[kind]],allowed,denied:[],mfaEnrolled:user.enrolled};
}
export async function authorize(scope:string,requestHeaders?:Headers) {
  const user=await principal(requestHeaders);
  if(!user)throw new HttpError(401,"AUTHENTICATION_REQUIRED");
  if(!hasAccess(user,scope))throw new HttpError(403,"PERMISSION_DENIED");
  return user;
}
export function requireOrigin(request:Request, format:"json"|"multipart"="json") {
  if(request.headers.get("origin")!==authConfiguration().baseURL)throw new HttpError(403,"ORIGIN_REJECTED");
  const type=request.headers.get("content-type")?.split(";",1)[0].trim().toLowerCase();
  if(format==="multipart"&&type!=="multipart/form-data")throw new HttpError(415,"MULTIPART_REQUIRED");
  if(format==="json"&&type!=="application/json")throw new HttpError(415,"JSON_REQUIRED");
}
export async function jsonBody(request:Request) {
  if(Number(request.headers.get("content-length"))>maxJsonBodyBytes)throw new HttpError(413,"BODY_TOO_LARGE");
  const reader=request.body?.getReader();if(!reader)throw new HttpError(400,"INVALID_JSON");
  const chunks:Uint8Array[]=[];let bytes=0;
  try{for(;;){const {done,value}=await reader.read();if(done)break;bytes+=value.byteLength;if(bytes>maxJsonBodyBytes){await reader.cancel();throw new HttpError(413,"BODY_TOO_LARGE");}chunks.push(value);}}finally{reader.releaseLock();}
  const text=Buffer.concat(chunks).toString("utf8");
  try{return JSON.parse(text);}catch{throw new HttpError(400,"INVALID_JSON");}
}
export function trustedClientIp(request:Request) {
  const header=process.env.AIA_TRUSTED_IP_HEADER;
  if(!header)return "direct-client";
  const raw=request.headers.get(header)||"";
  return raw.split(",").map(part=>part.trim()).filter(Boolean).reverse().find(ip=>isIP(ip)>0)||"unknown";
}
export async function limitPublicRequest(request: Request, operation: string, max: number) {
  const client = createHmac("sha256", authConfiguration().secret).update(trustedClientIp(request)).digest("hex");
  await serializable(tx => enforceRateLimit(tx, `public:${operation}:${client}`, max, 15 * 60_000));
}
export async function enforceRateLimit(tx:Prisma.TransactionClient,key:string,max:number,windowMs:number,errorCode="TRY_AGAIN_LATER") {
  const now=BigInt(Date.now()),window=BigInt(windowMs),limit=await tx.rateLimit.findUnique({where:{key}});
  if(limit&&now-limit.lastRequest<window&&limit.count>=max)throw new HttpError(429,errorCode);
  await tx.rateLimit.upsert({where:{key},create:{key,count:1,lastRequest:now},update:!limit||now-limit.lastRequest>=window?{count:1,lastRequest:now}:{count:{increment:1}}});
}
export async function serializable<T>(work:(tx:Prisma.TransactionClient)=>Promise<T>) {
  for(let attempt=0;;attempt++)try{return await prisma.$transaction(work,{isolationLevel:Prisma.TransactionIsolationLevel.Serializable,timeout:15000});}catch(error){if(error instanceof Prisma.PrismaClientKnownRequestError&&(error.code==="P2034"||error.code==="P2010"&&error.meta?.code==="40001")&&attempt<2)continue;throw error;}
}
export async function audit(tx:Prisma.TransactionClient,actorId:string|null,action:string,entityType:string,entityId:string,metadata:Prisma.InputJsonValue={}) {
  return tx.auditLog.create({data:{actorId,action,entityType,entityId,metadata}});
}
