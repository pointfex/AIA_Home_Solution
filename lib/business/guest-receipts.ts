import {createHash,createHmac,randomBytes,timingSafeEqual} from 'node:crypto';
import {normalizePhone,internalEmailSuffix} from './auth-identity.mjs';

export const guestReceiptCookie='aia-guest-receipts';
export const guestReceiptAge=90*24*60*60;
const mac=(payload:string,secret:string)=>createHmac('sha256',secret).update('guest-receipt:v1:'+payload).digest('base64url');
export function readGuestReceipt(value:string|undefined,secret:string,now=Date.now()):string|null{
 if(!value||value.length>500)return null;
 const [payload,signature,...extra]=value.split('.');
 if(!payload||!signature||extra.length)return null;
 const expected=Buffer.from(mac(payload,secret)),actual=Buffer.from(signature);
 if(expected.length!==actual.length||!timingSafeEqual(expected,actual))return null;
 try{const parsed=JSON.parse(Buffer.from(payload,'base64url').toString()) as {key?:unknown;expires?:unknown};
  if(typeof parsed.key!=='string'||!/^[-_A-Za-z0-9]{43}$/.test(parsed.key)||typeof parsed.expires!=='number'||!Number.isSafeInteger(parsed.expires)||parsed.expires<=now||parsed.expires>now+guestReceiptAge*1000)return null;
  return createHash('sha256').update(parsed.key).digest('hex');
 }catch{return null;}
}
export function issueGuestReceipt(value:string|undefined,secret:string,now=Date.now()){
 const hash=readGuestReceipt(value,secret,now);
 if(hash)return {value:value!,hash};
 const key=randomBytes(32).toString('base64url');
 const payload=Buffer.from(JSON.stringify({key,expires:now+guestReceiptAge*1000})).toString('base64url');
 const next=payload+'.'+mac(payload,secret);
 return {value:next,hash:readGuestReceipt(next,secret,now)!};
}
export function guestContactMatches(user:{email:string;phone:string|null},snapshot:{email?:unknown;phone?:unknown}){
 const email=typeof snapshot.email==='string'?snapshot.email.trim().toLowerCase():'';
 const phone=typeof snapshot.phone==='string'?normalizePhone(snapshot.phone):null;
 return Boolean((email&&!user.email.endsWith(internalEmailSuffix)&&email===user.email.toLowerCase())||(phone&&phone===normalizePhone(user.phone)));
}

type RecoveryUser={id:string;email:string;emailVerified:boolean;phone:string|null;contacts:{kind:string;normalized:string}[]};
export function canRecoverGuestRequest(user:RecoveryUser,request:{reference:string;contactSnapshot:unknown;customer:{userId:string|null;archivedAt:Date|null}|null},receiptHash:string|null,manualReference?:string){
 if(request.customer?.archivedAt||request.customer?.userId&&request.customer.userId!==user.id)return false;
 const snapshot=(request.contactSnapshot&&typeof request.contactSnapshot==='object'?request.contactSnapshot:{}) as {email?:string;phone?:string;guestReceiptHash?:string};
 if(!guestContactMatches(user,snapshot))return false;
 if(receiptHash&&snapshot.guestReceiptHash===receiptHash)return true;
 if(request.reference!==manualReference)return false;
 const email=typeof snapshot.email==='string'?snapshot.email.trim().toLowerCase():'';
 const phone=typeof snapshot.phone==='string'?normalizePhone(snapshot.phone):null;
 return Boolean((user.emailVerified&&!user.email.endsWith(internalEmailSuffix)&&email===user.email.toLowerCase())||user.contacts.some(c=>c.kind==='EMAIL'?!!email&&c.normalized.toLowerCase()===email:c.kind==='PHONE'&&!!phone&&normalizePhone(c.normalized)===phone));
}
