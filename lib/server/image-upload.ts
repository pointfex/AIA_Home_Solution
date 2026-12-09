import "server-only";
import {randomUUID} from 'node:crypto';
import {z,ZodError} from 'zod';
import {authorize,HttpError,requireOrigin,serializable,audit} from '@/lib/server/security';
import {prisma} from '@/lib/prisma';
import {assertPublicIdentitySafe} from '@/lib/server/identity-privacy';
import {sanitizeImage} from '@/lib/server/media-validation';
import {storageConfiguration,putObject,digest} from '@/lib/server/object-storage';

const imageUploadForm=z.object({
 file:z.instanceof(File),
 altEn:z.string().trim().min(1).max(500),
 altBn:z.string().max(500).default(''),
 visibility:z.enum(['PUBLIC','PRIVATE']).default('PRIVATE'),
}).strict();

export async function uploadImage(request:Request){
 const headers={'Cache-Control':'private, no-store'};
 try{
  requireOrigin(request,'multipart');
  const actor=await authorize('media.create',request.headers);storageConfiguration();
  await serializable(async tx=>{const key=`upload:${actor.id}`,now=BigInt(Date.now()),row=await tx.rateLimit.findUnique({where:{key}});if(row&&now-row.lastRequest<BigInt(900000)&&row.count>=10)throw new HttpError(429,'UPLOAD_LIMIT_REACHED');await tx.rateLimit.upsert({where:{key},create:{key,count:1,lastRequest:now},update:!row||now-row.lastRequest>=BigInt(900000)?{count:1,lastRequest:now}:{count:{increment:1}}});});
  const reader=request.body?.getReader();if(!reader)throw new HttpError(400,'FILE_REQUIRED');const chunks:Uint8Array[]=[];let size=0;try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>4*1024*1024){await reader.cancel();throw new HttpError(413,'UPLOAD_TOO_LARGE');}chunks.push(value);}}finally{reader.releaseLock();}
  const form=await new Request(request.url,{method:'POST',headers:{'Content-Type':request.headers.get('content-type')||''},body:Buffer.concat(chunks)}).formData();
  if(!(form.get('file') instanceof File))throw new HttpError(400,'FILE_REQUIRED');
  const {file,altEn,altBn,visibility}=imageUploadForm.parse(Object.fromEntries(form));
  if(visibility==='PUBLIC')await authorize('media.publish',request.headers);
  const alt={en:altEn,bn:altBn};
  await assertPublicIdentitySafe(prisma,alt);
  let image;try{image=await sanitizeImage(Buffer.from(await file.arrayBuffer()),file.type);}catch{throw new HttpError(422,'SAFE_JPEG_PNG_OR_WEBP_REQUIRED');}
  const key=`images/${randomUUID()}.webp`,bucket=await putObject(key,image.data,'image/webp');
  const asset=await serializable(async tx=>{const row=await tx.mediaAsset.create({data:{objectKey:key,bucket,visibility,status:'READY',mimeType:'image/webp',bytes:image.data.length,sha256:digest(image.data),alt,width:image.info.width,height:image.info.height}});await audit(tx,actor.id,'media.upload','MediaAsset',row.id,{visibility,sanitized:true});return row;});
  return Response.json({id:asset.id,url:`/api/media/${asset.id}`,visibility},{status:201,headers});
 }catch(error){return Response.json({error:error instanceof HttpError?error.code:error instanceof ZodError?'INVALID_INPUT':'STORAGE_UPLOAD_UNAVAILABLE'},{status:error instanceof HttpError?error.status:error instanceof ZodError?422:503,headers});}
}
