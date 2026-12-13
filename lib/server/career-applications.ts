import 'server-only';
import {createHash,createHmac,randomUUID,randomBytes} from 'node:crypto';
import {z} from 'zod';
import {authConfiguration} from './config';
import {serializable,audit,HttpError,trustedClientIp,enforceRateLimit} from './security';
import {jobPublicSchema} from '@/lib/business/validation';
import {isJobAcceptingApplications} from '@/lib/careers-schedule';
const validName=z.string().trim().min(2).max(160).regex(/^(?=.*\p{L}[\p{L}\s.'-]*$)[\p{L}\s.'-]{2,160}$/u,'INVALID_NAME');
const validPhone=z.string().trim().min(7).max(40).regex(/^\+?[\d\s()-]{7,40}$/,'INVALID_PHONE').refine(value=>{
 const digits=value.replace(/\D/g,'');
 return digits.length>=8&&digits.length<=15;
},'INVALID_PHONE');
export const applicationInput=z.object({jobSlug:z.string().min(1).max(160),name:validName,email:z.email().max(254),phone:validPhone,experience:z.string().trim().max(12000).optional().default(''),consent:z.literal(true),website:z.literal('').optional(),resumeUpload:z.boolean().optional(),idempotencyKey:z.uuid()}).strict();
export async function submitApplication(request:Request,raw:unknown){
 const input=applicationInput.parse(raw),hash=createHash('sha256').update(JSON.stringify(input)).digest('hex');
 const client=trustedClientIp(request);
 const key='career:'+createHmac('sha256',authConfiguration().secret).update(client).digest('hex');
 return serializable(async tx=>{
  const receipt=async (row:{id:string;reference:string;resumeAssetId:string|null})=>{if(!input.resumeUpload)return {reference:row.reference};if(row.resumeAssetId)return {reference:row.reference,resumeUploaded:true};const token=randomBytes(32).toString('base64url');await tx.careerApplication.update({where:{id:row.id},data:{resumeUploadHash:createHash('sha256').update(token).digest('hex'),resumeUploadExpiresAt:new Date(Date.now()+600000)}});return {reference:row.reference,uploadToken:token};};
  const previous=await tx.careerApplication.findUnique({where:{idempotencyKey:input.idempotencyKey}});if(previous){if(previous.requestHash!==hash)throw new HttpError(409,'IDEMPOTENCY_CONFLICT');return receipt(previous);}
  const entry=await tx.contentEntry.findUnique({where:{kind_slug:{kind:'CAREER',slug:input.jobSlug}},include:{translations:{where:{locale:'en'}}}});
  const body=entry?.translations[0]?.body as {job?:unknown}|undefined,job=jobPublicSchema.safeParse(body?.job);
  if(!entry||entry.status!=='PUBLISHED'||!job.success||!isJobAcceptingApplications(job.data))throw new HttpError(422,'APPLICATIONS_CLOSED');
  await enforceRateLimit(tx,key,5,15*60000,'APPLICATION_LIMIT_REACHED');
  const row=await tx.careerApplication.create({data:{reference:'APP-'+randomUUID().slice(0,18).toUpperCase(),idempotencyKey:input.idempotencyKey,requestHash:hash,jobId:entry.id,jobSnapshot:{slug:job.data.slug,title:job.data.title},name:input.name,email:input.email,phone:input.phone,experience:input.experience,consentAt:new Date()}});
  await audit(tx,null,'application.submit','CareerApplication',row.id,{jobId:entry.id});return receipt(row);
 });
}
