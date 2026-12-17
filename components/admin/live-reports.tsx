"use client";
import {useEffect,useMemo,useRef,useState,type FormEvent} from 'react';
import {hasAccess,type AccessProfile} from '@/lib/business/access';
import {compareReportValue,formatReportCurrency,permittedReportKinds,reportDefinitions,reportModules,reportRange,type BusinessReportOverview,type ReportData,type ReportKind,type ReportMetric} from '@/lib/business/reporting';
import {formatAdminError} from '@/lib/admin/format-error';
import {useRemote} from './live-api';
import {Button,Field,download} from './ui';
import {ReportCharts,ReportSkeleton} from './report-charts';

const sortColumns:Record<ReportKind,Record<string,string>>={
 sales:{'Sale date':'day','Committed sales':'sales','Gross sales BDT':'total'},
 payments:{'Received date':'day','Payments':'payments','Allocated receipts BDT':'total'},
 balances:{Sale:'reference',Customer:'customer','Sale date':'day','Gross sales BDT':'total','Return credits BDT':'credits','Allocated receipts BDT':'receipts','Refunds BDT':'refunds','Balance BDT':'balance'},
 requests:{'Request type':'kind','Current status':'status',Requests:'requests'},
 products:{SKU:'sku',Product:'product',Unit:'unit','Quantity sold':'quantity','Line value BDT':'value'},
 services:{Service:'service',Requests:'requests',Completed:'completed',Cancelled:'cancelled'},
 customers:{'Customer ID':'id',Customer:'name',Requests:'requests',Quotations:'quotations','Committed sales':'sales','Gross sales BDT':'total'},
 quotations:{'Request type':'kind','Latest status':'status',Quotations:'quotations','Offered total BDT':'total'},
 inventory:{SKU:'sku',Product:'product',Unit:'unit','On hand':'quantity','Reorder point':'reorder',Availability:'availability'},
 staff:{'Staff name':'name','Audit events':'events','Last activity':'latest'},
};
const isOverview=(data:ReportData):data is Extract<ReportData,{kind:'overview'}>=>data.kind==='overview';
const numberFormat=new Intl.NumberFormat('en-BD',{maximumFractionDigits:2});
const formatValue=(value:string,format:'currency'|'number')=>format==='currency'?formatReportCurrency(value):numberFormat.format(Number(value));
const isMoneyColumn=(name:string)=>/BDT|gross|credits|receipts|refunds|balance|line value|offered total/i.test(name);
const isNumericColumn=(name:string)=>/BDT|sales|payments|quantity|value|requests|completed|cancelled|quotations|events|on hand|reorder|balance|refunds|credits|receipts/i.test(name);
function ReportKpis({title,metrics,prior,deltaText}:{title:string;metrics:ReportMetric[];prior?:Record<string,string>;deltaText:(metric:ReportMetric,prior?:Record<string,string>)=>string}){return <section className="report-kpi-grid" aria-label={`${title} summary`}>{metrics.map(metric=>{const delta=deltaText(metric,prior);return <article key={metric.key} className="report-kpi"><span>{metric.label}<span className="report-help" role="img" title={metric.definition} aria-label={`${metric.label}: ${metric.definition}`}>ⓘ</span></span><strong>{formatValue(metric.value,metric.format)}</strong><small className={delta.startsWith('-')?'is-negative':delta.startsWith('+')?'is-positive':'is-neutral'}>{delta}</small></article>;})}</section>;}

export function LiveReports({actor,section,initial}:{actor:AccessProfile;section:string;initial?:BusinessReportOverview}){
 const allowed=useMemo(()=>permittedReportKinds(actor),[actor]);
 const requestedKind=reportModules[section],initialKind=requestedKind&&allowed.includes(requestedKind)?requestedKind:'overview';
 const [kind,setKind]=useState<ReportKind|'overview'>(initialKind);
 const [range,setRange]=useState(()=>reportRange(initial?{from:initial.from,to:initial.to}:{days:'30'})),[from,setFrom]=useState(range.from),[to,setTo]=useState(range.to),[preset,setPreset]=useState('30'),[page,setPage]=useState(1);
 const [search,setSearch]=useState(''),[serverSearch,setServerSearch]=useState(''),[availability,setAvailability]=useState(''),[status,setStatus]=useState(''),[method,setMethod]=useState(''),[balanceState,setBalanceState]=useState(''),[sort,setSort]=useState(''),[dir,setDir]=useState<'asc'|'desc'>('desc');
 const [rangeError,setRangeError]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false),[generatedAt,setGeneratedAt]=useState('');
 useEffect(()=>{const timer=window.setTimeout(()=>setServerSearch(search.trim()),250);return ()=>window.clearTimeout(timer);},[search]);
 const params=new URLSearchParams({kind,from:range.from,to:range.to,page:String(page)});
 if(serverSearch)params.set('q',serverSearch);if(kind==='inventory'&&availability)params.set('availability',availability);if(['requests','quotations'].includes(kind)&&status)params.set('status',status);if(kind==='payments'&&method)params.set('method',method);if(kind==='balances'&&balanceState)params.set('balanceState',balanceState);if(kind!=='overview'&&sort){params.set('sort',sort);params.set('dir',dir);}
 const query=`reports?${params.toString()}`;
 const initialQuery=initial?`reports?kind=overview&from=${encodeURIComponent(initial.from)}&to=${encodeURIComponent(initial.to)}&page=1`:'';
 const remote=useRemote<ReportData>(kind==='overview'||allowed.includes(kind)?query:null,initial?{path:initialQuery,data:initial}:undefined);
 const data=remote.data,overview=data&&isOverview(data)?data:null,report=data&&!isOverview(data)?data:null;
 const reloadRemote=remote.reload;
 const fullOverviewRequested=useRef(false);
 useEffect(()=>{if(kind==='overview'&&overview?.summaryOnly&&!fullOverviewRequested.current){fullOverviewRequested.current=true;reloadRemote();}},[kind,overview?.summaryOnly,reloadRemote]);
 const visibleRows=report?.rows||[];
 const activeFilters=[...(serverSearch?[{label:`Search: ${serverSearch}`,clear:()=>{setSearch('');setServerSearch('');setPage(1);}}]:[]),...(kind==='inventory'&&availability?[{label:availability==='low'?'At reorder point':'Stock available',clear:()=>{setAvailability('');setPage(1);}}]:[]),...(status?[{label:`Status: ${status.replaceAll('_',' ').toLowerCase()}`,clear:()=>{setStatus('');setPage(1);}}]:[]),...(method?[{label:`Payment method: ${method}`,clear:()=>{setMethod('');setPage(1);}}]:[]),...(balanceState?[{label:balanceState==='due'?'Amounts due':'Customer credits',clear:()=>{setBalanceState('');setPage(1);}}]:[]),...(sort?[{label:`Sort: ${sort} ${dir}`,clear:()=>{setSort('');setDir('desc');setPage(1);}}]:[])];
 const reportTitle=kind==='overview'?'Business overview':reportDefinitions[kind].title;
 const appliedRange=kind==='inventory'?'Live snapshot':`UTC · ${range.from} → ${range.to} (${range.days} ${range.days===1?'day':'days'})`;
 function selectKind(next:ReportKind|'overview'){setKind(next);setPage(1);setSearch('');setServerSearch('');setAvailability('');setStatus('');setMethod('');setBalanceState('');setSort('');setDir('desc');setError('');}
 function applyPreset(value:string){
  setPreset(value);if(!value)return;const today=new Date();today.setUTCHours(0,0,0,0);const end=new Date(today),start=new Date(today);
  if(value==='today'){}else if(['7','30','90'].includes(value))start.setUTCDate(start.getUTCDate()-Number(value)+1);else if(value==='month')start.setUTCDate(1);else if(value==='last-month'){start.setUTCMonth(start.getUTCMonth()-1,1);end.setUTCDate(0);}else if(value==='ytd')start.setUTCMonth(0,1);
  const next=reportRange({from:start.toISOString().slice(0,10),to:end.toISOString().slice(0,10)}),same=next.from===range.from&&next.to===range.to;setFrom(next.from);setTo(next.to);setRangeError('');if(same){if(page===1)remote.reload();else setPage(1);}else{setPage(1);setRange(next);}
 }
 function applyDates(event:FormEvent<HTMLFormElement>){
  event.preventDefault();try{if(!from){setRangeError('Enter a start date.');event.currentTarget.querySelector<HTMLInputElement>('[name=reportFrom]')?.focus();return;}if(!to){setRangeError('Enter an end date.');event.currentTarget.querySelector<HTMLInputElement>('[name=reportTo]')?.focus();return;}const next=reportRange({from,to}),same=next.from===range.from&&next.to===range.to;setRangeError('');setPage(1);if(same){if(page===1)remote.reload();}else setRange(next);}catch(e){setRangeError((e as Error).message);event.currentTarget.querySelector<HTMLInputElement>('[name=reportTo]')?.focus();}
 }
 async function exportCsv(allSummaries=false){
  setBusy(true);setError('');try{const exportParams=new URLSearchParams({kind:allSummaries?'overview':kind,from:range.from,to:range.to,format:'csv'});if(!allSummaries){if(serverSearch)exportParams.set('q',serverSearch);if(kind==='inventory'&&availability)exportParams.set('availability',availability);if(sort){exportParams.set('sort',sort);exportParams.set('dir',dir);}}
   if(!allSummaries){if(['requests','quotations'].includes(kind)&&status)exportParams.set('status',status);if(kind==='payments'&&method)exportParams.set('method',method);if(kind==='balances'&&balanceState)exportParams.set('balanceState',balanceState);}
   const response=await fetch(`/api/admin/reports?${exportParams}`,{cache:'no-store'});if(!response.ok){const result=await response.json();throw Error(formatAdminError({status:response.status,error:result.error}));}download(allSummaries?'aia-all-report-summaries.csv':`aia-${kind}-report.csv`,await response.text(),'text/csv;charset=utf-8');
  }catch(e){setError((e as Error).message);}finally{setBusy(false);}
 }
 function resetFilters(){const next=reportRange({days:'30'}),same=next.from===range.from&&next.to===range.to;setFrom(next.from);setTo(next.to);setPreset('30');setRangeError('');setSearch('');setServerSearch('');setAvailability('');setStatus('');setMethod('');setBalanceState('');setSort('');setDir('desc');if(same){if(page===1)remote.reload();else setPage(1);}else{setPage(1);setRange(next);}}
 function expandRange(){applyPreset('90');}
 function toggleSort(column:string){if(kind==='overview')return;const field=sortColumns[kind][column];if(!field)return;if(sort===field)setDir(value=>value==='asc'?'desc':'asc');else{setSort(field);setDir('desc');}setPage(1);setSearch('');setServerSearch('');}
 function deltaText(metric:{key:string;value:string},prior?:Record<string,string>){const previous=prior?.[metric.key];if(previous===undefined)return kind==='inventory'||kind==='overview'&&metric.key.startsWith('inventory.')?'Current stock':'No prior data';const delta=compareReportValue(Number(metric.value),Number(previous));return delta===null?'No prior data':`${delta>=0?'+':''}${delta.toFixed(1)}% vs previous period`;}
 if(!allowed.length)return <section className="a-panel a-panel-pad"><h2>No reports assigned</h2><p>Your effective permissions do not include a report data source.</p></section>;
 return <section className="a-panel reports-page">
  <header className="a-panel-header"><h2>{reportTitle}</h2><div className="a-register-actions"><Button secondary disabled={busy||remote.loading||search.trim()!==serverSearch||!hasAccess(actor,'reports.export')} onClick={()=>void exportCsv(kind==='overview')}>{busy?'Preparing…':kind==='overview'?'Download summary CSV':'Download report CSV'}</Button><Button secondary onClick={()=>{setGeneratedAt(new Date().toISOString());window.setTimeout(()=>window.print(),50);}}>Print report</Button><Button secondary disabled={remote.loading} onClick={remote.reload}>{remote.loading?'Refreshing…':'Refresh'}</Button></div></header>
  <div className="report-print-header"><strong>AIA Home Solutions BD</strong><h1>{kind==='overview'?'All Segments Overview':reportTitle}</h1><p>{appliedRange} · Currency: BDT (৳)</p><p>Filters: {activeFilters.length?activeFilters.map(filter=>filter.label).join(', '):'None'}</p><time>Generated: {generatedAt?`${new Intl.DateTimeFormat('en-BD',{dateStyle:'medium',timeStyle:'short',timeZone:'UTC'}).format(new Date(generatedAt))} UTC`:'—'}</time></div>
  <form className="report-toolbar" onSubmit={applyDates}>
   <div className="report-segment-tabs" role="tablist" aria-label="Report category">{(['overview',...allowed] as const).map(segment=><button key={segment} type="button" role="tab" aria-selected={kind===segment} className={kind===segment?'is-active':''} onClick={()=>selectKind(segment)}>{segment==='overview'?'All segments':reportDefinitions[segment].title}</button>)}</div>
   <label className="report-segment-select">Report category<select value={kind} onChange={event=>selectKind(event.target.value==='overview'?'overview':event.target.value as ReportKind)}><option value="overview">All segments</option>{allowed.map(segment=><option key={segment} value={segment}>{reportDefinitions[segment].title}</option>)}</select></label>
   {kind!=='inventory'&&<div className="report-period-pills" aria-label="Date range"><button type="button" aria-pressed={preset==='today'} onClick={()=>applyPreset('today')}>Today</button>{[['7','7 days'],['30','30 days'],['90','90 days'],['month','This month'],['last-month','Last month'],['ytd','YTD'],['','Custom']].map(([value,label])=><button key={value||'custom'} type={value?'button':'submit'} aria-pressed={preset===value} onClick={value?()=>applyPreset(value):()=>setPreset('')}>{label}</button>)}</div>}
   {kind==='inventory'?<span className="report-snapshot-note">Live snapshot · date filters do not apply</span>:<div className="report-date-controls"><Field label="From · UTC"><input type="date" name="reportFrom" value={from} onChange={event=>{setFrom(event.target.value);setPreset('');}} aria-invalid={!!rangeError}/></Field><Field label="Through · UTC"><input type="date" name="reportTo" value={to} onChange={event=>{setTo(event.target.value);setPreset('');}} aria-invalid={!!rangeError}/></Field><button className="a-button" type="submit" disabled={remote.loading}>Apply dates</button></div>}
   {kind==='inventory'&&<Field label="Availability"><select value={availability} onChange={event=>{setAvailability(event.target.value);setPage(1);}}><option value="">All stock</option><option value="low">At or below reorder point</option><option value="available">Stock available</option></select></Field>}
   {['requests','quotations'].includes(kind)&&<Field label="Status"><select value={status} onChange={event=>{setStatus(event.target.value);setPage(1);}}><option value="">All statuses</option>{(kind==='requests'?['PENDING_REVIEW','IN_REVIEW','AWAITING_CUSTOMER','SCHEDULED','COMPLETED','CANCELLED']:['DRAFT','PENDING_APPROVAL','APPROVED','ISSUED','SENT','VIEWED','ACCEPTED','REJECTED','EXPIRED']).map(value=><option key={value} value={value}>{value.replaceAll('_',' ').toLowerCase()}</option>)}</select></Field>}
   {kind==='payments'&&<Field label="Payment method"><select value={method} onChange={event=>{setMethod(event.target.value);setPage(1);}}><option value="">All methods</option>{Array.from(new Set([...(report?.filterOptions?.methods||[]),...(method?[method]:[])])).map(value=><option key={value} value={value}>{value}</option>)}</select></Field>}
   {kind==='balances'&&<Field label="Balance type"><select value={balanceState} onChange={event=>{setBalanceState(event.target.value);setPage(1);}}><option value="">All balances</option><option value="due">Amounts due</option><option value="credit">Customer credits</option></select></Field>}
   {kind!=='overview'&&<label className="report-search-field">Find records<input type="search" value={search} onChange={event=>{setSearch(event.target.value);setPage(1);}} placeholder="Search by name, product, or reference"/></label>}
   <button type="button" className="a-button a-button-secondary" onClick={resetFilters}>Reset filters</button><span className="report-range-badge">{appliedRange}</span>
   {rangeError&&<p id="report-range-error" className="a-validation-inline" role="alert">{rangeError}</p>}
   {!!activeFilters.length&&<div className="report-filter-chips" aria-label="Active filters">{activeFilters.map(filter=><button type="button" key={filter.label} onClick={filter.clear}>{filter.label} <span aria-hidden="true">×</span></button>)}</div>}
  </form>
  {(kind!=='overview'||remote.error||error||remote.loading)&&<div className="a-panel-body">{kind!=='overview'&&<p>{reportDefinitions[kind].description}</p>}{(remote.error||error)&&<p className="a-validation-inline" role="alert">{remote.error||error} <Button secondary onClick={remote.reload}>Try again</Button></p>}{remote.loading&&<p role="status">Loading report…</p>}</div>}
  {remote.loading&&!data?<ReportSkeleton/>:overview&&<>
   {overview.segments.map(segment=>{const sourceMetrics=segment.summary?.metrics||[];if(!sourceMetrics.length)return null;const metrics=sourceMetrics.map(metric=>({...metric,key:`${segment.kind}.${metric.key}`}));const prior=Object.fromEntries(metrics.flatMap((metric,index)=>{const value=segment.summary?.prior?.[sourceMetrics[index].key];return value===undefined?[]:[[metric.key,value]];}));return <section className="report-overview-kpis" key={`${segment.kind}-kpis`}><h3>{segment.title}</h3><ReportKpis title={segment.title} metrics={metrics} prior={prior} deltaText={deltaText}/></section>;})}
   {!overview.summaryOnly&&overview.segments.map(segment=><section className="report-overview-segment" key={segment.kind}><h3>{segment.title}</h3><ReportCharts report={segment} from={range.from} to={range.to} onExpand={expandRange} onReset={resetFilters}/></section>)}
  </>}
  {report&&<>
   <ReportKpis title={reportTitle} metrics={report.summary?.metrics||[]} prior={report.summary?.prior} deltaText={deltaText}/>
   <ReportCharts report={report} from={range.from} to={range.to} onExpand={expandRange} onReset={resetFilters}/>
   <div className="a-table-wrap" tabIndex={0} role="region" aria-label={report.title}><table className="a-table a-table-responsive"><thead><tr>{report.columns.map(column=>{const field=sortColumns[report.kind][column],ariaSort=field&&sort===field?(dir==='asc'?'ascending':'descending'):'none';return <th key={column} scope="col" aria-sort={field?ariaSort:undefined} className={isNumericColumn(column)?'report-numeric':''}><button type="button" className="report-sort-button" disabled={!field} onClick={()=>toggleSort(column)}>{column}<span aria-hidden="true">{field?(sort===field?(dir==='asc'?' ▲':' ▼'):' ↕'):''}</span></button></th>;})}</tr></thead><tbody>{visibleRows.map((row,index)=><tr key={`${page}-${index}`}>{row.map((value,index)=>{const column=report.columns[index],formatted=isMoneyColumn(column)&&/^-?\d+(\.\d+)?$/.test(value)?formatReportCurrency(value):value;return <td key={index} data-label={column} className={isNumericColumn(column)?'report-numeric':''}>{formatted}</td>;})}</tr>)}</tbody>{report.totals&&<tfoot><tr>{report.totals.map((value,index)=>{const column=report.columns[index]||'';const formatted=isMoneyColumn(column)&&/^-?\d+(\.\d+)?$/.test(value)?formatReportCurrency(value):value;return <td key={index} data-label={column} className={index===0?'':'report-numeric'}>{formatted}</td>;})}</tr></tfoot>}</table></div>
   <footer className="a-panel-bottom"><div className="a-register-actions"><Button secondary disabled={remote.loading||page===1} onClick={()=>{setPage(value=>value-1);setSearch('');setServerSearch('');}}>Previous</Button><span>Page {page} · Showing {report.total?`${(page-1)*100+1}–${Math.min(page*100,report.total)} of ${report.total}`:'0 of 0'} rows{serverSearch?` · ${report.total} matching search` :''}</span><Button secondary disabled={remote.loading||!report.hasNext} onClick={()=>{setPage(value=>value+1);setSearch('');setServerSearch('');}}>Next</Button></div></footer>
  </>}
 </section>;
}
