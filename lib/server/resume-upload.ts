import 'server-only';
import {randomUUID,createHash} from 'node:crypto';
import {prisma} from '@/lib/prisma';
import {audit,enforceRateLimit,HttpError,limitPublicRequest,requireOrigin,serializable} from './security';
import {putObject,digest,storageConfiguration} from './object-storage';

const MAX_CV_BYTES=2*1024*1024;

export async function uploadResume(request:Request){
 requireOrigin(request,'multipart');
 await limitPublicRequest(request,'resume-upload',20);
 const token=request.headers.get('authorization')?.replace(/^Bearer /,'')||'';if(!/^[A-Za-z0-9_-]{43}$/.test(token))throw new HttpError(403,'UPLOAD_CAPABILITY_REQUIRED');
 const hash=createHash('sha256').update(token).digest('hex'),app=await prisma.careerApplication.findUnique({where:{resumeUploadHash:hash}});if(!app||app.resumeAssetId||!app.resumeUploadExpiresAt||app.resumeUploadExpiresAt<new Date())throw new HttpError(403,'UPLOAD_CAPABILITY_EXPIRED_OR_USED');storageConfiguration();
 await serializable(tx=>enforceRateLimit(tx,'resume:'+hash,5,15*60_000,'UPLOAD_LIMIT_REACHED'));
 const reader=request.body?.getReader();if(!reader)throw new HttpError(400,'FILE_REQUIRED');const chunks:Uint8Array[]=[];let length=0;try{for(;;){const {value,done}=await reader.read();if(done)break;length+=value.length;if(length>MAX_CV_BYTES+512*1024){await reader.cancel();throw new HttpError(413,'UPLOAD_TOO_LARGE');}chunks.push(value);}}finally{reader.releaseLock();}
 const form=await new Request(request.url,{method:'POST',headers:{'Content-Type':request.headers.get('content-type')||''},body:Buffer.concat(chunks)}).formData().catch(()=>{
  throw new HttpError(400,'INVALID_MULTIPART_BODY');
 });
 const files=form.getAll('file');
 if(files.length!==1||[...form.keys()].some(key=>key!=='file'))throw new HttpError(422,'RESUME_FILE_REQUIRED');
 const [file]=files;
 if(!(file instanceof File)||!file.size)throw new HttpError(422,'RESUME_FILE_REQUIRED');
 if(file.size>MAX_CV_BYTES)throw new HttpError(413,'UPLOAD_TOO_LARGE');
 const bytes=Buffer.from(await file.arrayBuffer());
 const isPdf=file.type==='application/pdf'&&file.name.toLowerCase().endsWith('.pdf')&&bytes.subarray(0,5).toString()==='%PDF-'&&/%%EOF[\t\n\f\r ]*$/.test(bytes.subarray(-4096).toString('latin1'));
 if(!isPdf)throw new HttpError(422,'PDF_RESUME_REQUIRED');
 const mime='application/pdf',extension='pdf',status='QUARANTINED' as const;
 const objectKey='resumes/'+randomUUID()+'.'+extension,bucket=await putObject(objectKey,bytes,mime);
 await serializable(async tx=>{const current=await tx.careerApplication.findUnique({where:{id:app.id}});if(!current||current.resumeAssetId||current.resumeUploadHash!==hash||!current.resumeUploadExpiresAt||current.resumeUploadExpiresAt<new Date())throw new HttpError(409,'UPLOAD_ALREADY_USED');const asset=await tx.mediaAsset.create({data:{objectKey,bucket,mimeType:mime,status,visibility:'PRIVATE',bytes:bytes.length,sha256:digest(bytes),alt:{en:'Private recruitment resume',scan:'PENDING'}}});await tx.careerApplication.update({where:{id:app.id},data:{resumeAssetId:asset.id,resumeUploadHash:null,resumeUploadExpiresAt:null,revision:{increment:1}}});await audit(tx,null,'application.resume.upload','CareerApplication',app.id,{assetId:asset.id,status});});
 return {saved:true,status};
}
