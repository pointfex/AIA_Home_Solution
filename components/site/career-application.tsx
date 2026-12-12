"use client";
import {useId,useRef,useState,type ChangeEvent,type DragEvent,type FormEvent} from 'react';
import type {Locale} from '@/lib/i18n';

type Receipt={reference:string;uploadToken?:string;resumeUploaded?:boolean};
type FieldName='name'|'email'|'phone'|'experience'|'resume'|'consent';
type Errors=Partial<Record<FieldName,string>>;
type Values={name:string;email:string;phone:string;experience:string;consent:boolean};
type Failure=Error&{code:string};

/** Same limits the server enforces in lib/server/resume-upload.ts. */
const MAX_RESUME_BYTES=2*1024*1024;
const EMAIL=/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const failure=(code:string)=>Object.assign(new Error(code),{code}) as Failure;
const without=(errors:Errors,name:FieldName):Errors=>{const next={...errors};delete next[name];return next;};
const sizeLabel=(bytes:number)=>bytes<1024*1024?`${Math.max(1,Math.round(bytes/1024))} KB`:`${(bytes/1024/1024).toFixed(1)} MB`;

function copy(bn:boolean){
 return bn?{
  title:'এই পদে আবেদন করুন',intro:'সব ঘর পূরণ করুন এবং আপনার জীবনবৃত্তান্ত (CV) PDF আকারে যুক্ত করুন।',
  name:'পূর্ণ নাম',email:'ইমেইল',phone:'ফোন নম্বর',experience:'অভিজ্ঞতা ও যোগ্যতা',experienceHint:'আপনার কাজের অভিজ্ঞতা, দক্ষতা ও শিক্ষাগত যোগ্যতা সংক্ষেপে লিখুন (কমপক্ষে ৩০ অক্ষর)।',
  resume:'জীবনবৃত্তান্ত (CV)',drop:'PDF ফাইলটি এখানে ছেড়ে দিন, অথবা বেছে নিতে ক্লিক করুন',dropHint:'শুধু PDF · সর্বোচ্চ ২ MB',choose:'ফাইল বেছে নিন',replace:'পরিবর্তন করুন',remove:'মুছে ফেলুন',
  consent:'নিয়োগের জন্য আমার আবেদন ও জীবনবৃত্তান্ত সংরক্ষণ ও পর্যালোচনায় AIA-কে সম্মতি দিচ্ছি।',
  submit:'আবেদন জমা দিন',submitting:'জমা হচ্ছে…',retry:'জীবনবৃত্তান্ত আবার আপলোড করুন',
  fixErrors:'কিছু তথ্য সঠিকভাবে পূরণ করা হয়নি। লাল চিহ্নিত ঘরগুলো ঠিক করে আবার চেষ্টা করুন।',
  successTitle:'আপনার আবেদন গৃহীত হয়েছে',successBody:'ধন্যবাদ! আমাদের টিম আপনার আবেদন পর্যালোচনা করবে। রেফারেন্স নম্বরটি সংরক্ষণ করুন:',
  savedNoCv:'আপনার তথ্য সংরক্ষিত হয়েছে, কিন্তু জীবনবৃত্তান্ত আপলোড সম্পন্ন হয়নি। নতুন আবেদন না করে PDF ফাইলটি আবার আপলোড করুন।',
  errors:{
   name:'আপনার পূর্ণ নাম লিখুন (কমপক্ষে ২ অক্ষর)।',email:'একটি সঠিক ইমেইল ঠিকানা লিখুন (যেমন name@example.com)।',phone:'একটি সঠিক ফোন নম্বর লিখুন (কমপক্ষে ৭টি অঙ্ক)।',
   experience:'আপনার অভিজ্ঞতা ও যোগ্যতা কমপক্ষে ৩০ অক্ষরে লিখুন।',resumeMissing:'আপনার জীবনবৃত্তান্ত PDF ফাইলটি যুক্ত করুন।',resumeType:'শুধু PDF ফাইল গ্রহণযোগ্য। অন্য ধরনের ফাইল দেওয়া যাবে না।',
   resumeSize:'ফাইলটি ২ MB-এর বেশি। ছোট আকারের PDF দিন।',resumeEmpty:'ফাইলটি খালি। সঠিক PDF দিন।',consent:'আবেদন জমা দিতে সম্মতি দিতে হবে।',
  },
  server:{
   APPLICATIONS_CLOSED:'এই পদের আবেদন এখন বন্ধ আছে।',APPLICATION_LIMIT_REACHED:'অনেকগুলো আবেদন করা হয়েছে। কিছুক্ষণ পর আবার চেষ্টা করুন।',INVALID_APPLICATION:'আপনার তথ্য যাচাই করে আবার চেষ্টা করুন।',
   IDEMPOTENCY_CONFLICT:'পৃষ্ঠাটি রিফ্রেশ করে আবার চেষ্টা করুন।',UPLOAD_TOO_LARGE:'ফাইলটি ২ MB-এর বেশি।',PDF_REQUIRED:'শুধু PDF ফাইল গ্রহণযোগ্য।',PDF_CORRUPT:'PDF ফাইলটি নষ্ট বা অসম্পূর্ণ। আবার সংরক্ষণ করে দিন।',
   PDF_ACTIVE_CONTENT_REJECTED:'এই PDF-এ স্ক্রিপ্ট বা এমবেডেড ফাইল আছে। সাধারণ CV PDF (যেমন Word বা Google Docs থেকে এক্সপোর্ট করা) দিন।',RESUME_FILE_REQUIRED:'জীবনবৃত্তান্ত PDF ফাইলটি যুক্ত করুন।',UPLOAD_LIMIT_REACHED:'অনেকবার চেষ্টা করা হয়েছে। কিছুক্ষণ পর আবার চেষ্টা করুন।',
   fallback:'আবেদন জমা দেওয়া যায়নি। ইন্টারনেট সংযোগ দেখে আবার চেষ্টা করুন; পদটি বন্ধ হয়ে থাকতে পারে।',
  } as Record<string,string>,
 }:{
  title:'Apply for this role',intro:'Fill in every field and attach your CV as a PDF.',
  name:'Full name',email:'Email',phone:'Phone number',experience:'Experience and qualifications',experienceHint:'Briefly describe your work experience, skills and education (at least 30 characters).',
  resume:'CV / Resume',drop:'Drop your PDF here, or click to choose a file',dropHint:'PDF only · maximum 2 MB',choose:'Choose file',replace:'Replace',remove:'Remove',
  consent:'I consent to AIA storing and reviewing my application and resume for recruitment.',
  submit:'Submit application',submitting:'Submitting…',retry:'Retry CV upload',
  fixErrors:'Some details are missing or not filled in correctly. Please fix the highlighted fields and try again.',
  successTitle:'Your application has been received',successBody:'Thank you! Our team will review your application. Please keep this reference number:',
  savedNoCv:'Your details were saved, but the CV upload did not finish. Upload the PDF again — do not submit a new application.',
  errors:{
   name:'Enter your full name (at least 2 characters).',email:'Enter a valid email address (for example name@example.com).',phone:'Enter a valid phone number (at least 7 digits).',
   experience:'Describe your experience and qualifications in at least 30 characters.',resumeMissing:'Attach your CV as a PDF file.',resumeType:'Only PDF files are accepted. Other file types cannot be uploaded.',
   resumeSize:'This file is larger than 2 MB. Please upload a smaller PDF.',resumeEmpty:'This file is empty. Please choose a valid PDF.',consent:'You must give consent before submitting your application.',
  },
  server:{
   APPLICATIONS_CLOSED:'Applications for this role are now closed.',APPLICATION_LIMIT_REACHED:'Too many applications were sent. Please wait a few minutes and try again.',INVALID_APPLICATION:'Please check your details and try again.',
   IDEMPOTENCY_CONFLICT:'Please refresh the page and try again.',UPLOAD_TOO_LARGE:'This file is larger than 2 MB.',PDF_REQUIRED:'Only PDF files are accepted.',PDF_CORRUPT:'This PDF looks damaged or incomplete. Please export it again.',
   PDF_ACTIVE_CONTENT_REJECTED:'This PDF contains scripts or embedded files. Please upload a plain CV PDF (for example exported from Word or Google Docs).',RESUME_FILE_REQUIRED:'Attach your CV as a PDF file.',UPLOAD_LIMIT_REACHED:'Too many attempts. Please wait a few minutes and try again.',
   fallback:'We could not submit your application. Check your connection and try again; the vacancy may have closed.',
  } as Record<string,string>,
 };
}

function resumeProblem(file:File|null,t:ReturnType<typeof copy>){
 if(!file)return t.errors.resumeMissing;
 if(!file.size)return t.errors.resumeEmpty;
 if(file.type!=='application/pdf'&&!/\.pdf$/i.test(file.name))return t.errors.resumeType;
 if(file.size>MAX_RESUME_BYTES)return t.errors.resumeSize;
 return '';
}
function validate(values:Values,file:File|null,t:ReturnType<typeof copy>):Errors{
 const errors:Errors={};
 if(values.name.trim().length<2)errors.name=t.errors.name;
 if(!EMAIL.test(values.email.trim()))errors.email=t.errors.email;
 if(values.phone.replace(/\D/g,'').length<7||!/^[+\d][\d\s()+-]{5,38}$/.test(values.phone.trim()))errors.phone=t.errors.phone;
 if(values.experience.trim().length<30)errors.experience=t.errors.experience;
 const resume=resumeProblem(file,t);if(resume)errors.resume=resume;
 if(!values.consent)errors.consent=t.errors.consent;
 return errors;
}

export function CareerApplication({slug,locale}:{slug:string;locale:Locale}){
 const bn=locale==='bn',t=copy(bn),uid=useId(),formRef=useRef<HTMLFormElement>(null),fileInput=useRef<HTMLInputElement>(null);
 const key=useRef<string|null>(null),receipt=useRef<Receipt|null>(null),payload=useRef<Record<string,unknown>|null>(null);
 const [values,setValues]=useState<Values>({name:'',email:'',phone:'',experience:'',consent:false});
 const [file,setFile]=useState<File|null>(null),[errors,setErrors]=useState<Errors>({}),[busy,setBusy]=useState(false),[saved,setSaved]=useState(false),[done,setDone]=useState<string|null>(null),[banner,setBanner]=useState(''),[dragging,setDragging]=useState(false);
 const id=(name:FieldName)=>`${uid}-${name}`,locked=busy||saved||!!done;

 function change(name:Exclude<FieldName,'resume'|'consent'>){return(e:ChangeEvent<HTMLInputElement|HTMLTextAreaElement>)=>{const next=e.target.value;setValues(v=>({...v,[name]:next}));setErrors(prev=>prev[name]?without(prev,name):prev);if(!receipt.current)key.current=null;};}
 function pick(next:File|null){
  setFile(next);setBanner('');
  const problem=next?resumeProblem(next,t):'';setErrors(prev=>problem?{...prev,resume:problem}:without(prev,'resume'));
 }
 function onDrop(e:DragEvent<HTMLDivElement>){e.preventDefault();setDragging(false);if(busy||done)return;pick(e.dataTransfer.files?.[0]||null);}

 async function getReceipt(){
  const response=await fetch('/api/careers',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload.current)});
  const data=await response.json().catch(()=>({}));
  if(!response.ok)throw failure(typeof data.error==='string'?data.error:'UNKNOWN');
  receipt.current=data as Receipt;setSaved(true);return receipt.current;
 }
 async function uploadResume(selected:File){
  let current=receipt.current!;
  const send=()=>{const data=new FormData();data.set('file',selected);return fetch('/api/careers/resume',{method:'POST',headers:{Authorization:'Bearer '+current.uploadToken},body:data});};
  let response=await send();
  if(response.status===403){current=await getReceipt();if(current.resumeUploaded)return;response=await send();}
  if(!response.ok){const result=await response.json().catch(()=>({}));throw failure(typeof result.error==='string'?result.error:'UNKNOWN');}
 }
 async function submit(e:FormEvent<HTMLFormElement>){
  e.preventDefault();if(busy||done)return;
  const found=validate(values,file,t);
  // After the details are saved only the CV can still be wrong; the locked fields were already accepted.
  if(saved)for(const name of ['name','email','phone','experience','consent'] as const)delete found[name];
  setErrors(found);
  if(Object.keys(found).length){setBanner(t.fixErrors);requestAnimationFrame(()=>formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());return;}
  setBusy(true);setBanner('');
  try{
   if(!receipt.current){
    key.current??=crypto.randomUUID();
    payload.current={jobSlug:slug,name:values.name.trim(),email:values.email.trim(),phone:values.phone.trim(),experience:values.experience.trim(),consent:true,website:'',resumeUpload:true,idempotencyKey:key.current};
    await getReceipt();
   }
   if(!receipt.current!.resumeUploaded)await uploadResume(file!);
   setDone(receipt.current!.reference);
  }catch(error){
   const code=(error as Partial<Failure>).code||'';
   const message=t.server[code]||t.server.fallback;
   if(code==='RESUME_FILE_REQUIRED'||code==='PDF_REQUIRED'||code==='PDF_CORRUPT'||code==='PDF_ACTIVE_CONTENT_REJECTED'||code==='UPLOAD_TOO_LARGE')setErrors({resume:message});
   setBanner(receipt.current&&!['APPLICATIONS_CLOSED','APPLICATION_LIMIT_REACHED'].includes(code)?`${t.savedNoCv} ${message}`:message);
  }finally{setBusy(false);}
 }

 if(done)return <section id="apply" className="career-apply career-apply-done" role="status" aria-live="polite"><h2 className="subheading">{t.successTitle}</h2><p>{t.successBody}</p><p className="career-apply-reference">{done}</p></section>;

 const describedBy=(name:FieldName,hint?:boolean)=>[errors[name]?`${id(name)}-error`:'',hint?`${id(name)}-hint`:''].filter(Boolean).join(' ')||undefined;
 const error=(name:FieldName)=>errors[name]?<p id={`${id(name)}-error`} className="career-apply-error" role="alert">{errors[name]}</p>:null;
 return <section id="apply" className="career-apply" aria-labelledby={`${uid}-title`}>
  <h2 id={`${uid}-title`} className="subheading">{t.title}</h2><p className="career-apply-intro">{t.intro}</p>
  <form ref={formRef} noValidate onSubmit={submit} className="career-apply-form">
   {banner&&<div className="career-apply-banner" role="alert">{banner}</div>}
   <div className="career-apply-grid">
    <div className="career-apply-field"><label htmlFor={id('name')}>{t.name} <span aria-hidden="true">*</span></label><input id={id('name')} name="name" autoComplete="name" required maxLength={160} value={values.name} onChange={change('name')} disabled={locked} aria-invalid={!!errors.name} aria-describedby={describedBy('name')}/>{error('name')}</div>
    <div className="career-apply-field"><label htmlFor={id('email')}>{t.email} <span aria-hidden="true">*</span></label><input id={id('email')} name="email" type="email" autoComplete="email" spellCheck={false} required maxLength={254} value={values.email} onChange={change('email')} disabled={locked} aria-invalid={!!errors.email} aria-describedby={describedBy('email')}/>{error('email')}</div>
    <div className="career-apply-field"><label htmlFor={id('phone')}>{t.phone} <span aria-hidden="true">*</span></label><input id={id('phone')} name="phone" type="tel" autoComplete="tel" required maxLength={40} value={values.phone} onChange={change('phone')} disabled={locked} aria-invalid={!!errors.phone} aria-describedby={describedBy('phone')}/>{error('phone')}</div>
   </div>
   <div className="career-apply-field"><label htmlFor={id('experience')}>{t.experience} <span aria-hidden="true">*</span></label><textarea id={id('experience')} name="experience" required rows={6} maxLength={12000} value={values.experience} onChange={change('experience')} disabled={locked} aria-invalid={!!errors.experience} aria-describedby={describedBy('experience',true)}/><p id={`${id('experience')}-hint`} className="career-apply-hint">{t.experienceHint} {values.experience.trim().length}/30+</p>{error('experience')}</div>
   <div className="career-apply-field">
    <span className="career-apply-label" id={`${uid}-resume-label`}>{t.resume} <span aria-hidden="true">*</span></span>
    <div className={`career-apply-drop${dragging?' is-dragging':''}${errors.resume?' has-error':''}${file&&!errors.resume?' has-file':''}`} onDragOver={e=>{e.preventDefault();if(!busy&&!done)setDragging(true);}} onDragLeave={()=>setDragging(false)} onDrop={onDrop}>
     <input ref={fileInput} id={id('resume')} name="resume" type="file" accept="application/pdf,.pdf" className="career-apply-file" disabled={busy||!!done} aria-labelledby={`${uid}-resume-label`} aria-invalid={!!errors.resume} aria-describedby={describedBy('resume',true)} onChange={e=>pick(e.target.files?.[0]||null)}/>
     {file?<div className="career-apply-picked"><strong title={file.name}>{file.name}</strong><span>{sizeLabel(file.size)}</span><span className="career-apply-picked-actions"><button type="button" disabled={busy} onClick={()=>fileInput.current?.click()}>{t.replace}</button><button type="button" disabled={busy} onClick={()=>{pick(null);if(fileInput.current)fileInput.current.value='';}}>{t.remove}</button></span></div>
     :<button type="button" className="career-apply-drop-button" disabled={busy||!!done} onClick={()=>fileInput.current?.click()}><span>{t.drop}</span><small>{t.dropHint}</small><em>{t.choose}</em></button>}
    </div>
    <p id={`${id('resume')}-hint`} className="career-apply-hint">{t.dropHint}</p>{error('resume')}
   </div>
   <div className="career-apply-field career-apply-consent"><label><input id={id('consent')} name="consent" type="checkbox" checked={values.consent} disabled={locked} aria-invalid={!!errors.consent} aria-describedby={describedBy('consent')} onChange={e=>{setValues(v=>({...v,consent:e.target.checked}));setErrors(prev=>without(prev,'consent'));}}/><span>{t.consent}</span></label>{error('consent')}</div>
   <button type="submit" disabled={busy} className="button button-gold career-apply-submit">{busy?t.submitting:saved?t.retry:t.submit}</button>
  </form>
 </section>;
}
