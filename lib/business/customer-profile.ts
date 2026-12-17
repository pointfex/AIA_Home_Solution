import {z} from 'zod';
import {normalizePhone, validateFullName, validateOptionalEmail} from './auth-identity.mjs';

export const customerProfileSchema=z.object({
 name:z.string().max(160).transform((value,ctx)=>{
  const result=validateFullName(value);if(result.ok)return result.value;
  ctx.addIssue({code:'custom',message:result.error});return z.NEVER;
 }),
 email:z.string().max(254).transform((value,ctx)=>{
  const result=validateOptionalEmail(value);if(result.ok&&result.value)return result.value;
  if(result.ok)ctx.addIssue({code:'custom',message:'Enter your email address.'});
  else ctx.addIssue({code:'custom',message:result.error});
  return z.NEVER;
 }),
 phone:z.string().max(40).transform((value,ctx)=>{
  const phone=normalizePhone(value);if(phone)return phone;
  ctx.addIssue({code:'custom',message:'Enter a valid phone number, including its country code if outside Bangladesh.'});return z.NEVER;
 }),
 address:z.string().trim().max(2000,'Address must be 2,000 characters or fewer.'),
 revision:z.string().min(1).max(100),
 currentPassword:z.string().max(128).optional(),
}).strict();

export type CustomerProfile={name:string;email:string;phone:string;address:string;revision:string;hasPassword:boolean};

export function customerIdentityMatches(current:{email:string;phone:string|null},next:{email:string;phone:string}){
 return (!current.email||next.email===current.email)&&(!current.phone||next.phone===current.phone);
}
