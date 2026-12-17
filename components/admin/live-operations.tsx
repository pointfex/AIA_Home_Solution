"use client";
import {useEffect,useId,useState} from 'react';
import {amount as cents,decimal} from '@/lib/business/finance';
import {paymentFormErrors} from '@/lib/business/sales';
import {standardPaymentMethods} from '@/lib/business/payment-methods';
import {hasAccess,type AccessProfile} from '@/lib/business/access';
import {formatAdminError} from '@/lib/admin/format-error';
import {LiveDelivery,type FulfilmentSale} from './live-delivery';
import {LiveMedia} from './live-media';
import {api,useRemote} from './live-api';
import {Button,Field,useDialogFocus} from './ui';
import {useConfirm} from './confirm-dialog';
type Props={actor:AccessProfile;section:string;notify:(s:string)=>void};
type InventoryProduct={
  id:string;
  sku:string|null;
  slug:string;
  unit?:string;
  status?:string;
  draft?:{availabilityStatus?:string}|null;
  translations?:{name:string}[];
  category?:{slug:string;translations:{name:string}[];parent?:{slug:string;translations:{name:string}[]}|null}|null;
  stockMovements?:{id:string;quantityDelta:string;reason:string;recordedAt:string}[];
};
type OperationalRow={fulfilmentStatus?:string;adjustments?:{credit:string;refunded:string};items?:FulfilmentSale['items'];documents?:{kind:string;documentVersion:{documentId:string}}[];id?:string;reference?:string;name?:string;updatedAt?:string;productId?:string;reorderPoint?:string;quantity?:string;product?:InventoryProduct;total?:string;state?:string;amount?:string;allocations?:{saleId:string;amount?:string;payment?:{state:string}}[];mimeType?:string;status?:string;bytes?:string};
function paymentPosition(row:OperationalRow){const paid=(row.allocations||[]).filter(a=>!a.payment||a.payment.state==='POSTED').reduce((sum,a)=>sum+cents(a.amount||'0'),BigInt(0));const netPaid=paid-cents(row.adjustments?.refunded||'0'),netTotal=cents(row.total||'0')-cents(row.adjustments?.credit||'0');return {paid:decimal(netPaid),status:netPaid>netTotal?'Refund due':netTotal===netPaid?'Settled':netPaid>BigInt(0)?'Partially paid':'Unpaid'};}
function inventoryLabel(product?:InventoryProduct,fallback?:string){return product?.translations?.[0]?.name||product?.slug||fallback||'';}
function inventoryCategoryPath(product?:InventoryProduct){const cat=product?.category;if(!cat)return '';const name=cat.translations?.[0]?.name||cat.slug;const parent=cat.parent?.translations?.[0]?.name||cat.parent?.slug;return parent?`${parent} → ${name}`:name;}
export function LiveOperations({actor,section,notify}:Props){
 const confirmAction=useConfirm();
 const resource=section==='orders'?'sales':section;
 const [page,setPage]=useState(1),[query,setQuery]=useState('');
 const records=useRemote<OperationalRow[]>(resource+'?page='+page+'&q='+encodeURIComponent(query));
 const {reload:reloadRecords}=records;
 useEffect(()=>{
  if(resource!=='sales')return;
  const refresh=()=>{if(document.visibilityState==='visible')reloadRecords();};
  const timer=window.setInterval(refresh,30000);window.addEventListener('focus',refresh);document.addEventListener('visibilitychange',refresh);
  return()=>{window.clearInterval(timer);window.removeEventListener('focus',refresh);document.removeEventListener('visibilitychange',refresh);};
 },[resource,reloadRecords]);
 const methods=useRemote<{id:string;code:string;label:string;active:boolean}[]>(resource==='payments'?'payment-methods':null);
 const [stockChoice,setStockChoice]=useState<{productId:string;label:string;quantity:string;unit:string}|null>(null),[stockKey,setStockKey]=useState(()=>crypto.randomUUID()),[paymentKey,setPaymentKey]=useState(()=>crypto.randomUUID()),[methodEditing,setMethodEditing]=useState<{id:string;label:string;active:boolean}|null>(null),[methodActive,setMethodActive]=useState(true);
 const [stockAction,setStockAction]=useState('add'),[stockOpen,setStockOpen]=useState(false);
 const stockDialog=useDialogFocus(stockOpen),stockTitle=useId();
 const [deliverySale,setDeliverySale]=useState<FulfilmentSale|null>(null);
 const [name,setName]=useState(''),[customer,setCustomer]=useState<OperationalRow|null>(null),[productId,setProductId]=useState(''),[delta,setDelta]=useState(''),[reason,setReason]=useState(''),[saleId,setSaleId]=useState(''),[methodId,setMethodId]=useState(''),[amount,setAmount]=useState(''),[externalRef,setExternalRef]=useState(''),[busy,setBusy]=useState(false),[methodCode,setMethodCode]=useState('CASH'),[methodLabel,setMethodLabel]=useState('');
 const [paymentAttempted,setPaymentAttempted]=useState(false);
 const [methodAttempted,setMethodAttempted]=useState(false);
 const paymentErrors=paymentFormErrors({saleId,methodId,amount,externalRef});
 const paymentError=(key:keyof typeof paymentErrors)=>paymentAttempted||key==='amount'&&!!amount?paymentErrors[key]:'';
 const methodLabelError=methodLabel.trim().length<2?'Enter a label of at least two characters.':'';
 async function save(body:unknown,path=resource,method="POST"){if(busy)return false;setBusy(true);try{await api(path,method,body);records.reload();if(path==='payment-methods')methods.reload();notify(resource==='inventory'?'Stock updated successfully.':'Record persisted with audit history. No external money transfer or email was sent.');return true;}catch(e){notify(formatAdminError(e));return false;}finally{setBusy(false);}}
 function deleteOrder(row:OperationalRow){
  const documentId=row.documents?.find(document=>document.kind==='MEMO'||document.kind==='INVOICE')?.documentVersion.documentId;
  if(!documentId)return;
  confirmAction({title:'Delete recorded order?',message:`Delete ${row.reference||'this order'} and its linked documents? Its payment will leave active accounts. Delivered stock stays deducted.`,confirmLabel:'Delete order',variant:'danger',reasonRequired:true,onConfirm:async reason=>{
   setBusy(true);
   try{await api(`documents/${documentId}/archive`,'POST',{confirm:true,reason});records.reload();notify('Order deleted and removed from active accounts.');}
   catch(error){notify(formatAdminError(error));}
   finally{setBusy(false);}
  }});
 }
 async function submitPayment(){
  setPaymentAttempted(true);
  if(Object.values(paymentErrors).some(Boolean)){
   requestAnimationFrame(()=>document.querySelector<HTMLElement>('#payment-entry [aria-invalid="true"]')?.focus());
   return;
  }
  const saved=await save({saleId:saleId.trim(),methodId,amount,externalRef:externalRef.trim(),receivedAt:new Date().toISOString(),idempotencyKey:paymentKey,confirm:true});
  if(saved){setPaymentKey(crypto.randomUUID());setMethodId('');setAmount('');setExternalRef('');setPaymentAttempted(false);}
 }
 async function submitMethod(){
  setMethodAttempted(true);
  if(methodLabelError){requestAnimationFrame(()=>document.querySelector<HTMLElement>('[name="methodLabel"]')?.focus());return;}
  const saved=await save({code:methodCode,label:methodLabel.trim(),active:methodActive,...(methodEditing?{id:methodEditing.id,expected:{label:methodEditing.label,active:methodEditing.active}}:{})},'payment-methods');
  if(saved){setMethodEditing(null);setMethodLabel('');setMethodActive(true);setMethodAttempted(false);}
 }
 useEffect(()=>{
  if(!stockOpen)return;
  const close=(event:KeyboardEvent)=>{if(event.key==='Escape'&&!busy)setStockOpen(false);};
  window.addEventListener('keydown',close);
  const node=stockDialog.ref.current;
  if(!busy&&node&&!node.contains(document.activeElement))node.querySelector<HTMLInputElement>('input[name="stockDelta"]')?.focus();
  return()=>window.removeEventListener('keydown',close);
 },[stockOpen,busy,stockDialog.ref]);
 const selectedInventoryRow=resource==='inventory'?records.data?.find(r=>r.productId===productId):undefined;
 const selectedProductLabel=selectedInventoryRow?`${inventoryLabel(selectedInventoryRow.product,selectedInventoryRow.productId)}${selectedInventoryRow.product?.sku?` (${selectedInventoryRow.product.sku})`:''}`:stockChoice?.productId===productId?stockChoice.label:'';
 const validStock=!!productId&&/^(?:0|[1-9]\d{0,5})(?:\.\d{1,4})?$/.test(delta)&&Number(delta)>0&&reason.trim().length>=5;
 async function submitStock(){
  if(busy||!validStock)return;
  const saved=await save({productId,delta:stockAction==='remove'?'-'+delta:delta,reason:reason.trim(),idempotencyKey:stockKey});
  if(saved){setStockOpen(false);setDelta('');setReason('');}
 }
 return <><section className={resource==='inventory'?'a-panel a-stock-panel':'a-panel'}><header className="a-panel-header"><div>{resource!=='inventory'&&<p className="a-overline">PERSISTED BUSINESS RECORDS</p>}<h2>{resource==='sales'?'Recorded sales':resource==='inventory'?'Stock on hand':resource==='customers'?'Customer register':resource==='media'?'Media register':'Manual payment records'}</h2></div>{resource==='sales'&&<div className="a-register-actions"><Button secondary disabled={records.loading} onClick={records.reload}>{records.loading?'Refreshing…':'Refresh orders'}</Button></div>}</header>{resource!=='media'&&<div className="a-filters"><Field wide label={resource==='inventory'?'Search product name, SKU or slug':'Search reference, SKU or slug'}><input name="operationSearch" maxLength={120} value={query} onChange={e=>{setQuery(e.target.value);setPage(1);}}/></Field></div>}{records.loading&&<p className="a-inline-note" role="status">Loading records…</p>}{records.error&&<p className="a-form-error" role="alert">{records.error}</p>}<div className="a-table-wrap" tabIndex={0} role="region" aria-label={resource==='sales'?'Recorded sales':resource==='inventory'?'Stock on hand':resource==='customers'?'Customer register':resource==='media'?'Media register':'Manual payment records'}><table className={`a-table a-table-responsive ${resource==='inventory'?'a-stock-register':''}`}><thead><tr><th>{resource==='inventory'?'Product':'Reference / name'}</th><th>{resource==='inventory'?'On hand':'Position / status'}</th><th>Actions</th></tr></thead><tbody>{records.data?.map((row,index)=><tr key={row.id||row.productId||index} className={resource==='inventory'&&productId&&row.productId===productId?'a-row-active':''}><td data-label={resource==='inventory'?'Product':'Reference / name'}>{resource==='inventory'?<><strong>{inventoryLabel(row.product,row.productId)}</strong><small>{[row.product?.sku,inventoryCategoryPath(row.product)].filter(Boolean).join(' · ')}</small></>:<>{row.reference||row.name||row.product?.sku||row.id}<small>{row.product?.slug||row.id}</small></>}</td><td data-label={resource==='inventory'?'On hand':'Position / status'}>{resource==='inventory'?<><span className={`a-status-label ${Number(row.quantity)<=0?'status-muted':Number(row.quantity)<=Number(row.reorderPoint)?'status-warn':'status-good'}`}>{row.quantity||'0'} {row.product?.unit||'pcs'}</span><small>{Number(row.quantity)<=Number(row.reorderPoint)?'Low stock':'Available'}</small>{row.product?.stockMovements&&<details className="a-stock-history"><summary>Movements ({row.product.stockMovements.length})</summary>{row.product.stockMovements.length?<ul className="a-stock-history-list">{row.product.stockMovements.map(m=><li key={m.id}><strong>{m.quantityDelta}</strong><span>{m.reason}</span><time>{new Date(m.recordedAt).toLocaleString()}</time></li>)}</ul>:<p className="a-stock-history-empty">No stock movements yet.</p>}</details>}</>:<>{row.quantity??row.total??row.amount??row.status??'Active'}{row.total||row.amount?' BDT':''}{resource==='sales'&&<small>{row.fulfilmentStatus||row.state}</small>}{resource==='sales'&&row.allocations&&<small>{paymentPosition(row).status} - Net recorded payments {paymentPosition(row).paid} BDT {row.adjustments&&` - Return credits ${row.adjustments.credit} / Refunds ${row.adjustments.refunded} BDT`}</small>}</>}</td><td data-label="Actions"><div className="a-register-actions">{resource==='media'&&row.id&&<><a href={`/api/media/${row.id}`} target="_blank" rel="noopener noreferrer">Open file</a><small>CMS path: /api/media/{row.id}</small></>}{resource==='customers'&&hasAccess(actor,'customers.update')&&<Button secondary onClick={()=>{setCustomer(row);setName(row.name!);}}>Edit customer</Button>}{resource==='customers'&&hasAccess(actor,'customers.archive')&&<Button secondary disabled={busy} onClick={()=>void save({expectedUpdatedAt:row.updatedAt},`customers/${row.id}/archive`)}>Archive customer</Button>}{resource==='inventory'&&hasAccess(actor,'inventory.update')&&<Button secondary disabled={busy} onClick={()=>{const label=`${inventoryLabel(row.product,row.productId)}${row.product?.sku?` (${row.product.sku})`:''}`;setProductId(row.productId!);setStockChoice({productId:row.productId!,label,quantity:row.quantity||'0',unit:row.product?.unit||'pcs'});setDelta('');setReason('');setStockAction('add');setStockKey(crypto.randomUUID());setStockOpen(true);}}>Update stock</Button>}{resource==='sales'&&hasAccess(actor,'documents.create')&&hasAccess(actor,'payments.view')&&<><Button secondary disabled={busy} onClick={()=>void save({saleId:row.id,kind:'INVOICE'},'sales/sale/document')}>Create invoice from sale</Button><Button secondary disabled={busy} onClick={()=>void save({saleId:row.id,kind:'MEMO'},'sales/sale/document')}>Create fully paid cash memo</Button></>}{resource==='sales'&&row.items&&hasAccess(actor,'sales.update')&&hasAccess(actor,'inventory.update')&&hasAccess(actor,'documents.create')&&<Button secondary onClick={()=>setDeliverySale({id:row.id!,reference:row.reference,items:row.items!})}>Record delivery</Button>}{resource==='sales'&&hasAccess(actor,'payments.create')&&<span>Use sale ID in Payments to record a receipt.</span>}{resource==='sales'&&hasAccess(actor,'documents.archive')&&row.documents?.some(document=>document.kind==='MEMO'||document.kind==='INVOICE')&&<Button secondary disabled={busy} onClick={()=>deleteOrder(row)}>Delete order</Button>}{resource==='payments'&&hasAccess(actor,'documents.create')&&row.allocations?.map(a=><Button key={a.saleId} secondary disabled={busy} onClick={()=>void save({paymentId:row.id,saleId:a.saleId},'payments/payment/receipt')}>Create receipt draft</Button>)}</div></td></tr>)}</tbody></table></div>{!records.loading&&!records.data?.length&&<p className="a-table-empty">No records available.</p>}<footer className="a-pagination"><span>Page {page}</span><div><Button secondary disabled={page===1||records.loading} onClick={()=>setPage(page-1)}>Previous records</Button><Button secondary disabled={records.data?.length!==20||records.loading} onClick={()=>setPage(page+1)}>Next records</Button></div></footer></section>
 {resource==='customers'&&(hasAccess(actor,'customers.create')||hasAccess(actor,'customers.update'))&&<section className="a-panel a-panel-pad"><h2>{customer?'Edit customer':'Add a customer'}</h2><Field label="Customer / company name"><input name="opCustomerName" value={name} maxLength={200} onChange={e=>setName(e.target.value)}/></Field><div className="a-register-actions"><Button disabled={busy||!name.trim()||!hasAccess(actor,`customers.${customer?'update':'create'}`)} onClick={()=>void save({name,...(customer?{id:customer.id,expectedUpdatedAt:customer.updatedAt}:{})},resource,customer?'PUT':'POST')}>Save customer</Button><Button secondary onClick={()=>{setCustomer(null);setName('');}}>Clear selection</Button></div></section>}

 {resource==='inventory'&&stockOpen&&stockChoice&&hasAccess(actor,'inventory.update')&&<div className="a-modal-backdrop" onClick={event=>{if(event.target===event.currentTarget&&!busy)setStockOpen(false);}}>
  <section {...stockDialog} className="a-modal a-stock-modal" role="dialog" aria-modal="true" aria-labelledby={stockTitle} onKeyDown={event=>{stockDialog.onKeyDown(event);if(event.key==='Escape'&&!busy){event.stopPropagation();setStockOpen(false);}}}>
   <header><h2 id={stockTitle}>Update stock</h2><Button secondary disabled={busy} onClick={()=>setStockOpen(false)}>Close</Button></header>
   <form onSubmit={event=>{event.preventDefault();void submitStock();}}>
    <div className="a-stock-modal-product"><strong>{selectedProductLabel}</strong><span>On hand: {stockChoice.quantity} {stockChoice.unit}</span></div>
    <div className="a-form-grid">
     <Field label="Action"><select name="stockAction" disabled={busy} value={stockAction} onChange={event=>setStockAction(event.target.value)}><option value="add">Add stock</option><option value="remove">Remove stock</option></select></Field>
     <Field label="Quantity"><input name="stockDelta" disabled={busy} required type="number" min="0.0001" max="999999.9999" step="0.0001" placeholder="e.g. 10" value={delta} onChange={event=>setDelta(event.target.value)}/></Field>
     <Field wide label="Reason"><textarea name="stockReason" disabled={busy} required minLength={5} maxLength={500} rows={3} placeholder="e.g. Supplier restock or count correction" value={reason} onChange={event=>setReason(event.target.value)}/></Field>
    </div>
    <footer className="a-modal-footer"><Button secondary disabled={busy} onClick={()=>setStockOpen(false)}>Cancel</Button><button type="submit" className="a-button" disabled={busy||!validStock}>{busy?'Saving…':'Save stock'}</button></footer>
   </form>
  </section>
 </div>}
 {resource==='payments'&&hasAccess(actor,'payments.create')&&<section id="payment-entry" className="a-panel a-panel-pad a-payment-entry" aria-labelledby="payment-entry-title">
  <div className="a-payment-entry-head">
   <div><h2 id="payment-entry-title">Record a received payment</h2><p>Match the invoice sale, method, amount, and external evidence before saving.</p></div>
   <span className="a-status-label status-muted">Manual record</span>
  </div>
  <div className="a-form-grid">
   <Field label="Committed sale ID" error={paymentError('saleId')}><input name="paymentSaleId" value={saleId} aria-invalid={Boolean(paymentError('saleId'))} maxLength={200} onChange={e=>{setSaleId(e.target.value);setPaymentKey(crypto.randomUUID());}}/></Field>
   <Field label="Payment method" error={paymentError('methodId')}><select name="paymentMethodId" value={methodId} disabled={busy||methods.loading||Boolean(methods.error)} aria-invalid={Boolean(paymentError('methodId'))} onChange={e=>{setMethodId(e.target.value);setPaymentKey(crypto.randomUUID());}}><option value="">{methods.loading?'Loading methods…':'Select active method'}</option>{methods.data?.filter(m=>m.active).map(m=><option key={m.id} value={m.id}>{m.label}</option>)}</select></Field>
   <Field label="Amount · BDT" error={paymentError('amount')}><input name="paymentAmount" inputMode="decimal" aria-invalid={Boolean(paymentError('amount'))} placeholder="0.00" value={amount} onChange={e=>{setAmount(e.target.value);setPaymentKey(crypto.randomUUID());}}/></Field>
   <Field label="External transaction / evidence reference" error={paymentError('externalRef')}><input name="paymentExternalRef" value={externalRef} aria-invalid={Boolean(paymentError('externalRef'))} maxLength={200} onChange={e=>{setExternalRef(e.target.value);setPaymentKey(crypto.randomUUID());}}/></Field>
  </div>
  {paymentAttempted&&Object.values(paymentErrors).some(Boolean)&&<p className="a-validation a-payment-validation" role="alert">Review the highlighted payment fields before saving.</p>}
  <div className="a-payment-entry-foot"><p>Records an allocation against a committed sale. No money is collected or transferred here; overpayments are rejected.</p><Button disabled={busy} onClick={()=>void submitPayment()}>{busy?'Saving payment…':'Record received payment'}</Button></div>
  {methods.error&&<p className="a-validation" role="alert">Payment methods could not load: {methods.error}</p>}{!methods.loading&&!methods.error&&!methods.data?.some(m=>m.active)&&<p className="a-support">No active payment method is available. Enable one below before recording payments.</p>}
 </section>}
 {resource==='payments'&&hasAccess(actor,'payments.manage')&&<section className="a-panel a-panel-pad a-payment-methods" aria-labelledby="payment-methods-title">
  <h2 id="payment-methods-title">Manual payment methods</h2>
  <p className="a-support">Keep the methods available for new payment records up to date.</p>
  <div className="a-form-grid">
   <Field label="Method"><select name="methodCode" disabled={!!methodEditing} value={methodCode} onChange={e=>setMethodCode(e.target.value)}>{standardPaymentMethods.map(m=><option key={m.code} value={m.code}>{m.label}</option>)}</select></Field>
   <Field label="Display label" error={methodAttempted||methodLabel?methodLabelError:undefined}><input name="methodLabel" value={methodLabel} aria-invalid={Boolean((methodAttempted||methodLabel)&&methodLabelError)} onChange={e=>setMethodLabel(e.target.value)} maxLength={80}/></Field>
   <label className="a-wide"><input name="methodActive" type="checkbox" checked={methodActive} onChange={e=>setMethodActive(e.target.checked)}/>Method active for new payments</label>
  </div>
  <div className="a-register-actions"><Button disabled={busy} onClick={()=>void submitMethod()}>{busy?'Saving method…':'Save manual method'}</Button><Button secondary onClick={()=>{setMethodEditing(null);setMethodLabel('');setMethodActive(true);setMethodAttempted(false);}}>New method</Button></div>
  <h3>Existing methods</h3>
  {methods.data&&methods.data.length>0?<ul className="a-record-list a-activity-list">{methods.data.map(m=><li key={m.id}><span><strong>{m.label}</strong> · {m.active?'Active':'Inactive'}</span><Button secondary onClick={()=>{setMethodEditing(m);setMethodCode(m.code);setMethodLabel(m.label);setMethodActive(m.active);setMethodAttempted(false);}}>Edit method</Button></li>)}</ul>:!methods.loading&&<p className="a-support">No payment methods configured yet.</p>}
 </section>}
 {deliverySale&&resource==='sales'&&<LiveDelivery key={deliverySale.id} sale={deliverySale} notify={notify} reload={()=>{records.reload();setDeliverySale(null);}}/>}
 {resource==='media'&&<LiveMedia actor={actor} notify={notify} reload={records.reload}/>}
 </>;
}
