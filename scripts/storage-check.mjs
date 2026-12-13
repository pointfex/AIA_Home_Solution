// Read-only by default. --write-probe retains one tiny immutable image in the bucket.
import {existsSync,readFileSync} from 'node:fs';
import {parseEnv} from 'node:util';
import {randomUUID} from 'node:crypto';
import {HeadBucketCommand,HeadObjectCommand} from '@aws-sdk/client-s3';
import sharp from 'sharp';
import {storageConfiguration,createS3Client,storageRequestSignal,putObject,getObject,digest} from '../lib/server/object-storage.ts';

for(const file of ['.env.local','.env'])if(existsSync(file))for(const [key,value] of Object.entries(parseEnv(readFileSync(file,'utf8'))))if(process.env[key]===undefined)process.env[key]=value;
const args=process.argv.slice(2);
if(args.length&&!(args.length===1&&args[0]==='--write-probe'))throw Error('Usage: pnpm storage:check [--write-probe]');
try{
 const config=storageConfiguration();
 if(config.driver!=='s3')throw Error('S3_STORAGE_REQUIRED');
 const client=createS3Client(config);
 try{
  await client.send(new HeadBucketCommand({Bucket:config.bucket}),{abortSignal:storageRequestSignal()});
  const result={configuration:true,bucketReachable:true,writeProbe:false};
  if(args.length){
   const bytes=await sharp({create:{width:8,height:8,channels:3,background:'#204b35'}}).webp().toBuffer();
   const key=`images/${randomUUID()}.webp`,bucket=await putObject(key,bytes,'image/webp');
   if(digest(await getObject(key,bucket))!==digest(bytes))throw Error('PROBE_INTEGRITY_FAILED');
   const metadata=await client.send(new HeadObjectCommand({Bucket:config.bucket,Key:key}),{abortSignal:storageRequestSignal()});
   if(metadata.CacheControl!=='private, no-store'||metadata.ContentType!=='image/webp')throw Error('PROBE_METADATA_FAILED');
   let protectedWrite=false;
   try{await putObject(key,bytes,'image/webp');}catch(error){if(error.$metadata?.httpStatusCode===412)protectedWrite=true;else throw error;}
   if(!protectedWrite)throw Error('PROBE_OVERWRITE_NOT_REJECTED');
   result.writeProbe=true;result.integrity=true;result.overwriteRejected=true;result.privateMetadata=true;
  }
  console.log(JSON.stringify(result));
 }finally{client.destroy();}
}catch(error){
 // SDK errors may include infrastructure details; never dump the error or environment.
 console.error(JSON.stringify({storageReady:false,error:/^[A-Z_]+$/.test(error.message)?error.message:'STORAGE_CHECK_FAILED',status:error.$metadata?.httpStatusCode}));process.exitCode=1;
}
