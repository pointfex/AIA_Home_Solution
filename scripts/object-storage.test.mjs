import assert from 'node:assert/strict';
import {test} from 'node:test';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {storageConfiguration,createS3Client,putObject,getObject,digest} from '../lib/server/object-storage.ts';

function mockEnvironment(t){const original={...process.env};t.after(()=>{process.env=original;});return (key,value)=>{process.env[key]=value;};}

test('Storage fails closed for missing verification, unsafe endpoints, and invalid buckets',t=>{
 const setEnv=mockEnvironment(t);
 for(const [key,value] of Object.entries({AIA_STORAGE_DRIVER:'s3',AIA_STORAGE_PRIVATE_VERIFIED:'true',AIA_S3_BUCKET:'test-private',AIA_S3_ENDPOINT:'https://example.r2.cloudflarestorage.com',AIA_S3_ACCESS_KEY_ID:'test',AIA_S3_SECRET_ACCESS_KEY:'test'}))setEnv(key,value);
 assert.equal(storageConfiguration().driver,'s3');
 setEnv('AIA_STORAGE_PRIVATE_VERIFIED','false');assert.throws(storageConfiguration,/PRIVATE_STORAGE_NOT_CONFIGURED/);
 setEnv('AIA_STORAGE_PRIVATE_VERIFIED','true');
 for(const endpoint of ['http://example.test','https://user:pass@example.test','https://example.test/path','https://example.test?token=secret','https://example.test#fragment','https://public-bucket.r2.dev']){
  setEnv('AIA_S3_ENDPOINT',endpoint);assert.throws(storageConfiguration);
 }
 setEnv('AIA_S3_ENDPOINT','https://example.r2.cloudflarestorage.com');
 for(const bucket of ['../private','private/other','UPPERCASE','127.0.0.1','invalid..bucket']){
  setEnv('AIA_S3_BUCKET',bucket);assert.throws(storageConfiguration,/INVALID_STORAGE_BUCKET/);
 }
});

test('An optional blank endpoint uses the SDK default and ignores AWS endpoint overrides',t=>{
 const setEnv=mockEnvironment(t);
 for(const [key,value] of Object.entries({AIA_STORAGE_DRIVER:'s3',AIA_STORAGE_PRIVATE_VERIFIED:'true',AIA_S3_BUCKET:'test-private',AIA_S3_ENDPOINT:'',AIA_S3_ACCESS_KEY_ID:'test',AIA_S3_SECRET_ACCESS_KEY:'test',AWS_ENDPOINT_URL_S3:'https://unapproved.example.test'}))setEnv(key,value);
 const config=storageConfiguration();
 assert.equal(config.endpoint,undefined);
 const client=createS3Client(config);
 t.after(()=>client.destroy());
 assert.equal(client.config.endpoint,undefined);
 assert.equal(client.config.ignoreConfiguredEndpointUrls,true);
});

test('Local storage preserves bytes, rejects overwrite, traversal, bucket changes, and remote use',async t=>{
 const setEnv=mockEnvironment(t);
 const cwd=process.cwd(),dir=await mkdtemp(path.join(tmpdir(),'aia-storage-'));
 for(const [key,value] of Object.entries({AIA_STORAGE_DRIVER:'local',BETTER_AUTH_URL:'http://localhost:3000',DATABASE_URL:'postgresql://test@127.0.0.1/test'}))setEnv(key,value);
 setEnv('VERCEL','');
 process.chdir(dir);
 try{
  const bytes=Buffer.from('private fixture'),key='images/1234-abcd.webp';
  const bucket=await putObject(key,bytes,'image/webp');
  assert.equal(digest(await getObject(key,bucket)),digest(bytes));
  assert.deepEqual(await readFile(path.join(dir,'.media/objects',key)),bytes);
  await assert.rejects(putObject(key,bytes,'image/webp'),{code:'EEXIST'});
  await assert.rejects(getObject(key,'another-bucket'),/STORAGE_BUCKET_CHANGED/);
  for(const invalid of ['images/../../secret.txt','images/1234.svg','other/1234.webp'])await assert.rejects(putObject(invalid,bytes,'image/webp'),/INVALID_OBJECT_KEY/);
  setEnv('DATABASE_URL','postgresql://test@remote.invalid/test');assert.throws(storageConfiguration,/LOCAL_STORAGE_FORBIDDEN/);
  setEnv('DATABASE_URL','postgresql://test@127.0.0.1/test');setEnv('VERCEL','1');assert.throws(storageConfiguration,/LOCAL_STORAGE_FORBIDDEN/);
 }finally{process.chdir(cwd);await rm(dir,{recursive:true,force:true});}
});
