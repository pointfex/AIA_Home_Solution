'use client';
import {useMemo,useState} from 'react';
import {Area,AreaChart,Bar,BarChart,CartesianGrid,Cell,LabelList,Pie,PieChart,ResponsiveContainer,Tooltip,XAxis,YAxis} from 'recharts';
import {fillReportDates,formatReportCurrency,hasReportRows,reportDonutPadding,reportDonutStroke,sumReportDecimals,type BusinessReport,type ReportBreakdown} from '@/lib/business/reporting';
import {Button} from './ui';

const palette=['var(--a-accent)','var(--a-chart-line)','var(--sf-success)','var(--sf-copper)','var(--ui-primary)','var(--ui-warning)'];
const countFormat=new Intl.NumberFormat('en-BD',{maximumFractionDigits:2});
function exactDisplay(item:ReportBreakdown){return item.format==='currency'?formatReportCurrency(item.value):countFormat.format(Number(item.value));}
function absoluteDecimal(value:string){return value.startsWith('-')?value.slice(1):value;}
function ChartTooltip({active,payload,label}:{active?:boolean;payload?:Array<{value?:number;payload?:{count?:number;format?:'currency'|'number'}}>;label?:string}){
 if(!active||!payload?.length)return null;
 const value=payload[0].value??0,format=payload[0].payload?.format;
 return <div className="report-tooltip"><strong>{label}</strong><span>{format==='number'?countFormat.format(value):formatReportCurrency(value)}</span>{payload[0].payload?.count!==undefined&&<small>{countFormat.format(payload[0].payload.count)} transactions</small>}</div>;
}
function BreakdownChart({items,title,valueLabel}:{items:ReportBreakdown[];title:string;valueLabel:string}){
 const [hidden,setHidden]=useState<string[]>([]),[active,setActive]=useState<ReportBreakdown|null>(null);
 const data=useMemo(()=>items.map((item,index)=>({...item,index,chartValue:Math.abs(Number(item.value))})).filter(item=>!hidden.includes(item.label)&&item.chartValue!==0),[items,hidden]);
 const total=items.reduce((sum,item)=>sum+Math.abs(Number(item.value)),0);
 const exactTotal=items[0]?.format==='currency'?formatReportCurrency(sumReportDecimals(items.map(item=>absoluteDecimal(item.value)))):countFormat.format(total);
 return <article className="report-chart-card">
  <header><h3>{title}</h3><span className="a-support">{valueLabel}</span></header>
  {!items.length?<p className="report-empty">No categorical breakdown rows exist for this report range.</p>:<div className="report-composition">
   <div className="report-donut" role="img" aria-label={`Composition chart: ${title}`}>
    <ResponsiveContainer width="100%" height={250}><PieChart>
     <Pie data={data} dataKey="chartValue" nameKey="label" innerRadius={72} outerRadius={96} paddingAngle={reportDonutPadding(data.length)} stroke={reportDonutStroke(data.length)} isAnimationActive={false}>
      {data.map(item=><Cell key={item.label} fill={palette[item.index%palette.length]} fillOpacity={active&&active.label!==item.label?0.42:1} onMouseEnter={()=>setActive(item)} onMouseLeave={()=>setActive(null)}/>) }
     </Pie>
     <Tooltip content={({active:open,payload})=>{const item=payload?.[0]?.payload as ReportBreakdown|undefined;return open&&item?<div className="report-tooltip"><strong>{item.label}</strong><span>{exactDisplay(item)}</span><small>{total?`${(Math.abs(Number(item.value))/total*100).toFixed(1)}%`:''} · {item.count} rows</small></div>:null;}}/>
    </PieChart></ResponsiveContainer>
    <div className="report-donut-center"><strong>{active?exactDisplay(active):exactTotal}</strong><span>{active?.label||`Total ${valueLabel}`}</span></div>
   </div>
   <ul className="report-legend">{items.map((item,index)=>{
    const isHidden=hidden.includes(item.label),percent=total?(Math.abs(Number(item.value))/total*100).toFixed(1):'0.0';
    return <li key={item.label}><button className={active?.label===item.label?'is-active':''} type="button" title={item.label} aria-pressed={!isHidden} onMouseEnter={()=>setActive(item)} onMouseLeave={()=>setActive(null)} onFocus={()=>setActive(item)} onBlur={()=>setActive(null)} onClick={()=>setHidden(value=>isHidden?value.filter(label=>label!==item.label):[...value,item.label])}><i style={{background:palette[index%palette.length]}}/><span>{item.label}</span><b>{exactDisplay(item)}</b><small>{percent}%</small></button></li>;
   })}</ul>
  </div>}
 </article>;
}
function RankingChart({items,title}:{items:ReportBreakdown[];title:string}){
 const data=items.map(item=>({...item,chartValue:Math.abs(Number(item.value))})).filter(item=>item.chartValue>0).slice(0,8);
 if(!data.length)return null;
 const tickFormat=(value:number|string)=>items[0]?.format==='currency'?formatReportCurrency(value):countFormat.format(Number(value));
 return <article className="report-chart-card"><header><h3>{title}</h3></header><div className="report-chart" role="img" aria-label={`Horizontal ranking chart: ${title}`}>
  <ResponsiveContainer width="100%" height={Math.max(180,data.length*44+48)}><BarChart data={data} layout="vertical" margin={{top:4,right:92,bottom:4,left:12}}>
   <CartesianGrid horizontal={false} stroke="var(--a-border)"/><XAxis type="number" tick={{fill:'var(--a-muted)',fontSize:10}} tickFormatter={tickFormat}/><YAxis type="category" dataKey="label" width={130} tick={{fill:'var(--a-muted)',fontSize:10}}/>
   <Tooltip content={({active,payload})=>{const item=payload?.[0]?.payload as ReportBreakdown|undefined;return active&&item?<div className="report-tooltip"><strong>{item.label}</strong><span>{exactDisplay(item)}</span><small>{item.count} rows</small></div>:null;}}/>
   <Bar dataKey="chartValue" fill="var(--a-accent)" radius={[0,4,4,0]} minPointSize={3} maxBarSize={32} isAnimationActive={false}><LabelList dataKey="chartValue" position="right" formatter={value=>tickFormat(Number(value))}/></Bar>
  </BarChart></ResponsiveContainer>
 </div></article>;
}
export function ReportCharts({report,from,to,onExpand,onReset}:{report:BusinessReport;from:string;to:string;onExpand:()=>void;onReset:()=>void}){
 const series=useMemo(()=>report.series?.length?fillReportDates(from,to,report.series):[],[report.series,from,to]);
 const [chartType,setChartType]=useState<'area'|'bar'>('area'),[metric,setMetric]=useState<'amount'|'count'>('amount');
 const data=series.map(item=>({...item,chartValue:metric==='amount'?item.value:item.count,format:metric==='amount'?'currency' as const:'number' as const}));
 const seriesName=report.kind==='payments'?'Collected payments':report.kind==='balances'?'Outstanding balance':'Gross sales';
 const countName=report.kind==='payments'?'Payments':report.kind==='balances'?'Accounts':'Sales';
 const axisTick=(value:number|string)=>metric==='amount'?formatReportCurrency(value):countFormat.format(Number(value));
 const dayTick=(value:string)=>new Intl.DateTimeFormat('en',{month:'short',day:'numeric',timeZone:'UTC'}).format(new Date(`${value}T00:00:00.000Z`));
 const valueDomain:[(dataMin:number)=>number,(dataMax:number)=>number]=metric==='count'?[()=>0,dataMax=>Math.max(Math.ceil(dataMax*1.15),1)]:[dataMin=>Math.min(0,dataMin*1.15),dataMax=>Math.max(dataMax*1.15,1)];
 return <section className="report-chart-grid" aria-label={`${report.title} visual summaries`}>
  {series.length>0&&<article className="report-chart-card report-trend">
   <header><div><h3>{seriesName} by day</h3></div><div className="report-chart-controls"><div className="a-tabs"><button type="button" aria-pressed={metric==='amount'} onClick={()=>setMetric('amount')}>{seriesName}</button><button type="button" aria-pressed={metric==='count'} onClick={()=>setMetric('count')}>{countName}</button></div><div className="a-tabs"><button type="button" aria-pressed={chartType==='area'} onClick={()=>setChartType('area')}>Trend</button><button type="button" aria-pressed={chartType==='bar'} onClick={()=>setChartType('bar')}>Columns</button></div></div></header>
   <div className="report-chart" role="img" aria-label={`${report.title} daily ${metric==='amount'?seriesName:countName} trend`}><ResponsiveContainer width="100%" height={280}>
    {chartType==='area'?<AreaChart data={data} margin={{top:12,right:24,left:4,bottom:8}}><CartesianGrid stroke="var(--a-border)" strokeDasharray="3 3"/><XAxis dataKey="date" tick={{fill:'var(--a-muted)',fontSize:11}} tickFormatter={dayTick} minTickGap={24}/><YAxis tick={{fill:'var(--a-muted)',fontSize:11}} width={68} domain={valueDomain} allowDecimals={metric==='amount'} tickFormatter={axisTick}/><Tooltip content={<ChartTooltip/>}/><Area type="monotone" dataKey="chartValue" name={metric==='amount'?seriesName:'Record count'} stroke="var(--a-accent)" fill="var(--a-accent)" fillOpacity={0.2} dot={{r:series.length<3?5:2}} activeDot={{r:6}} isAnimationActive={false}/></AreaChart>:<BarChart data={data} margin={{top:12,right:24,left:4,bottom:8}}><CartesianGrid stroke="var(--a-border)" strokeDasharray="3 3"/><XAxis dataKey="date" tick={{fill:'var(--a-muted)',fontSize:11}} tickFormatter={dayTick} minTickGap={24}/><YAxis tick={{fill:'var(--a-muted)',fontSize:11}} width={68} domain={valueDomain} allowDecimals={metric==='amount'} tickFormatter={axisTick}/><Tooltip content={<ChartTooltip/>}/><Bar dataKey="chartValue" name={metric==='amount'?seriesName:'Record count'} fill="var(--a-accent)" radius={[4,4,0,0]} minPointSize={3} isAnimationActive={false}/></BarChart>}
   </ResponsiveContainer></div>
  </article>}
  <BreakdownChart items={report.breakdowns||[]} title={report.breakdownTitle||'Report breakdown'} valueLabel={report.breakdownValueLabel||'Value'}/>
  <RankingChart items={report.breakdowns||[]} title={report.breakdownTitle||'Top matching rows'}/>
  {!hasReportRows(report.total)&&<div className="report-empty-card"><h3>No activity in this period</h3><p>Choose a wider date range or clear the active filters.</p><div className="a-register-actions"><Button secondary onClick={onExpand}>Expand to last 90 days</Button><Button secondary onClick={onReset}>Reset filters</Button></div></div>}
 </section>;
}
export function ReportSkeleton(){return <div className="report-skeleton-grid" aria-label="Loading report analytics" role="status">{Array.from({length:7},(_,index)=><span key={index}/>)}</div>;}
