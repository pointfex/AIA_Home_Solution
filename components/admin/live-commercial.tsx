"use client";
import {useSearchParams} from 'next/navigation';
import {useDeferredValue,useEffect,useRef,useState} from 'react';
import {Icon} from '@/components/ui/icon';
import {hasAccess,type AccessProfile} from '@/lib/business/access';
import {formatStockUnits,parseStockUnits,syncAvailabilityWithStock,type AvailabilityStatus} from '@/lib/business/policy';
import {formatAdminError} from '@/lib/admin/format-error';
import {requestToQuotation} from '@/lib/business/request-inbox';
import {amount,calculateQuote,decimal,money} from '@/lib/business/finance';
import {emptyQuotation,renderQuotation,renderSalesDocument,type QuotationDraft} from '@/lib/business/documents';
import {commercialFieldErrors,emptyMemo,memoFieldErrors,type SalesDraft} from '@/lib/business/sales';
import type {CompanySnapshot} from '@/lib/business/company-settings';
import {catalogStockKey} from './catalog-picker';
import {QuotationEditor,type QuotationCatalogItem} from './quotation-editor';
import {MemoStudio} from './memo-studio';
import {useConfirm} from './confirm-dialog';
import {api,useRemote} from './live-api';
import type {RequestRow} from './live-requests';
import {Button,DocumentPreview,Field,useDialogFocus} from './ui';
type Version={id:string;revision:number;status:string;total?:string|number;documentDate?:string;validUntil?:string|null;body?:string;termsSnapshot?:{draft:QuotationDraft};commercial?:{saleId:string}};
type Contact={name:string;phone?:string|null};
type RecordRow={id:string;requestId?:string;customerId?:string;number?:string;reference?:string;kind?:string;createdAt?:string;deductedStock?:Record<string,string>;versions:Version[];customer?:Contact|null;request?:{reference:string;guest?:Contact|null}|null};
type ProductCatalogRow={id:string;sku:string;slug:string;unit:string;status:string;draft?:{name?:{en?:string;bn?:string};description?:{en?:string;bn?:string};brand?:string;availabilityStatus?:string;images?:{src:string;alt?:{en?:string;bn?:string}}[]};translations?:{locale:string;name:string;description?:string}[];category?:{slug:string;translations?:{locale:string;name:string}[]};inventory?:{quantity:string;reorderPoint?:string}|null;privatePrice?:{unitPrice:string}|null};
type SaleRow={id:string;total:string;allocations?:{amount:string;payment:{state:string}}[]};
type ServiceCatalogRow={id:string;slug:string;status:string;draft?:{name?:{en?:string;bn?:string};description?:{en?:string;bn?:string};image?:{src:string;alt?:{en?:string;bn?:string}}};translations?:{locale:string;name:string;description?:string}[]};
type CustomerOption={id:string;name:string;email?:string|null;phone?:string|null;organization?:{name:string}|null};
const shortDate=(value?:string|null)=>{
 if(!value)return '—';
 const iso=value.slice(0,10);
 const ts=Date.parse(iso+'T00:00:00Z');
 if(!Number.isFinite(ts))return iso;
 return new Intl.DateTimeFormat('en-GB',{day:'2-digit',month:'short',year:'numeric',timeZone:'UTC'}).format(new Date(ts));
};
function parseVersionDraft(v?:Version):SalesDraft|QuotationDraft|null{
 if(v?.termsSnapshot?.draft)return v.termsSnapshot.draft;
 if(!v?.body)return null;
 try{return (JSON.parse(v.body) as {draft?:SalesDraft}).draft||null;}catch{return null;}
}
const contactOf=(row:RecordRow):Contact|null=>{
 const draft=parseVersionDraft(row.versions[0]);
 const name=row.customer?.name||row.request?.guest?.name||draft?.client||'';
 const phone=row.customer?.phone||row.request?.guest?.phone||draft?.phone||draft?.email||null;
 return name?{name,phone}:null;
};
const rowTotalAmount=(row:RecordRow):string|null=>{
 const v=row.versions[0];
 if(v?.total!==undefined&&v.total!==null)return money(String(v.total));
 const draft=parseVersionDraft(v);
 if(!draft)return null;
 try{return money(calculateQuote(draft).total);}catch{return null;}
};
const emptyData={sales:[],products:[],requests:[],quotations:[],customers:[],services:[],commercialDocuments:[]};
const today=()=>{const parts=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Dhaka',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());const value=(type:string)=>parts.find(part=>part.type===type)?.value||'';return `${value('year')}-${value('month')}-${value('day')}`;};
function quoteFields(draft:QuotationDraft){return Object.fromEntries(Object.keys(emptyQuotation()).map(key=>[key,draft[key as keyof QuotationDraft]]));}
function catalogLabel(row:{draft?:{name?:{en?:string;bn?:string}};translations?:{locale:string;name:string}[];slug:string},locale:'en'|'bn'){
 return row.draft?.name?.[locale]?.trim()||row.draft?.name?.en?.trim()||row.translations?.find(t=>t.locale===locale)?.name?.trim()||row.translations?.find(t=>t.locale==='en')?.name?.trim()||row.slug;
}
type CommercialProps={actor:AccessProfile;section:string;notify:(s:string)=>void;locale:'en'|'bn'};
export function LiveCommercial(props:CommercialProps){
 const params=useSearchParams(),request=params.get('request')||'',kind=params.get('kind')||'';
 return <CommercialWorkspace key={props.section+':'+request+':'+kind} {...props} initialRequestId={request} preferredKind={kind==='invoice'?'INVOICE':'MEMO'}/>;
}
function CommercialWorkspace({actor,section,notify,locale,initialRequestId,preferredKind}:CommercialProps&{initialRequestId:string;preferredKind:'MEMO'|'INVOICE'}){
 const confirmAction=useConfirm();
 const quotation=['quotations','quotation-register'].includes(section),resource=quotation?'quotations':'documents';
 const singularTitle=quotation?'Quotation':'Sales Document';
 const pluralTitle=quotation?'Quotations':'Sales Documents';
 const documentationTitle=quotation?'Quotation Register':pluralTitle+' & Documentation';
 const [view,setView]=useState<'prepare'|'documentation'>(()=>typeof window!=='undefined'&&new URLSearchParams(window.location.search).get('tab')==='documentation'?'documentation':'prepare');
 const [page,setPage]=useState(1),[search,setSearch]=useState(''),searchTerm=useDeferredValue(search.trim());
 const [quoteLookup,setQuoteLookup]=useState(''),quoteLookupTerm=useDeferredValue(quoteLookup.trim());
 const [appliedSourceLabel,setAppliedSourceLabel]=useState('');
 const [linkSource,setLinkSource]=useState<'request'|'quotation'|'customer'|null>(initialRequestId?'request':null);
 const [requestLookup,setRequestLookup]=useState(''),requestLookupTerm=useDeferredValue(requestLookup.trim());
 const [requestPage,setRequestPage]=useState(1),[chosenRequest,setChosenRequest]=useState<RequestRow|null>(null);
 const requestMatches=useRemote<RequestRow[]>(linkSource==='request'&&hasAccess(actor,'requests.view')?`requests?page=${requestPage}&q=${encodeURIComponent(requestLookupTerm)}`:null);
 const [savedModal,setSavedModal]=useState<{id:string;number:string;revision?:number;client:string;total:string}|null>(null);
 const [editorKey,setEditorKey]=useState(0);
 const [unsaved,setUnsaved]=useState(false);
 useEffect(()=>{
  if(!unsaved)return;
  function warn(event:BeforeUnloadEvent){event.preventDefault();event.returnValue='';}
  window.addEventListener('beforeunload',warn);
  return ()=>window.removeEventListener('beforeunload',warn);
 },[unsaved]);
 const savedDialog=useDialogFocus(!!savedModal);
 const documentKind=section==='sales-memos'||section==='invoices'?'SALE':'';
 const listQuery=`${resource}?page=${page}${documentKind?`&kind=${documentKind}`:''}${searchTerm?`&q=${encodeURIComponent(searchTerm)}`:''}`;
 const records=useRemote<RecordRow[]>(listQuery),context=useRemote<CompanySnapshot & {stamp:string}>(`${resource}/context`);
 const sourcesQuery=!quotation&&linkSource==='quotation'&&hasAccess(actor,'quotations.view')?(quoteLookupTerm?`quotations?page=1&q=${encodeURIComponent(quoteLookupTerm)}`:'quotations?page=1'):null;
 const sources=useRemote<RecordRow[]>(sourcesQuery);
 const productsRemote=useRemote<{rows:ProductCatalogRow[]}>(hasAccess(actor,'products.view')?'products?page=1&limit=200':null);
 const servicesRemote=useRemote<ServiceCatalogRow[]>(hasAccess(actor,'services.view')?'services?page=1':null);
 const [draftDate]=useState(today);
 const defaults=useRemote<{revision?:number;taxPercent:string;validDays:number;terms:{en:string;bn:string};paymentTerms:{en:string;bn:string};deliveryTerms:{en:string;bn:string}}>(resource+'/defaults');
 const paymentMethods=useRemote<{id:string;code:string;label:string;active:boolean}[]>(!quotation&&hasAccess(actor,'payments.view')?'payment-methods':null);
 const [initialPayment,setInitialPayment]=useState({amount:'',methodId:'',fullPayment:false});
 const [laterPayment,setLaterPayment]=useState({amount:'',methodId:'',fullPayment:false});
 const [savingDefaults,setSavingDefaults]=useState(false);
 const docDetailRef=useRef<HTMLDivElement>(null);
 const pendingScrollRef=useRef(false);
 function newQuote():QuotationDraft{const settings=defaults.data;return {...emptyQuotation(),date:draftDate,taxPercent:settings?.taxPercent||'0',validUntil:settings?.validDays?new Date(Date.parse(draftDate+'T00:00:00Z')+settings.validDays*86400000).toISOString().slice(0,10):'',terms:settings?.terms[locale]||settings?.terms.en||'',paymentTerms:settings?.paymentTerms[locale]||settings?.paymentTerms.en||'',deliveryTerms:settings?.deliveryTerms[locale]||settings?.deliveryTerms.en||''};}
 const requests=useRemote<RequestRow[]>(!!initialRequestId&&hasAccess(actor,'requests.view')?`requests${initialRequestId?'?id='+encodeURIComponent(initialRequestId):''}`:null),customers=useRemote<CustomerOption[]>(hasAccess(actor,'customers.view')?'customers':null);
 const [requestId,setRequestId]=useState(''),[customerId,setCustomerId]=useState('');
 const [selected,setSelected]=useState<RecordRow|null>(null),[savedDraft,setDraft]=useState<QuotationDraft|null>(null),[savedMemo,setMemo]=useState<SalesDraft|null>(null);
 const [dismissedPreload,setDismissedPreload]=useState(false);
 const preloadedQuotation=!dismissedPreload&&initialRequestId&&quotation?records.data?.find(row=>row.requestId===initialRequestId&&!!row.versions[0]?.termsSnapshot?.draft)||null:null;
 const preloadedSource=!dismissedPreload&&initialRequestId&&!preloadedQuotation?requests.data?.find(r=>r.id===initialRequestId)||null:null;
 const activeSelected=selected||preloadedQuotation;
 const activeRequestId=requestId||preloadedQuotation?.requestId||(preloadedSource?preloadedSource.id:'');
 const activeCustomerId=customerId||preloadedQuotation?.customerId||(preloadedSource?preloadedSource.customerId||'':'');
 const baseQuote=newQuote();
 const prefilledFromSource=preloadedSource?requestToQuotation(baseQuote,preloadedSource,locale):null;
 const draft=savedDraft||(preloadedQuotation?.versions[0]?.termsSnapshot?.draft?structuredClone(preloadedQuotation.versions[0].termsSnapshot.draft):prefilledFromSource||baseQuote);
 const memo=savedMemo||{...emptyMemo(preferredKind),...(prefilledFromSource||baseQuote),demo:false};
 const [busy,setBusy]=useState(false),[html,setHtml]=useState(''),[archiveUrl,setArchiveUrl]=useState(''),[dispatchRef,setDispatchRef]=useState('');
 const version=activeSelected?.versions[0],canSave=hasAccess(actor,`${resource}.${activeSelected?'update':'create'}`)&&!version?.commercial&&activeSelected?.kind!=='RECEIPT';
 const activeSale=useRemote<SaleRow[]>(version?.commercial&&hasAccess(actor,'payments.view')?`sales?id=${encodeURIComponent(version.commercial.saleId)}`:null);
 const saleRow=activeSale.data?.[0];
 const salePaid=saleRow?.allocations?.filter(a=>a.payment.state==='POSTED').reduce((sum,a)=>sum+amount(a.amount),BigInt(0))||BigInt(0);
 const saleDue=saleRow?decimal(amount(saleRow.total)-salePaid):null;
 const canDelete=hasAccess(actor,`${resource}.archive`);
 const editorVisible=Boolean(context.data&&activeSelected?.kind!=='RECEIPT'&&!version?.commercial);
 const canViewInventory=hasAccess(actor,'inventory.view');
 const catalogItems:QuotationCatalogItem[]=[
  ...(productsRemote.data?.rows||[]).filter(p=>p.status!=='ARCHIVED').map(p=>{
   const rawStock=canViewInventory?(p.inventory?String(p.inventory.quantity):'0'):undefined;
   const parsedUnits=parseStockUnits(rawStock);
   const availableStock=parsedUnits!==null?formatStockUnits(parsedUnits):undefined;
   return {
    id:p.id,
    code:p.sku||'',
    name:catalogLabel(p,locale),
    unit:p.unit||'pcs',
    unitPrice:p.privatePrice?.unitPrice,
    kind:'product' as const,
    image:p.draft?.images?.[0]?.src||'',
    description:p.draft?.description?.[locale]?.trim()||p.draft?.description?.en?.trim()||p.translations?.find(t=>t.locale===locale)?.description?.trim()||p.translations?.find(t=>t.locale==='en')?.description?.trim()||'',
    category:p.category?.translations?.find(t=>t.locale===locale)?.name?.trim()||p.category?.translations?.find(t=>t.locale==='en')?.name?.trim()||p.category?.slug||'',
    brand:p.draft?.brand||'',
    availabilityStatus:availableStock!==undefined?syncAvailabilityWithStock((p.draft?.availabilityStatus as AvailabilityStatus|undefined)||'in-stock',availableStock):(p.draft?.availabilityStatus||''),
    ...(availableStock!==undefined?{availableStock}:{}),
   };
  }),
  ...(servicesRemote.data||[]).filter(s=>s.status!=='ARCHIVED').map(s=>({
   id:s.id,
   code:s.slug,
   name:catalogLabel(s,locale),
   unit:'service',
   kind:'service' as const,
   image:s.draft?.image?.src||'',
   description:s.draft?.description?.[locale]?.trim()||s.draft?.description?.en?.trim()||s.translations?.find(t=>t.locale===locale)?.description?.trim()||s.translations?.find(t=>t.locale==='en')?.description?.trim()||'',
  })),
 ];
 const visibleRecords=records.data||[];
 const isIssuedStatus=Boolean(version&&['ISSUED','SENT','VIEWED','ACCEPTED'].includes(version.status));
 function renderDraftPdf(row:RecordRow){
  const v=row.versions[0];
  if(!context.data)return '';
  try{
   if(quotation&&v?.termsSnapshot?.draft)return renderQuotation(v.termsSnapshot.draft,context.data,'',{mode:'draft',stamp:context.data.stamp});
   const docDraft=parseVersionDraft(v) as SalesDraft|null;
   if(!quotation&&docDraft)return renderSalesDocument({...docDraft,payments:docDraft.payments||[]},context.data,'',{mode:'draft',stamp:context.data.stamp});
  }catch{return '';}
  return '';
 }
 async function loadDocumentationPdf(row:RecordRow){
  const v=row.versions[0];
  if(!v)return;
  if(['ISSUED','SENT','VIEWED','ACCEPTED'].includes(v.status)&&hasAccess(actor,`${resource}.export`)){
   try{const result=await api<{html:string}>(`${resource}/${v.id}/preview?lang=${locale}`);setHtml(result.html);}
   catch(e){setHtml(renderDraftPdf(row));notify(formatAdminError(e));}
   return;
  }
  setHtml(renderDraftPdf(row));
 }
 function reset(q?:QuotationDraft|SalesDraft){setEditorKey(key=>key+1);setUnsaved(Boolean(q));setDismissedPreload(true);setSelected(null);setRequestId('');setCustomerId('');setChosenRequest(null);setRequestLookup('');setRequestPage(1);setAppliedSourceLabel('');setLinkSource(null);setHtml('');setArchiveUrl('');setDispatchRef('');setInitialPayment({amount:'',methodId:'',fullPayment:false});if(quotation)setDraft(q||newQuote());else setMemo(q as SalesDraft||{...emptyMemo(preferredKind),...newQuote(),demo:false});}
 function open(row:RecordRow){const v=row.versions[0];setEditorKey(key=>key+1);setUnsaved(false);setDismissedPreload(true);setSelected(row);setRequestId(row.requestId||'');setCustomerId(row.customerId||'');setAppliedSourceLabel('');setHtml('');setArchiveUrl('');setDispatchRef('');if(quotation)setDraft(v?.termsSnapshot?.draft?structuredClone(v.termsSnapshot.draft):newQuote());else setMemo(v?.body?JSON.parse(v.body).draft:{...emptyMemo(preferredKind),...newQuote(),demo:false});}
 function replaceDraft(action:()=>void|Promise<void>){
  if(busy)return;
  if(!unsaved){void action();return;}
  confirmAction({
   title:'Discard unsaved changes?',
   message:'The current editor changes will be lost.',
   confirmLabel:'Discard changes',
   cancelLabel:'Keep editing',
   variant:'danger',
   onConfirm:action,
  });
 }
 function openDocumentation(row:RecordRow){replaceDraft(async()=>{pendingScrollRef.current=true;open(row);await loadDocumentationPdf(row);});}
 function closeDocumentation(){replaceDraft(()=>reset());}
 function changeQuotation(value:QuotationDraft){setUnsaved(true);setDraft(value);}
 function changeMemo(value:SalesDraft){setUnsaved(true);setMemo(value);}
 async function saveAsDefaultTerms(){
  if(savingDefaults||busy||!hasAccess(actor,'company.update'))return;
  const activeDoc=quotation?draft:memo;
  setSavingDefaults(true);
  try{
   await api(`${resource}/defaults`,'POST',{
    revision:defaults.data?.revision??0,
    terms:activeDoc.terms,
    paymentTerms:activeDoc.paymentTerms,
    deliveryTerms:activeDoc.deliveryTerms,
   });
   defaults.reload();
   notify('Default terms saved for all new Quotations, Sales Memos, and Invoices.');
  }catch(e){notify(formatAdminError(e));}finally{setSavingDefaults(false);}
 }
 function resetToDefaultTerms(){
  const fallback=newQuote();
  if(quotation)changeQuotation({...draft,terms:fallback.terms,paymentTerms:fallback.paymentTerms,deliveryTerms:fallback.deliveryTerms});
  else changeMemo({...memo,terms:fallback.terms,paymentTerms:fallback.paymentTerms,deliveryTerms:fallback.deliveryTerms});
  notify('Saved default terms applied.');
 }
 useEffect(()=>{
  if(!pendingScrollRef.current||view!=='documentation'||!activeSelected||!version)return;
  pendingScrollRef.current=false;
  requestAnimationFrame(()=>{
   const target=docDetailRef.current;
   if(!target)return;
   const reduced=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
   target.scrollIntoView({behavior:reduced?'auto':'smooth',block:'start'});
  });
 },[view,activeSelected,version]);
 async function work(action:()=>Promise<unknown>,successMsg='Changes saved successfully.'){if(busy)return;setBusy(true);try{await action();records.reload();notify(successMsg);}catch(e){notify(formatAdminError(e));}finally{setBusy(false);}}
 async function refresh(id:string,withPdf=false){const rows=await api<RecordRow[]>(`${resource}?id=${encodeURIComponent(id)}`);if(rows[0]){open(rows[0]);if(withPdf)await loadDocumentationPdf(rows[0]);}}
 const persistedQuantities:Record<string,string>=!quotation&&activeSelected&&(activeSelected.kind==='MEMO'||activeSelected.kind==='INVOICE')?(activeSelected.deductedStock||{}):{};
 async function save(){
  const activeDoc=quotation?draft:memo;
  const errors=quotation?commercialFieldErrors(draft,true):memoFieldErrors(memo);
  if(Object.keys(errors).length){notify(Object.values(errors)[0]);return;}
  if(!quotation&&(memo.kind==='MEMO'||memo.kind==='INVOICE')){
   const requestedByKey=new Map<string,bigint>();
   for(const item of memo.items){if(!item.code.trim())continue;const key=catalogStockKey(item.code,item.unit);requestedByKey.set(key,(requestedByKey.get(key)||BigInt(0))+(parseStockUnits(item.quantity)??BigInt(0)));}
   for(const [key,qtyUnits] of requestedByKey){
    const match=catalogItems.find(c=>c.kind==='product'&&catalogStockKey(c.code,c.unit)===key);
    const baseUnits=match?parseStockUnits(match.availableStock):null;
    if(match&&baseUnits!==null){
     const maxUnits=baseUnits+(parseStockUnits(persistedQuantities[key])??BigInt(0));
     if(qtyUnits>maxUnits){notify(maxUnits<=BigInt(0)?`"${match.name}" is out of stock.`:`"${match.name}" only has ${formatStockUnits(maxUnits)} ${match.unit} in stock.`);return;}
    }
   }
  }
  let savedTotal='',totalValue='';
  try{totalValue=calculateQuote(activeDoc).total;savedTotal=money(totalValue);}catch(e){notify((e as Error).message||'Check line item quantities, prices, discount, tax, and charges.');return;}
  const paymentValue=initialPayment.fullPayment?totalValue:initialPayment.amount.trim();
  if(!quotation&&!activeSelected&&paymentValue){
   if(!/^(?:0|[1-9]\d{0,11})(?:\.\d{1,2})?$/.test(paymentValue)||Number(paymentValue)<=0||Number(paymentValue)>Number(totalValue)){notify('Enter a payment amount greater than zero and no more than the document total.');return;}
   if(!initialPayment.methodId){notify('Select the payment method for the amount received.');return;}
  }
  await work(async()=>{
   const savedClientName=activeDoc.client.trim();
   let result:{id:string};
   try{
    result=await api<{id:string}>(resource,activeSelected?'PUT':'POST',quotation?{...(activeSelected?{id:activeSelected.id}:{}),expectedRevision:version?.revision||0,...(activeRequestId?{requestId:activeRequestId}:{}),...(activeCustomerId?{customerId:activeCustomerId}:{}),draft}:{...(activeSelected?{id:activeSelected.id}:{}),expectedRevision:version?.revision||0,kind:memo.kind,...(activeRequestId?{requestId:activeRequestId}:{}),sourceQuotationVersionId:memo.sourceQuotation,draft:{...quoteFields(memo),validUntil:''},issuer:memo.issuer,...(!activeSelected&&paymentValue?{initialPayment:{amount:paymentValue,methodId:initialPayment.methodId,fullPayment:initialPayment.fullPayment}}:{})});
   }catch(err){
    if(!quotation)productsRemote.reload();
    throw err;
   }
   if(!quotation)productsRemote.reload();
   if(view==='prepare'){
    const rows=await api<RecordRow[]>(`${resource}?id=${encodeURIComponent(result.id)}`);
    const row=rows[0];
    reset();
    setSavedModal({id:result.id,number:row?.number||row?.reference||`Saved ${singularTitle}`,revision:row?.versions[0]?.revision,client:savedClientName,total:savedTotal});
   }else{
    await refresh(result.id,true);
   }
  },quotation?'Quotation saved.':`${singularTitle} saved. Order recorded and available to staff.`);
 }
 function removeRecord(row:RecordRow){
  const label=contactOf(row)?.name||row.number||row.reference||singularTitle;
  const recorded=Boolean(row.versions[0]?.commercial);
  confirmAction({
   title:`Delete ${singularTitle.toLowerCase()}?`,
   message:`Are you sure you want to delete "${label}"? It will be removed from ${documentationTitle}.${recorded?' The order and its linked documents will be archived. Its payments will leave active accounts; delivered stock will remain deducted.':''}`,
   confirmLabel:'Delete',
   variant:'danger',
   reasonRequired:!quotation,
   onConfirm:reason=>work(async()=>{
    await api(`${resource}/${row.id}/archive`,'POST',{confirm:true,...(!quotation?{reason}:{})});
    if(activeSelected?.id===row.id)reset();
    if(!quotation){
     productsRemote.reload();
     if(hasAccess(actor,'quotations.view'))sources.reload();
    }
   },`${singularTitle} deleted.`),
  });
 }
 async function addPayment(){
  if(!activeSelected||!version?.commercial||!saleRow||!saleDue)return;
  const value=laterPayment.fullPayment?saleDue:laterPayment.amount.trim();
  if(!/^(?:0|[1-9]\d{0,11})(?:\.\d{1,2})?$/.test(value)||amount(value)<=BigInt(0)||amount(value)>amount(saleDue)){notify('Enter a payment amount greater than zero and no more than the balance due.');return;}
  if(!laterPayment.methodId){notify('Select the payment method.');return;}
  await work(async()=>{
   await api('payments','POST',{saleId:version.commercial!.saleId,methodId:laterPayment.methodId,amount:value,receivedAt:new Date().toISOString(),idempotencyKey:crypto.randomUUID(),confirm:true});
   setLaterPayment({amount:'',methodId:'',fullPayment:false});
   activeSale.reload();
   await refresh(activeSelected.id,true);
  },'Payment recorded. Balance and PDF updated.');
 }
 const docPdfHtml=html||(activeSelected?renderDraftPdf(activeSelected):'');

 const lifecycleSection=version&&(
  <section className="a-panel a-lifecycle-panel">
   <header className="a-panel-header">
    <div>
     <p className="a-overline">{quotation?'QUOTATION ACTIONS':'DOCUMENT ACTIONS'}</p>
     <h2>{activeSelected?.number||activeSelected?.reference||contactOf(activeSelected!)?.name||`Saved ${singularTitle}`}</h2>
    </div>
    <Button secondary onClick={closeDocumentation}>Close PDF</Button>
   </header>
   <div className="a-panel-body" style={{paddingTop:'18px'}}>
    <div className="a-register-actions">
     {version.commercial&&<span className="a-status-label status-good">Order recorded</span>}
     {editorVisible&&<Button secondary onClick={()=>setView('prepare')}><Icon name="edit"/> Edit in Prepare {singularTitle}</Button>}
     {isIssuedStatus&&hasAccess(actor,resource+'.export')&&<Button secondary disabled={busy} onClick={()=>void work(async()=>{const response=await fetch('/api/admin/archive/'+resource+'/'+version.id,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({confirm:true,locale})});const result=await response.json().catch(()=>({})) as {error?:string;url?:string};if(!response.ok)throw Error(formatAdminError({status:response.status,error:result.error}));setArchiveUrl(result.url||'');},'PDF archived successfully.')}>Archive PDF</Button>}
     <Button secondary onClick={closeDocumentation}>Close PDF</Button>
     {canDelete&&activeSelected&&<button type="button" className="a-button a-button-secondary a-button-danger-outline" disabled={busy} onClick={()=>removeRecord(activeSelected)}><Icon name="close"/> Delete</button>}
    </div>
    {archiveUrl&&<p><a href={archiveUrl} target="_blank" rel="noopener noreferrer">Download archived PDF</a></p>}
   </div>
   {!quotation&&version.commercial&&saleRow&&saleDue&&hasAccess(actor,'payments.create')&&<div className="a-lifecycle-ops"><div className="a-lifecycle-op-card">
    <h3>Payment and amount due</h3>
    <div className="a-payment-cards"><span>Total<strong>BDT {money(saleRow.total)}</strong></span><span>Paid<strong>BDT {money(decimal(salePaid))}</strong></span><span>Due<strong>BDT {money(saleDue)}</strong></span><span>Status<strong>{salePaid===BigInt(0)?'Unpaid':amount(saleDue)===BigInt(0)?'Paid':'Partially paid'}</strong></span></div>
    {amount(saleDue)>BigInt(0)&&<><div className="a-form-grid"><Field label="Amount to add"><input name="laterPaymentAmount" inputMode="decimal" value={laterPayment.fullPayment?saleDue:laterPayment.amount} disabled={laterPayment.fullPayment||busy} onChange={event=>setLaterPayment({...laterPayment,amount:event.target.value,fullPayment:false})}/></Field><Field label="Payment method"><select name="laterPaymentMethod" value={laterPayment.methodId} disabled={busy||paymentMethods.loading||Boolean(paymentMethods.error)} onChange={event=>setLaterPayment({...laterPayment,methodId:event.target.value})}><option value="">{paymentMethods.loading?'Loading methods…':'Select method'}</option>{(paymentMethods.data||[]).filter(method=>method.active).map(method=><option key={method.id} value={method.id}>{method.label}</option>)}</select></Field><label className="a-inline-note"><input name="laterFullPayment" type="checkbox" checked={laterPayment.fullPayment} disabled={busy} onChange={event=>setLaterPayment({...laterPayment,fullPayment:event.target.checked})}/> Full payment</label></div>{paymentMethods.error&&<p className="a-validation" role="alert">Payment methods could not load: {paymentMethods.error}</p>}{!paymentMethods.loading&&!paymentMethods.error&&!(paymentMethods.data||[]).some(method=>method.active)&&<p className="a-validation" role="alert">No payment method is active. Ask an administrator to enable one.</p>}<div className="a-register-actions"><Button disabled={busy} onClick={()=>void addPayment()}>Add payment</Button></div></>}
   </div></div>}
   {quotation&&((version.status==='ISSUED'&&hasAccess(actor,'quotations.issue')&&hasAccess(actor,'quotations.update'))||(isIssuedStatus&&hasAccess(actor,'quotations.manage')))&&<div className="a-lifecycle-ops">
    {version.status==='ISSUED'&&hasAccess(actor,'quotations.issue')&&hasAccess(actor,'quotations.update')&&<div className="a-lifecycle-op-card">
     <h3>Record delivery</h3>
     <p>Record the WhatsApp, email, or courier dispatch reference after sending to the client.</p>
     <Field label="Delivery reference"><input name="deliveryReference" maxLength={500} placeholder="e.g. Sent via WhatsApp or email on 12 Dec" value={dispatchRef} onChange={e=>setDispatchRef(e.target.value)}/></Field>
     <div className="a-register-actions"><Button disabled={busy||dispatchRef.trim().length<3} onClick={()=>void work(async()=>{await api('quotations/'+version.id+'/mark-sent','POST',{confirm:true,deliveryReference:dispatchRef});setDispatchRef('');await refresh(activeSelected!.id,true);},'Delivery reference recorded.')}>Mark as sent</Button></div>
    </div>}
    {isIssuedStatus&&hasAccess(actor,'quotations.manage')&&<div className="a-lifecycle-op-card">
     <h3>Customer portal access</h3>
     <p>Grant only to the verified customer account matching this issued quotation recipient email.</p>
     <div className="a-register-actions">
      <Button disabled={busy} onClick={()=>confirmAction({title:'Grant customer portal access?',message:'Are you sure you want to grant portal access for this issued quotation?',confirmLabel:'Grant Access',onConfirm:()=>work(()=>api('quotations/'+version.id+'/portal-grant','POST',{confirm:true}),'Customer portal access granted.')})}>Grant portal access</Button>
      <Button secondary disabled={busy} onClick={()=>confirmAction({title:'Revoke customer portal access?',message:'Are you sure you want to revoke portal access for this quotation?',confirmLabel:'Revoke Access',variant:'danger',onConfirm:()=>work(()=>api('quotations/'+version.id+'/portal-revoke','POST',{confirm:true}),'Customer portal access revoked.')})}>Revoke portal access</Button>
     </div>
    </div>}
   </div>}
  </section>
 );

 const quotationMatches=sources.data||[];
 const hasAnyLinkOption=hasAccess(actor,'requests.view')||hasAccess(actor,'customers.view')||(!quotation&&hasAccess(actor,'quotations.view'));
 const linkedRequest=chosenRequest||requests.data?.find(r=>r.id===activeRequestId);
 const linkedCustomer=customers.data?.find(c=>c.id===activeCustomerId);
 const sideLinkingPanel=(!activeSelected&&hasAnyLinkOption)?(
  <section className="a-side-linker" aria-label={quotation?'Optional customer or request linking':'Optional request, quotation or client linking'}>
   <div className="a-side-linker-head">
    <div>
     <h3>{quotation?'Start from a request or client':'Start from an existing record'}</h3>
     <p className="a-support">Optional. Choose a source to fill customer details and items.</p>
    </div>
    <span className={`a-status-label ${activeRequestId||activeCustomerId||memo.sourceQuotation||appliedSourceLabel?'status-brass':'status-muted'}`}>
     {activeRequestId||activeCustomerId||memo.sourceQuotation||appliedSourceLabel?'Linked':'Optional'}
    </span>
   </div>
   {(activeRequestId||activeCustomerId||appliedSourceLabel)&&<p className="a-side-linker-current">Using {linkedRequest?.reference||linkedCustomer?.name||appliedSourceLabel}</p>}
   <div className="a-link-source-switch" role="group" aria-label="Choose an existing record">
    {hasAccess(actor,'requests.view')&&<button type="button" className="a-button a-button-secondary" aria-pressed={linkSource==='request'} onClick={()=>setLinkSource(linkSource==='request'?null:'request')}>Request</button>}
    {!quotation&&hasAccess(actor,'quotations.view')&&<button type="button" className="a-button a-button-secondary" aria-pressed={linkSource==='quotation'} onClick={()=>setLinkSource(linkSource==='quotation'?null:'quotation')}>Quotation</button>}
    {hasAccess(actor,'customers.view')&&<button type="button" className="a-button a-button-secondary" aria-pressed={linkSource==='customer'} onClick={()=>setLinkSource(linkSource==='customer'?null:'customer')}>CRM customer</button>}
   </div>
   <div className={quotation?'a-side-linker-fields':'a-side-linker-stack'}>
    {linkSource==='request'&&hasAccess(actor,'requests.view')&&<div className="a-quote-lookup">
     <Field label="Search messages & requests">
      <input name="sourceRequestSearch" type="search" maxLength={120} placeholder="Name, phone, email or request number" value={requestLookup} onChange={e=>{setRequestLookup(e.target.value);setRequestPage(1);}}/>
     </Field>
     {activeRequestId&&<div className="a-side-quote-item"><div className="a-side-quote-meta"><strong>Linked request</strong><span>{linkedRequest?.reference||activeRequestId}</span></div><Button secondary onClick={()=>{setUnsaved(true);setDismissedPreload(true);setRequestId('');setCustomerId('');setChosenRequest(null);notify('Request link removed. Form details kept.');}}>Remove</Button></div>}
     <div className="a-side-quote-results" role="region" aria-label="Matching messages and requests" aria-busy={requestMatches.loading}>
      {requestMatches.loading?<p role="status" className="a-support">Searching requests…</p>:requestMatches.error?<p role="alert">{requestMatches.error}</p>:!requestMatches.data?.length?<p className="a-support">No matching messages or requests.</p>:requestMatches.data.map(row=><div className="a-side-quote-item" key={row.id}>
       <div className="a-side-quote-meta"><strong>{row.contactSnapshot.name||row.guest?.name||'Guest'}</strong><span>{row.reference} · {row.contactSnapshot.phone||row.guest?.phone||row.contactSnapshot.email||row.guest?.email||'No contact number'}</span></div>
       <Button secondary disabled={row.id===activeRequestId} onClick={()=>{
        setDismissedPreload(true);setChosenRequest(row);setRequestId(row.id);setCustomerId(row.customerId||'');setAppliedSourceLabel('');
        if(quotation)changeQuotation(requestToQuotation(draft,row,locale));
        else changeMemo({...memo,...requestToQuotation(memo,row,locale),sourceQuotation:null});
        notify(`Added request ${row.reference} with customer details and items.`);
       }}>{row.id===activeRequestId?'Added':'Add'}</Button>
      </div>)}
     </div>
     <div className="a-register-actions"><Button secondary disabled={requestPage===1||requestMatches.loading} onClick={()=>setRequestPage(requestPage-1)}>Previous</Button><span className="a-support">Page {requestPage}</span><Button secondary disabled={requestMatches.loading||requestMatches.data?.length!==20} onClick={()=>setRequestPage(requestPage+1)}>Next</Button></div>
    </div>}
    {!quotation&&linkSource==='quotation'&&hasAccess(actor,'quotations.view')&&(
     <div className="a-quote-lookup">
      <label className="a-search-field a-search-field-full">
       <Icon name="search"/>
       <input
        name="sourceQuotationSearch"
        aria-label="Search quotation by phone number or client"
        type="search"
        inputMode="search"
        placeholder="Search quotation by phone number or client…"
        value={quoteLookup}
        onChange={e=>setQuoteLookup(e.target.value)}
       />
      </label>
      <div className="a-side-quote-results" role="region" aria-label="Matching quotations">
       {sources.loading?(
        <p className="a-support">Searching quotations…</p>
       ):quotationMatches.length===0?(
        <p className="a-support">No matching quotations found for &ldquo;{quoteLookupTerm}&rdquo;.</p>
       ):(
        quotationMatches.slice(0,8).map(row=>{
         const qv=row.versions[0];
         const qContact=contactOf(row);
         const qTotal=rowTotalAmount(row);
         const isEligibleSource=Boolean(qv&&['APPROVED','ISSUED','SENT','VIEWED','ACCEPTED'].includes(qv.status));
         return (
          <div className="a-side-quote-item" key={row.id}>
           <div className="a-side-quote-meta">
            <strong>{qContact?.name||row.number||'Quotation'}</strong>
            <span>{[qContact?.phone,row.number,qTotal?`BDT ${qTotal}`:null].filter(Boolean).join(' · ')}</span>
           </div>
           <Button secondary onClick={()=>{
            const qDraft=qv?.termsSnapshot?.draft;
            const fallback=newQuote();
            const nextDraft=qDraft?structuredClone(qDraft):fallback;
            setDismissedPreload(true);setRequestId('');setChosenRequest(null);setCustomerId(row.customerId||'');
            changeMemo({
             ...nextDraft,
             terms:nextDraft.terms.trim()?nextDraft.terms:fallback.terms,
             paymentTerms:nextDraft.paymentTerms.trim()?nextDraft.paymentTerms:fallback.paymentTerms,
             deliveryTerms:nextDraft.deliveryTerms.trim()?nextDraft.deliveryTerms:fallback.deliveryTerms,
             kind:memo.kind,
             date:draftDate,
             phone:nextDraft.phone||qContact?.phone||'',
             sourceQuotation:isEligibleSource&&qv?qv.id:null,
             payments:[],
             issuer:'',
             demo:false,
            });
            setAppliedSourceLabel(qContact?.name||row.number||'Quotation');
            notify(`Added quotation for "${qContact?.name||row.number||'client'}".`);
           }}>
            <Icon name="plus"/> Add
           </Button>
          </div>
         );
        })
       )}
      </div>
     </div>
    )}
    {linkSource==='customer'&&customers.loading&&<p role="status" className="a-support">Loading CRM customers…</p>}
    {linkSource==='customer'&&!customers.loading&&!customers.data?.length&&<p className="a-support">No CRM customers are available. Enter the client details directly in the form.</p>}
    {linkSource==='customer'&&customers.data&&customers.data.length>0&&<Field label="CRM customer">
     <select name="linkedCustomerId" value={activeCustomerId} onChange={e=>{
      setDismissedPreload(true);
      setUnsaved(true);
      const nextId=e.target.value;
      setCustomerId(nextId);setRequestId('');setChosenRequest(null);
      if(!nextId){notify('Customer link cleared.');return;}
      const customer=customers.data?.find(c=>c.id===nextId);
      if(customer){
       if(quotation){
        setDraft({...draft,client:customer.organization?.name||customer.name,attention:customer.organization?.name?customer.name:draft.attention,phone:customer.phone||draft.phone||'',email:customer.email||draft.email});
       }else{
        setMemo({...memo,client:customer.organization?.name||customer.name,attention:customer.organization?.name?customer.name:memo.attention,phone:customer.phone||memo.phone||'',email:customer.email||memo.email});
       }
       notify(`Linked customer "${customer.name}".`);
      }
     }}>
      <option value="">Guest / no linked customer</option>
      {customers.data.map(c=><option key={c.id} value={c.id}>{c.name}{c.phone?` · ${c.phone}`:''}</option>)}
     </select>
    </Field>}
   </div>
  </section>
 ):(activeSelected&&(activeRequestId||activeCustomerId))?(
  <section className="a-side-linker" aria-label="Linked record">
   <div className="a-side-linker-head">
    <div>
     <p className="a-overline">LINKED RECORD</p>
     <h3>{activeSelected.request?.reference||linkedRequest?.reference||activeSelected.customer?.name||linkedCustomer?.name||'Linked client'}</h3>
    </div>
    <span className="a-status-label status-good">Locked on save</span>
   </div>
  </section>
 ):null;

 return <>{(records.error||context.error||requests.error)&&<p role="alert">{records.error||context.error||requests.error}</p>}
 <div className="a-mode-switcher" role="group" aria-label={`${singularTitle} workspace sections`}>
  <button type="button" className="a-mode-switch" aria-label={`Prepare ${singularTitle}`} aria-pressed={view==='prepare'} onClick={()=>setView('prepare')}>
   <span className="a-mode-switch-icon"><Icon name="edit"/></span>
   <span className="a-mode-switch-copy">
    <strong>Prepare</strong>
    <small>Create a memo or invoice with A4 preview</small>
    {view==='prepare'&&<span className="a-mode-switch-state">Active section</span>}
   </span>
  </button>
  <button type="button" className="a-mode-switch" aria-label={documentationTitle} aria-pressed={view==='documentation'} onClick={()=>{setView('documentation');if(activeSelected&&!html)void loadDocumentationPdf(activeSelected);}}>
   <span className="a-mode-switch-icon"><Icon name="file"/></span>
   <span className="a-mode-switch-copy">
    <strong>Saved documents</strong>
    <small>Search, open, and manage saved records</small>
    {view==='documentation'&&<span className="a-mode-switch-state">Active section</span>}
   </span>
   <span className="a-mode-switch-count">{records.data?.length??0}</span>
  </button>
 </div>

 {view==='documentation'&&<section className="a-panel">
  <header className="a-panel-header">
   <div>
    <p className="a-overline">{documentationTitle.toUpperCase()}</p>
    <h2>{`Issued & Saved ${pluralTitle}`}</h2>
   </div>
   <Button secondary onClick={()=>replaceDraft(()=>{reset();setView('prepare');})}><Icon name="plus"/> New {singularTitle.toLowerCase()}</Button>
  </header>
  <div className="a-filters">
   <label className="a-search-field">
    <Icon name="search"/>
    <input name={quotation?'quotationSearch':'documentSearch'} aria-label={`Search ${pluralTitle.toLowerCase()} by phone, name or reference`} type="search" inputMode="search" placeholder="Search by phone number, client name or reference (e.g. 01712…)" value={search} onChange={e=>{setSearch(e.target.value);setPage(1);}}/>
   </label>
   <span className="a-badge">{visibleRecords.length} {visibleRecords.length===1?singularTitle.toLowerCase():pluralTitle.toLowerCase()}</span>
  </div>
  <div className="a-table-wrap" tabIndex={0} role="region" aria-label={`${pluralTitle} list`}>
   <table className="a-table a-table-responsive">
    <thead>
     <tr>
      <th>#</th>
      <th>Reference</th>
      <th>Client / Phone</th>
      <th className="a-num">Total (BDT)</th>
      {quotation&&<th>Valid until</th>}
      <th>Action</th>
     </tr>
    </thead>
    <tbody>
     {visibleRecords.map((row,idx)=>{
      const v=row.versions[0];
      const contact=contactOf(row);
      const totalAmt=rowTotalAmount(row);
      const isOpened=activeSelected?.id===row.id;
      const serial=String((page-1)*20+idx+1).padStart(2,'0');
      const fallbackDate=v?.documentDate||row.createdAt;
      return <tr key={row.id} className={isOpened?'a-row-active':undefined}>
       <td data-label="#"><strong>{serial}</strong></td>
       <td data-label="Reference">
        <strong>{row.number||row.reference||singularTitle}{row.kind?` · ${row.kind}`:''}</strong>
        <small>Rev {v?.revision??'—'}{fallbackDate?` · ${shortDate(fallbackDate)}`:''}</small>
       </td>
       <td data-label="Client / Phone">
        {contact?<><strong>{contact.name}</strong>{contact.phone?<small>{contact.phone}</small>:null}</>:'—'}
       </td>
       <td data-label="Total (BDT)" className="a-num">
        <strong>{totalAmt?`BDT ${totalAmt}`:'—'}</strong>
       </td>
       {quotation&&<td data-label="Valid until">{shortDate(v?.validUntil)}</td>}
       <td data-label="Action">
        <div className="a-doc-row-actions">
         <Button secondary onClick={()=>isOpened?closeDocumentation():void openDocumentation(row)}>{isOpened?'Close PDF':'Open'}</Button>
         {v?.commercial&&<span className="a-status-label status-good">Order recorded</span>}
         {canDelete&&<button type="button" className="a-button a-button-secondary a-button-danger-outline" disabled={busy} onClick={()=>removeRecord(row)} aria-label={`Delete ${contact?.name||row.number||row.reference||singularTitle}`}>Delete</button>}
        </div>
       </td>
      </tr>;
     })}
    </tbody>
   </table>
  </div>
  {!records.loading&&!visibleRecords.length&&<p className="a-table-empty">{searchTerm?`No matching ${pluralTitle.toLowerCase()} found for that phone number, client, or reference.`:`No ${pluralTitle.toLowerCase()} yet. Switch to Prepare ${singularTitle} to create your first entry.`}</p>}
  <div className="a-pagination">
   <span>Page {page}</span>
   <div className="a-register-actions">
    <Button secondary disabled={page===1||records.loading} onClick={()=>setPage(page-1)}>Previous</Button>
    <Button secondary disabled={records.loading||(records.data?.length||0)<20} onClick={()=>setPage(page+1)}>Next</Button>
   </div>
  </div>
 </section>}

 {view==='documentation'&&activeSelected&&version&&<div ref={docDetailRef} className="a-doc-split">
  <div className="a-doc-controls">{lifecycleSection}</div>
  <div className="a-preview-column">
   {docPdfHtml?<DocumentPreview html={docPdfHtml} label={`${activeSelected.number||activeSelected.reference||contactOf(activeSelected)?.name||`${singularTitle} PDF`}`} presentation={isIssuedStatus?'issued':'draft'} onClose={closeDocumentation}/>:<section className="a-panel a-panel-pad"><p className="a-support">Loading PDF preview…</p></section>}
  </div>
 </div>}

 {unsaved&&<p className="a-support" data-unsaved-commercial>Unsaved changes</p>}
 {view==='prepare'&&editorVisible&&(()=>{
  const savedTerms=defaults.data?.terms[locale]||defaults.data?.terms.en||'';
  const savedPayment=defaults.data?.paymentTerms[locale]||defaults.data?.paymentTerms.en||'';
  const savedDelivery=defaults.data?.deliveryTerms[locale]||defaults.data?.deliveryTerms.en||'';
  const activeDoc=quotation?draft:memo;
  const defaultTerms={
   canSave:hasAccess(actor,'company.update'),
   saving:savingDefaults,
   hasSaved:Boolean(savedTerms||savedPayment||savedDelivery),
   matchesSaved:activeDoc.terms.trim()===savedTerms.trim()&&activeDoc.paymentTerms.trim()===savedPayment.trim()&&activeDoc.deliveryTerms.trim()===savedDelivery.trim(),
   onSave:()=>void saveAsDefaultTerms(),
   onReset:resetToDefaultTerms,
  };
  return quotation
   ?<QuotationEditor key={editorKey} quote={draft} setQuote={changeQuotation} company={context.data!} stamp={context.data!.stamp} locale={locale} fontCss="" saved={[]} save={()=>void save()} notify={notify} connected={{canSave,busy,onNew:reset,reference:activeSelected?.number||activeSelected?.reference,revision:version?.revision,linkedLabel:activeRequestId?'Linked to customer request':activeCustomerId?'Linked to customer':undefined,catalog:catalogItems,sideTool:sideLinkingPanel,defaultTerms}}/>
   :<MemoStudio key={editorKey} draft={memo} setDraft={changeMemo} company={context.data!} stamp={context.data!.stamp} fontCss="" dataset={emptyData} products={[]} saved={[]} setSaved={()=>{}} notify={notify} connected={{canSave,busy,persisted:!!activeSelected,reference:activeSelected?.reference,revision:version?.revision,linkedLabel:activeRequestId?'Linked to customer request':activeCustomerId?'Linked to customer':appliedSourceLabel?`Loaded from quotation (${appliedSourceLabel})`:undefined,catalog:catalogItems,persistedQuantities,sideTool:sideLinkingPanel,defaultTerms,payment:hasAccess(actor,'payments.create')&&hasAccess(actor,'payments.view')?{...initialPayment,methods:paymentMethods.data||[],methodsLoading:paymentMethods.loading,methodsError:paymentMethods.error,change:value=>{setInitialPayment(value);setUnsaved(true);}}:undefined,save:()=>void save(),onNew:(value)=>replaceDraft(()=>{reset(value);setUnsaved(false);})}}/>;
 })()}

 {savedModal&&<div className="a-modal-backdrop a-confirm-backdrop" onClick={e=>{if(e.target===e.currentTarget)setSavedModal(null);}} onKeyDown={e=>{if(e.key==='Escape')setSavedModal(null);}}>
  <section {...savedDialog} className="a-modal a-confirm-dialog a-saved-dialog" role="dialog" aria-modal="true" aria-labelledby="quote-saved-title">
   <header className="a-saved-dialog-head">
    <span className="a-saved-badge" aria-hidden="true"><Icon name="check"/></span>
    <div>
     <p className="a-overline">{`${singularTitle.toUpperCase()} SAVED`}</p>
     <h2 id="quote-saved-title">{`Done — ${singularTitle} Saved`}</h2>
    </div>
   </header>
   <div className="a-confirm-body a-saved-body">
    <p><strong>{savedModal.number}</strong> for <strong>{savedModal.client}</strong>{savedModal.total?` (BDT ${savedModal.total})`:''} has been saved to {documentationTitle}.</p>
    {!quotation&&<p>The order was recorded automatically and is available to staff.</p>}
    <p>The Prepare {singularTitle} form has been cleared so you can start a new {singularTitle.toLowerCase()} right away.</p>
   </div>
   <div className="a-confirm-actions">
    <Button secondary onClick={()=>{const id=savedModal.id;setSavedModal(null);pendingScrollRef.current=true;setView('documentation');void refresh(id,true);}}>View PDF</Button>
    <Button onClick={()=>setSavedModal(null)}>Create New {singularTitle}</Button>
   </div>
  </section>
 </div>}
 </>;
}
