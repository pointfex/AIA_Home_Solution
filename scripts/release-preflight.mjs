// Read-only: reports missing settings without printing secrets or changing targets.
import {existsSync,readFileSync} from 'node:fs';
import {parseEnv} from 'node:util';
const args=process.argv.slice(2);
if(args.length){
 if(args.length!==2||args[0]!=='--env-file')throw Error('Usage: node scripts/release-preflight.mjs [--env-file PRIVATE_ENV_FILE]');
 Object.assign(process.env,parseEnv(readFileSync(args[1],'utf8')));
}else for(const file of ['.env','.env.local'])if(existsSync(file))process.loadEnvFile(file);
const failures=[],warnings=[];
function requireValue(key){if(!process.env[key])failures.push(key+' missing');}
for(const key of ['DATABASE_URL','DIRECT_URL','BETTER_AUTH_URL','BETTER_AUTH_SECRET','AIA_S3_BUCKET','AIA_S3_ACCESS_KEY_ID','AIA_S3_SECRET_ACCESS_KEY','AIA_PDF_BROWSER_WS'])requireValue(key);
for(const key of ['DATABASE_URL','DIRECT_URL']){try{const url=new URL(process.env[key]);if(['localhost','127.0.0.1','[::1]'].includes(url.hostname))failures.push(key+' points to local development');if(!['require','verify-full','verify-ca'].includes(url.searchParams.get('sslmode')))failures.push(key+' requires reviewed TLS configuration');}catch{failures.push(key+' invalid');}}
try{if(new URL(process.env.BETTER_AUTH_URL).protocol!=='https:')failures.push('HTTPS authentication origin missing');}catch{failures.push('Authentication origin invalid');}
for(const key of ['AIA_BUSINESS_ENABLED','AIA_MFA_ENABLED','AIA_PRODUCTION_AUTH_VERIFIED','AIA_STORAGE_PRIVATE_VERIFIED'])if(process.env[key]!=='true')failures.push(key+' not verified/enabled');
try{const url=new URL(process.env.AIA_PDF_BROWSER_WS);if(url.protocol!=='wss:'||url.username||url.password||url.hash)failures.push('PDF browser must use a credential-free WSS URL');if(url.hostname==='api.cloudflare.com'){if(!/^\/client\/v4\/accounts\/[a-f0-9]{32}\/browser-run\/devtools\/browser$/.test(url.pathname))failures.push('Cloudflare PDF browser endpoint invalid');requireValue('AIA_PDF_BROWSER_TOKEN');}else if(process.env.AIA_PDF_BROWSER_TOKEN)failures.push('PDF browser token requires the Cloudflare Browser Run endpoint');}catch{failures.push('PDF browser endpoint invalid');}
if((process.env.BETTER_AUTH_SECRET||'').length<32)failures.push('Authentication secret too short');
if(process.env.AIA_STORAGE_DRIVER!=='s3')failures.push('Production storage must use s3');
if(process.env.AIA_S3_ENDPOINT){try{if(new URL(process.env.AIA_S3_ENDPOINT).protocol!=='https:')failures.push('S3 endpoint must use HTTPS');}catch{failures.push('S3 endpoint invalid');}}
if(existsSync('.vercel/project.json')){
 try{const project=JSON.parse(readFileSync('.vercel/project.json','utf8'));if(!project.projectId||!project.orgId||project.projectName&&project.projectName!=='aia-home-solution-bd')failures.push('Vercel link must identify the existing aia-home-solution-bd project');}catch{failures.push('Vercel project link invalid');}
}else warnings.push('CLI checkout not linked; confirm existing aia-home-solution-bd project in Vercel before deployment. Git-connected deployment does not require a local link.');
if(process.env.AIA_EMAIL_SENDING_ENABLED==='true')failures.push('Keep actual email sending disabled until separate provider verification and owner approval');
warnings.push('Configuration checks do not verify remote connectivity, private bucket policies, database contents, backup restore, or actual Root login.');
console.log(JSON.stringify({ready:failures.length===0,blockers:failures,warnings,readOnly:true,runtimeVerificationRequired:true,ownerMfaRotationStillRequiresPersonalVerification:true},null,2));if(failures.length)process.exitCode=1;
