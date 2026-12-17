"use client";
import dynamic from 'next/dynamic';
import Link from 'next/link';
import {useCallback,useEffect,useState} from 'react';
import {Dashboard, type LiveDashboardData} from './dashboard';
import {WorkspaceKpiSkeleton} from './workspace-skeleton';
import type {RequestRow} from './live-requests';
import {workspaceModules} from '@/lib/business/modules';
import {PlannedModule} from './module-pages';
import {canOpenModule} from '@/lib/business/workspace-access';

import {hasAccess,type AccessProfile} from '@/lib/business/access';
import {companySettings} from '@/lib/business/company-settings';
import {dictionaries} from '@/lib/i18n';
import {requestCopy} from '@/lib/request-copy';
import {englishContent} from '@/lib/business/english-content';
import type {InfoPageKey} from '@/lib/info-routes';

import {useAdministrationConfirmation} from "./administration-confirmation";
import {useConfirm} from "./confirm-dialog";
import {formatAdminError} from "@/lib/admin/format-error";
import {api,useRemote} from './live-api';
import {Button,download} from './ui';
import {CommercialTabs} from './commercial-tabs';
import {reportModules} from '@/lib/business/reporting';
import type {AccountAvatar} from '@/lib/business/administration';

const ModuleLoading=()=><section className="a-panel a-panel-pad" role="status">Loading module…</section>;
const LiveEditorial=dynamic(()=>import('./live-editorial').then(m=>m.LiveEditorial),{loading:ModuleLoading});
const LiveCertificates=dynamic(()=>import('./live-certificates').then(m=>m.LiveCertificates),{loading:ModuleLoading});
const LiveProjects=dynamic(()=>import('./live-projects').then(m=>m.LiveProjects),{loading:ModuleLoading});
const LiveCatalog=dynamic(()=>import('./live-catalog').then(m=>m.LiveCatalog),{loading:ModuleLoading});
const LiveCategories=dynamic(()=>import('./live-catalog').then(m=>m.LiveCategories),{loading:ModuleLoading});
const LiveAccess=dynamic(()=>import('./live-access-fields').then(m=>m.LiveAccess),{loading:ModuleLoading});
const LiveContentPreview=dynamic(()=>import('./live-content-preview').then(m=>m.LiveContentPreview));
const LiveContentFields=dynamic(()=>import('./live-content-fields').then(m=>m.LiveContentFields));
const LiveOperations=dynamic(()=>import('./live-operations').then(m=>m.LiveOperations),{loading:ModuleLoading});
const LiveServices=dynamic(()=>import('./live-services').then(m=>m.LiveServices),{loading:ModuleLoading});
const LiveCommercial=dynamic(()=>import('./live-commercial').then(m=>m.LiveCommercial),{loading:ModuleLoading});
const LiveRequests=dynamic(()=>import('./live-requests').then(m=>m.LiveRequests),{loading:ModuleLoading});
const LiveCustomers=dynamic(()=>import('./live-customers').then(m=>m.LiveCustomers),{loading:ModuleLoading});
const LiveCareers=dynamic(()=>import('./live-careers').then(m=>m.LiveCareers),{loading:ModuleLoading});
const LiveNotifications=dynamic(()=>import('./live-notifications').then(m=>m.LiveNotifications),{loading:ModuleLoading});
const ActivityHistory=dynamic(()=>import('./administration-history').then(m=>m.ActivityHistory),{loading:ModuleLoading});
const InfoEditor=dynamic(()=>import('./info-editor').then(m=>m.InfoEditor),{loading:ModuleLoading});
const HomepageEditor=dynamic(()=>import('./homepage-editor').then(m=>m.HomepageEditor),{loading:ModuleLoading});
const ContactInfoEditor=dynamic(()=>import('./homepage-editor').then(m=>m.ContactInfoEditor),{loading:ModuleLoading});
const BusinessSettings=dynamic(()=>import('./administration-settings').then(m=>m.BusinessSettings),{loading:ModuleLoading});
const LiveDocumentTerms=dynamic(()=>import('./live-document-settings').then(m=>m.LiveDocumentTerms),{loading:ModuleLoading});
const StaffProfile=dynamic(()=>import('./staff-profile').then(m=>m.StaffProfile),{loading:ModuleLoading});
const LiveReturns=dynamic(()=>import('./live-returns').then(m=>m.LiveReturns),{loading:ModuleLoading});
const LiveApplications=dynamic(()=>import('./live-applications').then(m=>m.LiveApplications),{loading:ModuleLoading});
const LiveReports=dynamic(()=>import('./live-reports').then(m=>m.LiveReports),{loading:ModuleLoading});
type Row={id:string;revision:number;slug:string;status:string;draft:unknown};
export function ConnectedContent({actor,section,notify,locale,initialDashboard,initialReports,infoPage,onAvatarChange}:{actor:AccessProfile;section:string;notify:(s:string)=>void;initialDashboard?:LiveDashboardData;initialReports?:import('@/lib/business/reporting').BusinessReportOverview;locale:'en';infoPage:InfoPageKey;onAvatarChange?:(avatar:AccountAvatar)=>void}){
 if(!canOpenModule(actor,section))return <section className="a-panel a-panel-pad"><h2>Access unavailable</h2><p>Your current permissions do not allow this module.</p></section>;
 if(section==='profile')return <StaffProfile actor={actor} notify={notify} onAvatarChange={onAvatarChange}/>;
 if(section==='users')return <LiveAccess locale={locale} actor={actor} notify={notify}/>;
 if(section==='audit-logs')return <ActivityHistory/>;
 if(section==='settings')return <BusinessSettings locale={locale} actor={actor} notify={notify} onAvatarChange={onAvatarChange}/>;
 if(section==='info')return <><InfoEditor actor={actor} notify={notify} page={infoPage}/>{infoPage==='terms'&&hasAccess(actor,'company.view')&&<LiveDocumentTerms actor={actor} notify={notify}/>}</>;
 if(section==='homepage')return <HomepageEditor actor={actor} locale={locale} notify={notify}/>;
 if(section==='contact')return <ContactInfoEditor actor={actor} locale={locale} notify={notify}/>;
 if(['sales-documents','quotation-register','sales-memos','invoices'].includes(section))return <div className="a-live-content"><CommercialTabs actor={actor} initialSection={section}>
  {tab=><LiveCommercial key={tab} section={tab} actor={actor} notify={notify} locale={locale}/>}
 </CommercialTabs></div>;
 return <div className="a-live-content">{(section==='reviews'||section==='navigation')?<LiveEditorial key={section} section={section} actor={actor} notify={notify}/>:section==='certificates'?<LiveCertificates actor={actor} notify={notify}/>:section==='returns'?<LiveReturns actor={actor} notify={notify}/>:section==='applications'?<LiveApplications actor={actor} notify={notify}/>:section==='operations'?<LiveRequests section="site-visits" actor={actor} notify={notify}/>:(reportModules[section]||section==='exports')?<LiveReports key={section} actor={actor} section={section} initial={section==="exports"?initialReports:undefined}/>:section==='translations'?<PageEditors actor={actor} notify={notify}/>:section==='footer'?<Content section="company" actor={actor} notify={notify}/>:section==='notifications'?<LiveNotifications/>:section==='careers'?<LiveCareers actor={actor} notify={notify}/>:section==='service-categories'?<LiveCategories actor={actor} notify={notify}/>:['dashboard','sales-analytics','financial-reports','quotation-analytics','customer-analytics','exports'].includes(section)?<ConnectedDashboard actor={actor} initialDashboard={initialDashboard}/>:['quotations','quotation-register','memo-studio','sales-memos','invoices','documents'].includes(section)?<LiveCommercial key={section} section={section} actor={actor} notify={notify} locale={locale}/>:section==='customers'?<LiveCustomers actor={actor} notify={notify}/>:['orders','payments','inventory'].includes(section)?<LiveOperations key={section} actor={actor} section={section} notify={notify}/>:['services','product-service-mapping'].includes(section)?<LiveServices actor={actor} notify={notify}/>:['products','collections','private-pricing'].includes(section)?<LiveCatalog actor={actor} notify={notify}/>:section==='categories'?<LiveCategories actor={actor} notify={notify}/>:['projects','clients','partners'].includes(section)?<LiveProjects key={section} actor={actor} notify={notify} view={section as 'projects'|'clients'|'partners'}/>:['requests','consultations','bookings','site-visits'].includes(section)?<LiveRequests key={section} section={section} actor={actor} notify={notify}/>:section==='activities'?<Audit/>:<><PlannedModule module={workspaceModules.find(m=>m.id===section)!}/><p className="a-support">Unavailable for operational use. No sales, payments, inventory, or email actions are enabled.</p></>}</div>;
}
function ConnectedDashboard({actor,initialDashboard}:{actor:AccessProfile;initialDashboard?:LiveDashboardData}){
 const [days,setDays]=useState('30'),[exportError,setExportError]=useState('');
 const remote=useRemote<LiveDashboardData>('dashboard?days='+days,initialDashboard?{path:'dashboard?days=30',data:initialDashboard}:undefined);
 const requestsRemote=useRemote<RequestRow[]>(hasAccess(actor,'requests.view')?'requests?page=1&active=true':null);
 const {reload:reloadDashboard}=remote,{reload:reloadRequests}=requestsRemote;
 const refresh=useCallback(()=>{reloadDashboard();reloadRequests();},[reloadDashboard,reloadRequests]);
 useEffect(()=>{
  const refreshVisible=()=>{if(document.visibilityState==='visible')refresh();};
  const timer=window.setInterval(refreshVisible,30000);
  window.addEventListener('focus',refreshVisible);
  document.addEventListener('visibilitychange',refreshVisible);
  return()=>{window.clearInterval(timer);window.removeEventListener('focus',refreshVisible);document.removeEventListener('visibilitychange',refreshVisible);};
 },[refresh]);
 if(remote.error)return <section className="a-panel a-panel-pad" role="alert"><h2>Dashboard unavailable</h2><p>{remote.error}</p><div className="a-register-actions"><Button secondary onClick={refresh}>Retry</Button></div></section>;
 if(!remote.data)return <div role="status"><span className="a-sr">Loading business overview…</span><WorkspaceKpiSkeleton/></div>;
 return <><section className="a-section-tools"><label>Revenue period<select name="days" aria-label="Revenue period" value={days} onChange={e=>setDays(e.target.value)}>{['7','30','90'].map(d=><option key={d} value={d}>Last {d} days</option>)}</select></label><Button secondary disabled={remote.loading||requestsRemote.loading} onClick={refresh}>{remote.loading||requestsRemote.loading?'Refreshing…':'Refresh dashboard'}</Button><span className="a-support">Refreshes every 30 seconds while visible.</span>{hasAccess(actor,'reports.view')&&<Link className="a-button a-button-secondary" href="/admin/exports">Reports and exports</Link>}{hasAccess(actor,'reports.export')&&<Button secondary onClick={()=>void fetch('/api/admin/reports?days='+days+'&format=csv').then(async response=>{if(!response.ok)throw Error('Report export unavailable');download('aia-recorded-revenue.csv',await response.text(),'text/csv;charset=utf-8');}).catch(()=>setExportError('Report export failed. Check your permission or retry.'))}>Export recorded revenue CSV</Button>}</section>{exportError&&<p role="alert">{exportError}</p>}<Dashboard actor={actor} liveRequests={requestsRemote.data||[]} requestsLoading={requestsRemote.loading} requestsError={requestsRemote.error} navigate={(id,query)=>{if(canOpenModule(actor,id)){const kind=['quotations','quotation-register'].includes(id)?'quotation':['memo-studio','sales-memos'].includes(id)?'memo':id==='invoices'?'invoice':'';const target=kind?'sales-documents':id;const params=new URLSearchParams((query||'').replace(/^\?/,''));if(kind)params.set('kind',kind);history.pushState({},'',`/admin/${target}${params.size?`?${params}`:''}`);dispatchEvent(new PopStateEvent('popstate'));window.scrollTo(0,0);}}} dataset={{sales:[],products:[],requests:[],quotations:[],customers:[],services:[],commercialDocuments:[]}} products={[]} live={remote.data}/></>;
}
function Audit(){const remote=useRemote<{id:string;action:string;entityType:string;createdAt:string;metadata?:{reason?:string;excludedPaidAmount?:string}}[]>('audit');return <section className="a-panel a-panel-pad"><h2>Audit history</h2>{remote.error&&<p role="alert">{remote.error}</p>}{remote.data&&remote.data.length>0&&<ul className="a-record-list a-activity-list">{remote.data.map(r=><li key={r.id}><span><strong>{r.action}</strong> · {r.entityType}{r.metadata?.reason&&<small>Reason: {r.metadata.reason}</small>}{r.action==='sale.void'&&r.metadata?.excludedPaidAmount&&<small>Excluded from active accounts: BDT {r.metadata.excludedPaidAmount}</small>}</span><span className="a-activity-meta">{new Date(r.createdAt).toLocaleString()}</span></li>)}</ul>}{!remote.loading&&!remote.data?.length&&<p className="a-support">No audit records available.</p>}</section>;}
function Content({section,actor,notify}:{section:string;actor:AccessProfile;notify:(s:string)=>void}){
 const confirm=useAdministrationConfirmation();
 const confirmAction=useConfirm();
 const remote=useRemote<Row[]|Row|null>(section==='company'?'company':`content?slug=${section}`);const [text,setText]=useState<string|null>(null),[busy,setBusy]=useState(false);
 const row=Array.isArray(remote.data)?remote.data[0]:remote.data;
 const emptyCopy={hiddenSections:[]};
 const pageDefaults:Record<string,{title:string;copy:Record<string,string>}>=
  {
   home:{title:'Home',copy:Object.fromEntries(Object.entries(dictionaries.en).filter(([k,v])=>typeof v==='string'&&['heroTitle','heroAccent','heroDescription','intro'].includes(k))) as Record<string,string>},
   products:{title:'Explore our products.',copy:{title:'Explore our products.',catalogIntro:'',searchPlaceholder:dictionaries.en.searchPlaceholder,productsPerPage:'6'}},
   cart:{title:requestCopy('en').cart,copy:{title:requestCopy('en').cart,cartNote:requestCopy('en').cartNote}},
   request:{title:requestCopy('en').consultation,copy:{localOnly:requestCopy('en').localOnly}},
  };
 const def=pageDefaults[section];
 const initial=section==='company'?{revision:row?.revision||0,name:companySettings.name,address:companySettings.contact.address,phone:companySettings.contact.phone,email:companySettings.contact.email,whatsapp:companySettings.contact.whatsapp,logo:companySettings.logos.header.light.src,socialLinks:companySettings.socialLinks}:{slug:section,kind:'PAGE',revision:0,title:{en:def?.title||(section==='about'?'About AIA':section)},body:{en:{copy:def?.copy||(Object.fromEntries(Object.entries(dictionaries.en).filter(([k,v])=>typeof v==='string'&&k.startsWith(section)))),...emptyCopy}},seo:{en:{title:'',description:''}}};
 const value=text??JSON.stringify(englishContent({...((row?.draft as object)||initial),...(row?{revision:row.revision,...(section==='company'?{}:{id:row.id})}:{})}),null,2);
 async function performSave(publish:boolean){
  if(busy)return;
  if(section==='company'){
   let data:Record<string,unknown>;
   try{data=JSON.parse(value);delete data.heroYoutubeUrl;}catch{notify('Please review the company details before saving.');return;}
   confirm({
    summary:publish?'Publish the company profile':'Save the company profile draft',
    run:async mfaCode=>{
     await api(publish?'company/company/publish':'company','POST',{...data,mfaCode});
     setText(null);remote.reload();notify(publish?'Company profile published to the website.':'Company profile draft saved.');
    },
   });
   return;
  }
  setBusy(true);
  try{
   const data=JSON.parse(value);
   const saved=await api<Row>('content',data.id?'PUT':'POST',data);
   if(publish)await api(`content/${saved.id}/publish`,'POST',{revision:saved.revision});
   setText(null);remote.reload();notify(publish?'Published to the live website.':'Draft saved. Changes stay private until published.');
  }catch(e){notify(formatAdminError(e));}finally{setBusy(false);}
 }
 function save(publish:boolean){
  if(publish&&section!=='company'){
   confirmAction({
    title:'Publish page to live website?',
    message:'Are you sure you want to publish these changes? They will become visible on the public website immediately.',
    confirmLabel:'Publish',
    onConfirm:()=>performSave(true),
   });
   return;
  }
  void performSave(publish);
 }
 const resource=section==='company'?'company':'content';
 return <section className="a-panel a-panel-pad a-cms-panel">
  <div className="a-cms-panel-head">
   <h2>{section==='company'?'Footer & Company Profile':'Website page editor'}</h2>
   <p className="a-support">{section==='company'?'Manage the company name, contact details, social links, address, and logo shown in the website footer and documents.':'Edit website content below.'}</p>
  </div>
  {remote.error&&<p role="alert">{remote.error}</p>}
  {remote.loading&&<p role="status" className="a-support">Loading…</p>}
  <details className="a-cms-preview-toggle"><summary>Preview draft</summary><p className="a-support">Private draft preview. Publishing is a separate step.</p><LiveContentPreview value={value} company={section==='company'}/></details>
  <LiveContentFields value={value} company={section==='company'} actor={actor} onChange={setText}/>
  <div className="a-register-actions a-cms-actions">
   <Button secondary disabled={busy||remote.loading||!hasAccess(actor,`${resource}.${resource==='company'||row?'update':'create'}`)} onClick={()=>save(false)}>{busy?'Saving…':'Save draft'}</Button>
   <Button disabled={busy||remote.loading||!hasAccess(actor,`${resource}.publish`)} onClick={()=>save(true)}>{busy?'Publishing…':'Save and publish'}</Button>
   {section!=='company'&&section!=='home'&&row&&<Button secondary disabled={busy||!hasAccess(actor,'content.publish')} onClick={()=>confirmAction({title:'Unpublish this page?',message:'Are you sure you want to unpublish this page? It will no longer appear as published custom content.',confirmLabel:'Unpublish',variant:'danger',onConfirm:async()=>{await api(`content/${row.id}/unpublish`,'POST',{revision:row.revision});remote.reload();notify('Page unpublished.');}})}>Unpublish</Button>}
  </div>
 </section>;
}

function PageEditors({actor,notify}:{actor:AccessProfile;notify:(s:string)=>void}){const [page,setPage]=useState('home');return <><section className="a-section-tools"><label>Website page<select name="websitePage" value={page} onChange={e=>setPage(e.target.value)}>{['home','products','cart','request','contact','careers'].map(p=><option key={p}>{p}</option>)}</select></label></section><Content key={page} section={page} actor={actor} notify={notify}/></>;}
