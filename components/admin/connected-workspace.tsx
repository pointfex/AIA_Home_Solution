"use client";
import dynamic from 'next/dynamic';
import {useState} from 'react';
import {Dashboard, type LiveDashboardData} from './dashboard';
import {workspaceModules} from '@/lib/business/modules';
import {PlannedModule} from './module-pages';
import {canOpenModule} from '@/lib/business/workspace-access';

import {hasAccess,type AccessProfile} from '@/lib/business/access';
import {companySettings} from '@/lib/business/company-settings';
import {dictionaries} from '@/lib/i18n';

import {useAdministrationConfirmation} from "./administration-confirmation";
import {api,useRemote} from './live-api';
import {Button,download} from './ui';
import {reportModules} from '@/lib/business/reporting';

const ModuleLoading=()=><section className="a-panel a-panel-pad" role="status">Loading module…</section>;
const LiveEditorial=dynamic(()=>import('./live-editorial').then(m=>m.LiveEditorial),{loading:ModuleLoading});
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
const BusinessSettings=dynamic(()=>import('./administration-settings').then(m=>m.BusinessSettings),{loading:ModuleLoading});
const LiveTasks=dynamic(()=>import('./live-tasks').then(m=>m.LiveTasks),{loading:ModuleLoading});
const LiveReturns=dynamic(()=>import('./live-returns').then(m=>m.LiveReturns),{loading:ModuleLoading});
const LiveApplications=dynamic(()=>import('./live-applications').then(m=>m.LiveApplications),{loading:ModuleLoading});
const LiveEmailManagement=dynamic(()=>import('./live-email-management').then(m=>m.LiveEmailManagement),{loading:ModuleLoading});
const LiveReports=dynamic(()=>import('./live-reports').then(m=>m.LiveReports),{loading:ModuleLoading});
type Row={id:string;revision:number;slug:string;status:string;draft:unknown};
export function ConnectedContent({actor,section,notify,locale}:{actor:AccessProfile;section:string;notify:(s:string)=>void;locale:'en'|'bn'}){
 if(!canOpenModule(actor,section))return <section className="a-panel a-panel-pad"><h2>Access unavailable</h2><p>Your current permissions do not allow this module.</p></section>;
 if(section==='users')return <LiveAccess locale={locale} actor={actor} notify={notify}/>;
 if(section==='audit-logs')return <ActivityHistory/>;
 if(section==='settings')return <BusinessSettings locale={locale} actor={actor} notify={notify}/>;
 const contentSection=section==='homepage'?'home':section;
 return <div className="a-live-content">{(section==='reviews'||section==='navigation')?<LiveEditorial key={section} section={section} actor={actor} notify={notify}/>:section==='tasks'?<LiveTasks actor={actor} notify={notify}/>:section==='returns'?<LiveReturns actor={actor} notify={notify}/>:section==='applications'?<LiveApplications actor={actor} notify={notify}/>:['email','templates','dispatch'].includes(section)?<LiveEmailManagement actor={actor} section={section} notify={notify}/>:section==='operations'?<LiveRequests section="site-visits" actor={actor} notify={notify}/>:(reportModules[section]||section==='exports')?<LiveReports key={section} actor={actor} section={section}/>:['seo','translations'].includes(section)?<PageEditors actor={actor} notify={notify}/>:section==='footer'?<Content section="company" actor={actor} notify={notify}/>:section==='notifications'?<LiveNotifications/>:section==='careers'?<LiveCareers actor={actor} notify={notify}/>:section==='service-categories'?<LiveCategories actor={actor} notify={notify}/>:['dashboard','sales-analytics','financial-reports','quotation-analytics','customer-analytics','exports'].includes(section)?<ConnectedDashboard actor={actor}/>:['quotations','quotation-register','memo-studio','sales-memos','invoices','documents'].includes(section)?<LiveCommercial key={section} section={section} actor={actor} notify={notify} locale={locale}/>:section==='customers'?<LiveCustomers actor={actor} notify={notify}/>:['orders','payments','inventory','media'].includes(section)?<LiveOperations key={section} actor={actor} section={section} notify={notify}/>:['services','product-service-mapping'].includes(section)?<LiveServices actor={actor} notify={notify}/>:['products','collections','private-pricing'].includes(section)?<LiveCatalog actor={actor} notify={notify}/>:section==='categories'?<LiveCategories actor={actor} notify={notify}/>:section==='projects'?<LiveProjects actor={actor} notify={notify}/>:['requests','consultations','bookings','site-visits'].includes(section)?<LiveRequests key={section} section={section} actor={actor} notify={notify}/>:section==='activities'?<Audit/>:['homepage','about','contact'].includes(section)?<Content key={section} section={contentSection} actor={actor} notify={notify}/>:<><PlannedModule module={workspaceModules.find(m=>m.id===section)!}/><p className="a-support">Unavailable for operational use. No sales, payments, inventory, or email actions are enabled.</p></>}</div>;
}
function ConnectedDashboard({actor}:{actor:AccessProfile}){
 const [days,setDays]=useState('30'),[exportError,setExportError]=useState('');
 const remote=useRemote<LiveDashboardData>('dashboard?days='+days);
 if(remote.error)return <section className="a-panel a-panel-pad" role="alert"><h2>Dashboard unavailable</h2><p>{remote.error}</p><div className="a-register-actions"><Button secondary onClick={remote.reload}>Retry</Button></div></section>;
 if(!remote.data)return <section className="a-panel a-panel-pad" role="status">Loading authorized PostgreSQL indicators…</section>;
 return <><section className="a-section-tools"><label>Revenue period<select name="days" aria-label="Revenue period" value={days} onChange={e=>setDays(e.target.value)}>{['7','30','90'].map(d=><option key={d} value={d}>Last {d} days</option>)}</select></label>{hasAccess(actor,'reports.export')&&<Button secondary onClick={()=>void fetch('/api/admin/reports?days='+days+'&format=csv').then(async response=>{if(!response.ok)throw Error('Report export unavailable');download('aia-recorded-revenue.csv',await response.text(),'text/csv;charset=utf-8');}).catch(()=>setExportError('Report export failed. Check your permission or retry.'))}>Export recorded revenue CSV</Button>}</section>{exportError&&<p role="alert">{exportError}</p>}<Dashboard navigate={id=>{if(canOpenModule(actor,id)){history.pushState({},'',location.pathname.replace(/[^/]+$/,id));dispatchEvent(new PopStateEvent('popstate'));window.scrollTo(0,0);}}} dataset={{sales:[],products:[],requests:[],quotations:[],customers:[],services:[],commercialDocuments:[]}} products={[]} live={remote.data}/></>;
}
function Audit(){const remote=useRemote<{id:string;action:string;entityType:string;createdAt:string}[]>('audit');return <section className="a-panel a-panel-pad"><h2>Audit history</h2>{remote.error&&<p role="alert">{remote.error}</p>}{remote.data&&remote.data.length>0&&<ul className="a-record-list a-activity-list">{remote.data.map(r=><li key={r.id}><span><strong>{r.action}</strong> · {r.entityType}</span><span className="a-activity-meta">{new Date(r.createdAt).toLocaleString()}</span></li>)}</ul>}{!remote.loading&&!remote.data?.length&&<p className="a-support">No audit records available.</p>}</section>;}
function Content({section,actor,notify}:{section:string;actor:AccessProfile;notify:(s:string)=>void}){
 const confirm=useAdministrationConfirmation();
 const remote=useRemote<Row[]|Row|null>(section==='company'?'company':`content?slug=${section}`);const [text,setText]=useState<string|null>(null),[busy,setBusy]=useState(false);
 const row=Array.isArray(remote.data)?remote.data[0]:remote.data;
 const initial=section==='company'?{revision:row?.revision||0,name:companySettings.name,address:companySettings.contact.address,phone:companySettings.contact.phone,email:companySettings.contact.email,whatsapp:companySettings.contact.whatsapp,logo:companySettings.logos.header.light.src,socialLinks:companySettings.socialLinks}:{slug:section,kind:'PAGE',revision:0,title:{en:section==='home'?'Home':'About AIA',bn:''},body:{en:{copy:Object.fromEntries(Object.entries(dictionaries.en).filter(([k,v])=>typeof v==='string'&&(section==='home'?['heroTitle','heroAccent','heroDescription','intro'].includes(k):k.startsWith(section)))),hiddenSections:[]},bn:{copy:Object.fromEntries(Object.entries(dictionaries.bn).filter(([k,v])=>typeof v==='string'&&(section==='home'?['heroTitle','heroDescription','intro'].includes(k):k.startsWith('about')))),hiddenSections:[]}},seo:{en:{title:'',description:''},bn:{title:'',description:''}}};
 const value=text??JSON.stringify({...((row?.draft as object)||initial),...(row?{revision:row.revision,...(section==='company'?{}:{id:row.id})}:{})},null,2);
 async function save(publish:boolean){
  if(busy)return;
  if(section==='company'){
   let data:Record<string,unknown>;
   try{data=JSON.parse(value);}catch{notify('Check the company details before saving.');return;}
   confirm({
    summary:publish?'Publish the company profile':'Save the company profile draft',
    run:async mfaCode=>{
     await api(publish?'company/company/publish':'company','POST',{...data,mfaCode});
     setText(null);remote.reload();notify(publish?'Company profile published.':'Company profile draft saved.');
    },
   });
   return;
  }
  setBusy(true);
  try{
   const data=JSON.parse(value);
   const saved=await api<Row>('content',data.id?'PUT':'POST',data);
   if(publish)await api(`content/${saved.id}/publish`,'POST',{revision:saved.revision});
   setText(null);remote.reload();notify(publish?'Published. Public website cache invalidated.':'Draft saved to PostgreSQL.');
  }catch(e){notify((e as Error).message);}finally{setBusy(false);}
 }
 const resource=section==='company'?'company':'content';
 return <section className="a-panel a-panel-pad"><h2>{section==='about'?'About page and CEO information':'Publication editor'}</h2><p>Edit website content below. Draft changes stay private until published. Use verified company and leadership details.</p>{remote.error&&<p role="alert">{remote.error}</p>}<details><summary>Preview draft</summary><p>Private draft preview. Publishing is a separate action.</p><LiveContentPreview value={value} company={section==='company'}/></details><LiveContentFields value={value} company={section==='company'} onChange={setText}/><details><summary>Advanced content settings</summary><label>Structured content<textarea name="structuredContent" aria-label="Structured content" rows={24} spellCheck={false} value={value} onChange={e=>setText(e.target.value)}/></label></details><div className="a-register-actions"><Button disabled={busy||remote.loading||!hasAccess(actor,`${resource}.${resource==='company'||row?'update':'create'}`)} onClick={()=>void save(false)}>Save draft</Button><Button disabled={busy||remote.loading||!hasAccess(actor,`${resource}.publish`)} onClick={()=>void save(true)}>Save and publish</Button>{section!=='company'&&row&&<Button secondary disabled={busy||!hasAccess(actor,'content.publish')} onClick={()=>void api(`content/${row.id}/unpublish`,'POST',{revision:row.revision}).then(()=>{remote.reload();notify('Page unpublished.');}).catch(e=>notify(e.message))}>Unpublish</Button>}</div></section>;
}

function PageEditors({actor,notify}:{actor:AccessProfile;notify:(s:string)=>void}){const [page,setPage]=useState('home');return <><section className="a-section-tools"><label>Website page<select name="websitePage" value={page} onChange={e=>setPage(e.target.value)}>{['home','about','contact','careers'].map(p=><option key={p}>{p}</option>)}</select></label></section><Content key={page} section={page} actor={actor} notify={notify}/></>;}
