import 'server-only';
import {z} from 'zod';
import type {Prisma} from '@prisma/client';
import {prisma} from '@/lib/prisma';
import {hasAccess,type AccessProfile} from '@/lib/business/access';
import {companySettings} from '@/lib/business/company-settings';
import {localized,moneyInput} from '@/lib/business/validation';
import {audit,HttpError,serializable} from './security';
import {assertPublicIdentitySafe} from './identity-privacy';
import {hasLegacyTranslations} from '@/lib/business/legacy-translations';
export const documentSettingsInput=z.object({revision:z.number().int().nonnegative(),taxPercent:moneyInput.refine(v=>Number(v)<=100),validDays:z.number().int().min(0).max(365),terms:localized,paymentTerms:localized,deliveryTerms:localized,documentFooter:localized,website:z.string().trim().max(120).default(''),preparedBy:z.string().trim().max(100).default(''),quotationNote:localized.default({en:'',bn:''}),quotationBadge:localized.default({en:'',bn:''})}).strict();
export const defaultTermsInput=z.object({revision:z.number().int().nonnegative(),terms:z.string().trim().max(4000),paymentTerms:z.string().trim().max(2000).optional(),deliveryTerms:z.string().trim().max(2000).optional()}).strict();
export async function documentSettings(){const row=await prisma.companySettings.findUnique({where:{id:'company'}});const terms=(row?.quotationTerms||{}) as Record<string,unknown>;return {revision:row?.revision||0,taxPercent:'0',validDays:30,terms:{en:'',bn:''},paymentTerms:{en:'',bn:''},deliveryTerms:{en:'',bn:''},website:'',preparedBy:'',quotationNote:{en:'',bn:''},quotationBadge:{en:'',bn:''},...terms,documentFooter:row?.documentFooter&&typeof row.documentFooter==='object'&&Object.hasOwn(row.documentFooter,'en')?row.documentFooter:{en:'',bn:''},numbering:(await prisma.numberSequence.findMany({orderBy:[{period:'desc'},{scope:'asc'}],take:50})).map(n=>({...n,nextValue:n.nextValue.toString()}))};}
export async function saveDocumentSettings(tx:Prisma.TransactionClient,actorId:string,raw:unknown){
  const input=documentSettingsInput.parse(raw);
  const old=await tx.companySettings.findUnique({where:{id:"company"}});
  if(!old||old.revision!==input.revision)throw new HttpError(409,"STALE_REVISION");
  if(hasLegacyTranslations([old.quotationTerms,old.documentFooter]))throw new HttpError(409,'LEGACY_TRANSLATIONS_REQUIRE_MIGRATION');
  await assertPublicIdentitySafe(tx,input);
  const {revision,documentFooter,...terms}=input;
  const row=await tx.companySettings.update({where:{id:"company"},data:{quotationTerms:terms,documentFooter,revision:{increment:1}}});
  await audit(tx,actorId,"company.document_settings.save","CompanySettings",row.id,{previousRevision:revision,revision:row.revision});
  return {revision:row.revision};
}
export async function saveDefaultCommercialTerms(actor:AccessProfile,raw:unknown){
  if(!hasAccess(actor,"company.update"))throw new HttpError(403,"PERMISSION_DENIED");
  const input=defaultTermsInput.parse(raw);
  return serializable(async tx=>{
    const old=await tx.companySettings.findUnique({where:{id:"company"}});
    const currentRevision=old?.revision||0;
    if(currentRevision!==input.revision)throw new HttpError(409,"STALE_REVISION");
    if(old&&hasLegacyTranslations([old.quotationTerms]))throw new HttpError(409,"LEGACY_TRANSLATIONS_REQUIRE_MIGRATION");
    await assertPublicIdentitySafe(tx,input);
    const existing=(old?.quotationTerms&&typeof old.quotationTerms==="object"&&!Array.isArray(old.quotationTerms)?old.quotationTerms:{}) as Record<string,unknown>;
    const nextTerms:Record<string,unknown>={
      taxPercent:"0",
      validDays:30,
      paymentTerms:{en:"",bn:""},
      deliveryTerms:{en:"",bn:""},
      ...existing,
      terms:{en:input.terms,bn:""},
      ...(input.paymentTerms!==undefined?{paymentTerms:{en:input.paymentTerms,bn:""}}:{}),
      ...(input.deliveryTerms!==undefined?{deliveryTerms:{en:input.deliveryTerms,bn:""}}:{}),
    };
    const row=old
      ? await tx.companySettings.update({where:{id:"company"},data:{quotationTerms:nextTerms as Prisma.InputJsonValue,revision:{increment:1}}})
      : await tx.companySettings.create({data:{id:"company",name:companySettings.name,contact:companySettings.contact,branches:[],logoVariants:{document:companySettings.logos.header.light.src},socialLinks:companySettings.socialLinks,businessHours:{},quotationTerms:nextTerms as Prisma.InputJsonValue,documentFooter:{},emailFooter:{},numberingPreferences:{},revision:1}});
    await audit(tx,actor.id,"company.document_terms.save","CompanySettings",row.id,{previousRevision:input.revision,revision:row.revision});
    return {revision:row.revision,terms:nextTerms.terms,paymentTerms:nextTerms.paymentTerms,deliveryTerms:nextTerms.deliveryTerms};
  });
}
