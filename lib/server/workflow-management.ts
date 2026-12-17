import 'server-only';
import {z} from 'zod';
import {hasAccess,type AccessProfile} from '@/lib/business/access';
import {audit,HttpError,serializable} from './security';
export const applicationStates=['RECEIVED','REVIEWING','SHORTLISTED','INTERVIEW','HIRED','REJECTED','WITHDRAWN'] as const;
export async function updateApplication(actor:AccessProfile,id:string,raw:unknown){
 if(!hasAccess(actor,'applications.update'))throw new HttpError(403,'PERMISSION_DENIED');
 const input=z.object({revision:z.number().int().positive(),state:z.enum(applicationStates),note:z.string().trim().min(1).max(4000)}).strict().parse(raw);
 return serializable(async tx=>{const old=await tx.careerApplication.findUnique({where:{id}});if(!old)throw new HttpError(404,'APPLICATION_NOT_FOUND');if(old.revision!==input.revision)throw new HttpError(409,'STALE_REVISION');const row=await tx.careerApplication.update({where:{id},data:{state:input.state,revision:{increment:1}}});await audit(tx,actor.id,'application.review','CareerApplication',id,{from:old.state,to:row.state,note:input.note});return row;});
}
