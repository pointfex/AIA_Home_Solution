// Use only after explicit approval of docs/bugfix/verification-plan.md.
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {randomBytes,randomUUID} from 'node:crypto';
import {spawn,spawnSync} from 'node:child_process';
import {setTimeout as delay} from 'node:timers/promises';
import {PrismaClient} from '@prisma/client';
import {hashPassword} from 'better-auth/crypto';
const container='aia-bugfix-qa',database='aia_bugfix_qa',port='55439',folder='.tmp/bugfix-qa',file=folder+'/target.json';
function docker(args){const result=spawnSync('docker',args,{encoding:'utf8'});assert.equal(result.status,0,'Docker operation failed: '+args[0]);return result.stdout.trim();}
function inspect(id){return JSON.parse(docker(['inspect',id]))[0];}
function verify(target){
 const row=inspect(target.containerId);
 assert.equal(row.Name,'/'+container);assert.equal(row.Id,target.containerId);assert.equal(row.Config.Labels['aia.bugfix.qa'],target.label);
 assert.equal(row.Config.Image,target.imageId);assert(row.HostConfig.Tmpfs['/var/lib/postgresql/data']);
 assert(!row.Mounts.some(m=>['bind','volume'].includes(m.Type)),'Existing or persistent mounts are forbidden');
 assert.deepEqual(row.HostConfig.PortBindings['5432/tcp'],[{HostIp:'127.0.0.1',HostPort:port}]);
 const url=new URL(target.env.DATABASE_URL);assert.equal(url.hostname,'127.0.0.1');assert.equal(url.port,port);assert.equal(url.pathname,'/'+database);
}
const mode=process.argv[2];
if(mode==='provision-approved-target'){
 assert(!existsSync(file),'A target is already recorded; never overwrite or silently reuse it.');
 assert.notEqual(spawnSync('docker',['container','inspect',container],{stdio:'ignore'}).status,0,'The named container already exists; stop and inspect it.');
 const imageId=docker(['image','inspect','postgres:16-alpine','--format','{{.Id}}']),label=randomUUID();
 await mkdir(folder,{recursive:true,mode:0o700});
 const password=randomBytes(24).toString('hex'),authSecret=randomBytes(32).toString('hex'),adminPassword=randomBytes(24).toString('base64url');
 await writeFile(folder+'/postgres.env',`POSTGRES_USER=postgres\nPOSTGRES_DB=${database}\nPOSTGRES_PASSWORD=${password}\n`,{mode:0o600});
 const containerId=docker(['create','--name',container,'--label','aia.bugfix.qa='+label,'--tmpfs','/var/lib/postgresql/data:rw,noexec,nosuid,size=512m','--publish',`127.0.0.1:${port}:5432`,'--env-file',folder+'/postgres.env',imageId]);
 const connection=`postgresql://postgres:${password}@127.0.0.1:${port}/${database}?schema=public`;
 const env={DATABASE_URL:connection,DIRECT_URL:connection,AIA_BUSINESS_ENABLED:'true',BETTER_AUTH_SECRET:authSecret,BETTER_AUTH_URL:'http://localhost:3011',AIA_MFA_ENABLED:'false',VERCEL:'',VERCEL_ENV:'development',GOOGLE_CLIENT_ID:'',GOOGLE_CLIENT_SECRET:'',AIA_EMAIL_SENDING_ENABLED:'false',AIA_EMAIL_PROVIDER_VERIFIED:'false',AIA_STORAGE_DRIVER:'local',AIA_STORAGE_PRIVATE_VERIFIED:'false',AIA_S3_ACCESS_KEY_ID:'',AIA_S3_SECRET_ACCESS_KEY:'',AIA_S3_ENDPOINT:'',AIA_S3_BUCKET:'',AIA_PDF_BROWSER_WS:'',AIA_PDF_BROWSER_TOKEN:''};
 const target={container,containerId,database,port,imageId,label,env,admin:{email:'bugfix-admin@example.invalid',password:adminPassword},createdAt:new Date().toISOString()};
 await writeFile(file,JSON.stringify(target,null,2),{mode:0o600});verify(target);docker(['start',containerId]);
 let ready=false;for(let i=0;i<100;i++){if(spawnSync('docker',['exec',containerId,'pg_isready','-h','127.0.0.1','-U','postgres','-d',database],{stdio:'ignore'}).status===0){ready=true;break;}await delay(300);}
 assert(ready,'The new isolated database did not become ready. It is retained for inspection.');
 const migration=spawnSync(process.execPath,['node_modules/prisma/build/index.js','migrate','deploy'],{env:{...process.env,...env},encoding:'utf8'});
 if(migration.status!==0){await writeFile(folder+'/migration.log',(migration.stdout+'\n'+migration.stderr).replaceAll(password,'[redacted]'),{mode:0o600});throw Error('Migration failed on the new isolated target. Inspect the ignored migration log.');}
 const db=new PrismaClient({datasourceUrl:connection,log:[]});
 try{
  const role=await db.role.create({data:{name:'Isolated bugfix Admin',kind:'ADMIN'}});
  const user=await db.user.create({data:{email:target.admin.email,emailVerified:true,phone:'+8801300000001',displayName:'Isolated bugfix Admin',roles:{create:{roleId:role.id}}}});
  await db.account.create({data:{providerId:'credential',accountId:user.id,userId:user.id,password:await hashPassword(adminPassword)}});
  target.admin.id=user.id;await writeFile(file,JSON.stringify(target,null,2),{mode:0o600});
 }finally{await db.$disconnect();}
 console.log(JSON.stringify({container,database,loopbackPort:port,migrationsApplied:true,syntheticAdminCreated:true,credentialsPrinted:false,remoteDatabaseTouched:false}));
}else if(mode==='run-app'){
 const target=JSON.parse(await readFile(file,'utf8'));verify(target);
 const child=spawn(process.execPath,['node_modules/next/dist/bin/next','start','--hostname','127.0.0.1','--port','3011'],{env:{...process.env,...target.env},stdio:'inherit'});
 process.on('SIGINT',()=>child.kill('SIGINT'));process.on('SIGTERM',()=>child.kill('SIGTERM'));child.on('exit',code=>{process.exitCode=code??1;});
}else{
 console.log(JSON.stringify({container,database,loopbackPort:port,requiresExplicitUserApproval:true,plan:'docs/bugfix/verification-plan.md',actions:['provision-approved-target','run-app'],actionTaken:false}));
}
