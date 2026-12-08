"use client";
import type {companyInput,contentInput} from '@/lib/business/validation';
import type {z} from 'zod';
import {dictionaries} from '@/lib/i18n';
import {Field} from './ui';
const COMPANY_LABELS: Record<'name'|'phone'|'email'|'whatsapp'|'logo', string> = {
  name: 'Company name',
  phone: 'Phone number',
  email: 'Contact email',
  whatsapp: 'WhatsApp number',
  logo: 'Logo · approved local image path',
};
const SOCIAL_LABELS: Record<'facebookUrl'|'instagramUrl'|'youtubeUrl'|'linkedinUrl', string> = {
  facebookUrl: 'Facebook URL',
  instagramUrl: 'Instagram URL',
  youtubeUrl: 'YouTube URL',
  linkedinUrl: 'LinkedIn URL',
};
const LEADERSHIP_LABELS: Record<'name'|'designation'|'biography'|'photo', string> = {
  name: 'Leader name',
  designation: 'Designation / title',
  biography: 'Biography',
  photo: 'Portrait · approved local image path',
};
function formatCopyKey(key: string) {
  return key
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/[_-]+/g, ' ')
    .replace(/^./, (c) => c.toUpperCase());
}
export function LiveContentFields({value,company,onChange}:{value:string;company:boolean;onChange:(s:string)=>void}) {
 let raw:unknown;try{raw=JSON.parse(value);}catch{return <p role="alert">Correct the JSON syntax in advanced settings to restore the form.</p>;}
 const emit=(data:unknown)=>onChange(JSON.stringify(data,null,2));
 if(company){const data=raw as z.infer<typeof companyInput>;if(!data||!data.address||!['name','phone','email','whatsapp','logo'].every(k=>typeof data[k as keyof typeof data]==='string'))return <p>Correct the company structure in advanced settings.</p>;
 return <div className="a-form-grid">{(['name','phone','email','whatsapp','logo'] as const).map(key=><Field key={key} wide={key==='logo'} label={COMPANY_LABELS[key]}><input name={`company-${key}`} value={data[key]} onChange={e=>emit({...data,[key]:e.target.value})}/></Field>)}{(['facebookUrl','instagramUrl','youtubeUrl','linkedinUrl'] as const).map(key=><Field key={key} label={SOCIAL_LABELS[key]}><input name={`social-${key}`} type="url" value={data.socialLinks[key]||''} onChange={e=>emit({...data,socialLinks:{...data.socialLinks,[key]:e.target.value||null}})}/></Field>)}{(['en','bn'] as const).map(locale=><Field key={locale} label={`Address · ${locale==='en'?'English':'বাংলা'}`}><textarea name={`company-address-${locale}`} value={data.address[locale]} onChange={e=>emit({...data,address:{...data.address,[locale]:e.target.value}})}/></Field>)}</div>;}
 const data=raw as z.infer<typeof contentInput>;if(!data?.title||!data.body?.en?.copy||!data.body?.bn?.copy||!data.seo?.en||!data.seo?.bn)return <p>Correct the content structure in advanced settings to restore the form.</p>;
 return <div>{(['en','bn'] as const).map(locale=><fieldset key={locale}><legend>{locale==='en'?'English':'বাংলা'}</legend><Field label="Add a supported copy field"><select name={`${locale}-add-copy-field`} value="" onChange={e=>{const key=e.target.value;if(key)emit({...data,body:{...data.body,[locale]:{...data.body[locale],copy:{...data.body[locale].copy,[key]:dictionaries[locale][key as keyof typeof dictionaries.en]}}}});}}><option value="">Choose field</option>{Object.entries(dictionaries[locale]).filter(([key,value])=>!Object.hasOwn(data.body[locale].copy,key)&&(typeof value==='string'||Array.isArray(value))).map(([key])=><option key={key} value={key}>{formatCopyKey(key)}</option>)}</select></Field><Field label="Page title"><input name={`${locale}-page-title`} value={data.title[locale]} onChange={e=>emit({...data,title:{...data.title,[locale]:e.target.value}})}/></Field>{Object.entries(data.body[locale].copy).map(([key,text])=><Field key={key} label={formatCopyKey(key)}><textarea name={`${locale}-copy-${key}`} rows={3} value={Array.isArray(text)?text.join('\n'):text} onChange={e=>emit({...data,body:{...data.body,[locale]:{...data.body[locale],copy:{...data.body[locale].copy,[key]:Array.isArray(text)?e.target.value.split('\n'):e.target.value}}}})}/></Field>)}{data.slug==='home'&&<Field label="Hero image · approved local path"><input name={`${locale}-hero-image`} value={data.body[locale].heroImage||''} onChange={e=>emit({...data,body:{...data.body,[locale]:{...data.body[locale],heroImage:e.target.value||undefined}}})}/></Field>}{data.slug==='about'&&<><h3>CEO / leadership information</h3>{(['name','designation','biography','photo'] as const).map(key=><Field key={key} label={LEADERSHIP_LABELS[key]}><textarea name={`${locale}-leadership-${key}`} rows={key==='biography'?4:1} value={data.body[locale].leadership?.[key]||''} onChange={e=>emit({...data,body:{...data.body,[locale]:{...data.body[locale],leadership:{name:'',designation:'',biography:'',...data.body[locale].leadership,[key]:key==='photo'?(e.target.value||undefined):e.target.value}}}})}/></Field>)}</>}<Field label="SEO title"><input name={`${locale}-seo-title`} maxLength={160} value={data.seo[locale].title} onChange={e=>emit({...data,seo:{...data.seo,[locale]:{...data.seo[locale],title:e.target.value}}})}/></Field><Field label="SEO description"><textarea name={`${locale}-seo-description`} value={data.seo[locale].description} onChange={e=>emit({...data,seo:{...data.seo,[locale]:{...data.seo[locale],description:e.target.value}}})}/></Field></fieldset>)}</div>;
}
