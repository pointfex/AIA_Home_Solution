import "server-only";
export function businessEnabled() { return process.env.AIA_BUSINESS_ENABLED === "true"; }
export function authConfiguration() {
  const secret=process.env.BETTER_AUTH_SECRET,baseURL=process.env.BETTER_AUTH_URL;
  if(!businessEnabled()||!secret||secret.length<32||!baseURL)throw new Error("BUSINESS_NOT_CONFIGURED");
  const url=new URL(baseURL);
  const loopback=["localhost","127.0.0.1","[::1]"];
  const dbHost=(()=>{try{return new URL(process.env.DATABASE_URL||"").hostname;}catch{return "";}})();
  const localOnly=!process.env.VERCEL&&loopback.includes(url.hostname)&&loopback.includes(dbHost);
  if(process.env.VERCEL_ENV==='production'||(process.env.NODE_ENV==='production'&&process.env.VERCEL_ENV!=='preview'&&!localOnly)){
    if(url.protocol!=='https:'||process.env.AIA_MFA_ENABLED!=='true'||process.env.AIA_PRODUCTION_AUTH_VERIFIED!=='true'||!process.env.AIA_TRUSTED_IP_HEADER?.trim())throw new Error('PRODUCTION_SECURITY_NOT_VERIFIED');
  }
  if(url.username||url.password||url.pathname!=="/"||url.search||url.hash)throw new Error("INVALID_AUTH_ORIGIN");
  if(url.protocol!=="https:"&&(url.protocol!=="http:"||!loopback.includes(url.hostname)))throw new Error("HTTPS_REQUIRED");
  return {secret,baseURL:url.origin};
}
