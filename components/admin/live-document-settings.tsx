"use client";
import {useState} from 'react';
import type {z} from 'zod';
import type {documentSettingsInput} from '@/lib/server/document-settings';
import {hasAccess,type AccessProfile} from '@/lib/business/access';
import {useAdministrationConfirmation} from './administration-confirmation';
import {api,useRemote} from './live-api';
import {Button,Field} from './ui';
type Draft=z.infer<typeof documentSettingsInput>;
const documentNames:Record<string,string>={QUO:"Quotations",MEM:"Sales memos",INV:"Invoices",RCT:"Receipts",CHL:"Delivery notes",LTR:"Letters",CN:"Credit notes"};
const DOC_TERM_LABELS: Record<'terms'|'paymentTerms'|'deliveryTerms'|'documentFooter', string> = {
  terms: 'General terms',
  paymentTerms: 'Payment terms',
  deliveryTerms: 'Delivery terms',
  documentFooter: 'Document footer',
};
export function LiveDocumentSettings({actor,notify}:{actor:AccessProfile;notify:(s:string)=>void}){
 const confirm=useAdministrationConfirmation();
 const remote=useRemote<Draft&{numbering:{scope:string;period:string;nextValue:string}[]}>('document-settings'),[editing,setEditing]=useState<Draft|null>(null),draft=editing||(remote.data?Object.fromEntries(Object.entries(remote.data).filter(([key])=>key!=='numbering')) as Draft:null);
 function save(){
  if(!draft)return;
  confirm({summary:'Save document defaults for new documents',run:async mfaCode=>{
   await api('document-settings','PUT',{...draft,mfaCode});
   setEditing(null);remote.reload();notify('Defaults saved for new documents.');
  }});
 }
 return <section className="a-panel a-panel-pad"><h2>Quotation and document defaults</h2>{remote.error&&<p role="alert">Document defaults could not be loaded.</p>}{draft&&<><div className="a-form-grid"><Field label="Default tax percent"><input name="defaultTaxPercent" inputMode="decimal" value={draft.taxPercent} onChange={e=>setEditing({...draft,taxPercent:e.target.value})}/></Field><Field label="Default quotation validity · days"><input name="defaultValidDays" type="number" min="0" max="365" value={draft.validDays} onChange={e=>setEditing({...draft,validDays:Number(e.target.value)})}/></Field><Field label="Company website (shown on quotations)"><input name="doc-website" placeholder="www.example.com" value={draft.website} onChange={e=>setEditing({...draft,website:e.target.value})}/></Field><Field label="Prepared by (default desk or person)"><input name="doc-prepared-by" value={draft.preparedBy} onChange={e=>setEditing({...draft,preparedBy:e.target.value})}/></Field><Field label="Quotation tag (e.g. Official Estimate)"><input name="doc-quotation-badge" value={draft.quotationBadge.en} onChange={e=>setEditing({...draft,quotationBadge:{...draft.quotationBadge,en:e.target.value}})}/></Field><Field label="Quotation note under the totals"><textarea name="doc-quotation-note" value={draft.quotationNote.en} onChange={e=>setEditing({...draft,quotationNote:{...draft.quotationNote,en:e.target.value}})}/></Field>{(['en'] as const).map(locale=><fieldset key={locale}><legend>English documents</legend>{(['terms','paymentTerms','deliveryTerms','documentFooter'] as const).map(key=><Field key={key} label={DOC_TERM_LABELS[key]}><textarea name={`doc-${locale}-${key}`} value={draft[key][locale]} onChange={e=>setEditing({...draft,[key]:{...draft[key],[locale]:e.target.value}})}/></Field>)}</fieldset>)}</div><div className="a-register-actions"><Button disabled={!hasAccess(actor,'company.update')} onClick={save}>Save document defaults</Button></div></>}<h3>Document numbering</h3><p className="a-support">Document numbers are assigned automatically when documents are issued.</p>{remote.data?.numbering&&remote.data.numbering.length>0&&<ul className="a-record-list a-activity-list">{remote.data.numbering.map(n=><li key={n.scope+n.period}><strong>{Object.hasOwn(documentNames,n.scope)?documentNames[n.scope]:"Business documents"}</strong><span className="a-activity-meta">{n.period} · next number {n.nextValue}</span></li>)}</ul>}</section>;
}
