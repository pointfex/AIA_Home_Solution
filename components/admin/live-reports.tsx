"use client";
import {useState} from 'react';
import {hasAccess,type AccessProfile} from '@/lib/business/access';
import {canReadReport,reportDefinitions,reportModules,reportRange,type ReportKind,type BusinessReport} from '@/lib/business/reporting';
import {formatAdminError} from '@/lib/admin/format-error';
import {useRemote} from './live-api';
import {Button,Field,download} from './ui';
export function LiveReports({actor,section}:{actor:AccessProfile;section:string}){
 const allowed=(Object.keys(reportDefinitions) as ReportKind[]).filter(kind=>canReadReport(actor,kind));
 const [kind,setKind]=useState<ReportKind>(reportModules[section]||allowed[0]||'sales');
 const [range,setRange]=useState(()=>reportRange({days:'30'})),[from,setFrom]=useState(range.from),[to,setTo]=useState(range.to),[page,setPage]=useState(1),[preset,setPreset]=useState('30'),[rangeError,setRangeError]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 const query=`reports?kind=${kind}&from=${range.from}&to=${range.to}`,remote=useRemote<BusinessReport>(allowed.includes(kind)?query+'&page='+page:null);
 async function exportRows(){setBusy(true);setError('');try{const response=await fetch('/api/admin/'+query+'&format=csv',{cache:'no-store'});if(!response.ok){const result=await response.json();throw Error(formatAdminError({status:response.status,error:result.error}));}download('aia-'+kind+'-report.csv',await response.text(),'text/csv;charset=utf-8');}catch(e){setError((e as Error).message);}finally{setBusy(false);}}
 if(!allowed.length)return <section className="a-panel a-panel-pad"><h2>No reports assigned</h2><p>Your effective permissions do not include a report data source.</p></section>;
 return <section className="a-panel">
  <header className="a-panel-header"><h2>{reportDefinitions[kind].title}</h2></header>
  <form className="a-panel-body" onSubmit={event=>{event.preventDefault();try{setRange(reportRange({from,to}));setPage(1);setError('');setRangeError('');remote.reload();}catch(e){setRangeError((e as Error).message);event.currentTarget.querySelector<HTMLInputElement>('[name=reportTo]')?.focus();}}}>
   <div className="a-form-grid">
    <Field label="Report"><select name="reportKind" value={kind} onChange={e=>{setKind(e.target.value as ReportKind);setPage(1);setError('');}}>{allowed.map(k=><option key={k} value={k}>{reportDefinitions[k].title}</option>)}</select></Field>
    <Field label="Quick period · UTC"><select name="reportDays" value={preset} disabled={kind==='inventory'} onChange={e=>{setPreset(e.target.value);if(!e.target.value)return;const next=reportRange({days:e.target.value});setFrom(next.from);setTo(next.to);}}><option value="">Custom dates</option>{['7','30','90'].map(d=><option key={d} value={d}>Last {d} days</option>)}</select></Field>
    <Field label="From · UTC"><input name="reportFrom" aria-invalid={!!rangeError} aria-describedby={rangeError?"report-range-error":undefined} type="date" required disabled={kind==='inventory'} value={from} onChange={e=>{setFrom(e.target.value);setPreset('');}}/></Field>
    <Field label="Through · UTC"><input name="reportTo" aria-invalid={!!rangeError} aria-describedby={rangeError?"report-range-error":undefined} type="date" required disabled={kind==='inventory'} value={to} onChange={e=>{setTo(e.target.value);setPreset('');}}/></Field>
   </div>
   {rangeError&&<p id="report-range-error" role="alert">{rangeError}</p>}
   <div className="a-register-actions"><button className="a-button" type="submit" disabled={remote.loading}>Apply dates</button><Button secondary disabled={remote.loading} onClick={remote.reload}>Refresh report</Button></div>
  </form>
  <div className="a-panel-body"><p>{reportDefinitions[kind].description}</p><p className="a-support">{kind==='inventory'?'Current inventory snapshot.':`${range.from} through ${range.to}, inclusive (UTC).`} 100 rows per page. CSV includes all matching rows, up to 10,000; larger exports require a shorter period.</p>{(remote.error||error)&&<p role="alert">{remote.error||error}</p>}{remote.loading&&<p role="status">Loading authorized records…</p>}</div>
  {remote.data&&<div className="a-table-wrap" tabIndex={0} role="region" aria-label={reportDefinitions[kind].title}><table className="a-table a-table-responsive"><thead><tr>{remote.data.columns.map(c=><th key={c} scope="col">{c}</th>)}</tr></thead><tbody>{remote.data.rows.map((row,i)=><tr key={i}>{row.map((value,j)=><td data-label={remote.data!.columns[j]} key={j}>{value}</td>)}</tr>)}</tbody></table></div>}
  {!remote.loading&&remote.data&&!remote.data.rows.length&&<p className="a-table-empty">No records in this report period.</p>}
  <footer className="a-panel-bottom"><div className="a-register-actions"><Button secondary disabled={remote.loading||page===1} onClick={()=>setPage(value=>value-1)}>Previous report page</Button><span>Page {page}</span><Button secondary disabled={remote.loading||!remote.data?.hasNext} onClick={()=>setPage(value=>value+1)}>Next report page</Button><Button secondary disabled={busy||remote.loading||!remote.data||!hasAccess(actor,'reports.export')} onClick={()=>void exportRows()}>{busy?'Exporting…':'Export report CSV'}</Button></div></footer>
 </section>;
}
