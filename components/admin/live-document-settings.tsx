"use client";
import {useState} from 'react';
import type {z} from 'zod';
import type {documentSettingsInput} from '@/lib/server/document-settings';
import {hasAccess,type AccessProfile} from '@/lib/business/access';
import {useAdministrationConfirmation} from './administration-confirmation';
import {api,useRemote} from './live-api';
import {Button,Field} from './ui';
type Draft=z.infer<typeof documentSettingsInput>;
const DOC_TERM_LABELS: Record<'terms'|'paymentTerms'|'deliveryTerms'|'documentFooter', string> = {
  terms: 'General terms',
  paymentTerms: 'Payment terms',
  deliveryTerms: 'Delivery terms',
  documentFooter: 'Document footer',
};
const DOCUMENT_TERM_FIELDS=['terms','paymentTerms','deliveryTerms','documentFooter'] as const;

export function LiveDocumentTerms({actor,notify}:{actor:AccessProfile;notify:(s:string)=>void}){
 const confirm=useAdministrationConfirmation();
 const remote=useRemote<Draft&{numbering:{scope:string;period:string;nextValue:string}[]}>('document-settings');
 const [editing,setEditing]=useState<Draft|null>(null);
 const draft=editing||(remote.data?Object.fromEntries(Object.entries(remote.data).filter(([key])=>key!=='numbering')) as Draft:null);
 const editable=hasAccess(actor,'company.update');
 function save(){
  if(!draft||!editable)return;
  confirm({summary:'Save English terms for business documents',run:async mfaCode=>{
   await api('document-settings','PUT',{...draft,mfaCode});
   setEditing(null);remote.reload();notify('Document terms saved.');
  }});
 }
 return <section className="a-panel a-panel-pad a-document-terms" aria-label="English terms for documents">
  <header><h2>English document terms</h2><p>Default wording for quotations, invoices, and other business documents.</p></header>
  {remote.error?<p role="alert">Document terms could not be loaded.</p>:remote.loading&&!draft?<p role="status">Loading document terms…</p>:draft&&<>
   <div className="a-form-grid">{DOCUMENT_TERM_FIELDS.map(key=><Field key={key} label={DOC_TERM_LABELS[key]} wide><textarea name={`doc-en-${key}`} rows={key==='documentFooter'?3:5} disabled={!editable} value={draft[key].en} onChange={event=>setEditing({...draft,[key]:{...draft[key],en:event.target.value}})}/></Field>)}</div>
   <div className="a-register-actions"><Button disabled={!editable||remote.loading} onClick={save}>Save document terms</Button></div>
  </>}
 </section>;
}
