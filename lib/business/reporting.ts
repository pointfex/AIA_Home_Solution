import {hasAccess,type AccessProfile} from './access.ts';
export const reportDefinitions={
 sales:{title:'Sales by date',scopes:['sales.view'],description:'Sales recorded during this period. Gross sales are shown before return credits, which appear under Outstanding balances.'},
 payments:{title:'Payments received',scopes:['payments.view','sales.view'],description:'Payments received for sales during this period. Refunds appear under Outstanding balances.'},
 balances:{title:'Outstanding balances',scopes:['sales.view','payments.view'],description:'Current balances for sales dated in this period, including return credits, payments, and refunds. Negative amounts are customer credit.'},
 requests:{title:'Customer requests',scopes:['requests.view'],description:'Requests received during this period, grouped by type and current status. Completed and cancelled requests are included.'},
 products:{title:'Product sales',scopes:['products.view','sales.view'],description:'Product quantities and sales value before discounts and tax. Product units are listed separately.'},
 services:{title:'Service requests',scopes:['services.view','requests.view'],description:'Requests for each service. These counts do not represent sales.'},
 customers:{title:'Customer activity',scopes:['customers.view','sales.view','requests.view','quotations.view'],description:'Requests, quotations, and sales linked to each customer during this period. Guest activity appears in overall totals.'},
 quotations:{title:'Quotation pipeline',scopes:['quotations.view','requests.view'],description:'Latest offer for each quotation created during this period, grouped by request type and status. Offered totals are not counted as sales.'},
 inventory:{title:'Current inventory',scopes:['inventory.view','products.view'],description:'Stock on hand and reorder levels for each product.'},
 staff:{title:'Staff activity',scopes:['audit.view'],description:'Recorded activity by team member. Counts show activity, not performance.'},
} as const;
export type ReportKind=keyof typeof reportDefinitions;
export type ReportMetric={key:string;label:string;value:string;format:'currency'|'number';definition:string};
export type ReportBreakdown={label:string;value:string;count:string;format:'currency'|'number'};
export type BusinessReport={kind:ReportKind;title:string;description:string;days:number;columns:string[];rows:string[][];limit:number;total?:number;totals?:string[];from?:string;to?:string;page?:number;hasNext?:boolean;summaryOnly?:boolean;summary?:{metrics:ReportMetric[];prior?:Record<string,string>};series?:ReportPoint[];breakdowns?:ReportBreakdown[];breakdownTitle?:string;breakdownValueLabel?:string;filterOptions?:{methods?:string[]}};
export type BusinessReportOverview={kind:'overview';title:string;description:string;days:number;from:string;to:string;columns:string[];rows:string[][];segments:BusinessReport[];summaryOnly?:boolean;summary:{metrics:ReportMetric[];prior:Record<string,string>}};
export type ReportData=BusinessReport|BusinessReportOverview;
export type ReportFilters={q?:string;availability?:'low'|'available';status?:string;method?:string;balanceState?:'due'|'credit';sort?:string;dir?:'asc'|'desc'};
const requestStatuses=['PENDING_REVIEW','IN_REVIEW','AWAITING_CUSTOMER','SCHEDULED','COMPLETED','CANCELLED'];
const quotationStatuses=['DRAFT','PENDING_APPROVAL','APPROVED','ISSUED','SENT','VIEWED','ACCEPTED','REJECTED','EXPIRED'];
const reportSortFields:Record<ReportKind,string[]>={sales:['day','sales','total'],payments:['day','payments','total'],balances:['day','reference','customer','total','credits','receipts','refunds','balance'],requests:['kind','status','requests'],products:['sku','product','unit','quantity','value'],services:['service','requests','completed','cancelled'],customers:['id','name','requests','quotations','sales','total'],quotations:['kind','status','quotations','total'],inventory:['sku','product','unit','quantity','reorder','availability'],staff:['name','events','latest']};
export function validateReportFilters(kind:ReportKind,input:Record<string,string|null|undefined>):ReportFilters{
 const q=input.q?.trim()||undefined;if(q&&q.length>120)throw Error('Search must be 120 characters or fewer.');
 const availability=input.availability||undefined;if(availability&&kind!=='inventory')throw Error('Availability filter is only available for inventory.');if(availability&&!['low','available'].includes(availability))throw Error('Choose a valid inventory availability.');
 const status=input.status||undefined;if(status&&!(kind==='requests'?requestStatuses:kind==='quotations'?quotationStatuses:[]).includes(status))throw Error('Choose a valid report status.');
 const method=input.method?.trim()||undefined;if(method&&(kind!=='payments'||method.length>80))throw Error('Choose a valid payment method.');
 const balanceState=input.balanceState||undefined;if(balanceState&&(kind!=='balances'||!['due','credit'].includes(balanceState)))throw Error('Choose a valid balance type.');
 const sort=input.sort||undefined;if(sort&&!reportSortFields[kind].includes(sort))throw Error('Choose a valid report sort field.');
 const dir=input.dir||undefined;if(dir&&!['asc','desc'].includes(dir))throw Error('Choose ascending or descending sort order.');
 return {q,availability:availability as ReportFilters['availability'],status,method,balanceState:balanceState as ReportFilters['balanceState'],sort,dir:dir as ReportFilters['dir']};
}
export function permittedReportKinds(actor:AccessProfile){return (Object.keys(reportDefinitions) as ReportKind[]).filter(kind=>canReadReport(actor,kind));}
export type ReportPoint={date:string;value:number;count:number};
export function fillReportDates(from:string,to:string,rows:ReportPoint[]){
 const byDate=new Map(rows.map(row=>[row.date,row]));const result:ReportPoint[]=[];
 const cursor=new Date(from+'T00:00:00.000Z'),end=new Date(to+'T00:00:00.000Z');
 while(cursor<=end){const date=cursor.toISOString().slice(0,10);result.push(byDate.get(date)??{date,value:0,count:0});cursor.setUTCDate(cursor.getUTCDate()+1);}
 return result;
}
export function compareReportValue(current:number,prior:number){return prior===0?null:((current-prior)/Math.abs(prior))*100;}
export function formatReportCurrency(value:string|number){
 const raw=String(value),negative=raw.startsWith('-'),unsigned=negative?raw.slice(1):raw,[whole='0',fraction='']=unsigned.split('.');
 const cents=(fraction+'00').slice(0,2),round=(fraction[2]??'0')>='5';
 const minor=BigInt(whole||'0')*BigInt(100)+BigInt(cents||'0')+(round?BigInt(1):BigInt(0));
 const formattedWhole=(minor/BigInt(100)).toString().replace(/\B(?=(\d{3})+(?!\d))/g,',');
 return `${negative&&minor!==BigInt(0)?'-':''}৳${formattedWhole}.${(minor%BigInt(100)).toString().padStart(2,'0')}`;
}
export function sumReportDecimals(values:string[]){
 if(!values.length)return '0';const scale=Math.max(...values.map(value=>(value.split('.')[1]??'').length));
 const total=values.reduce((sum,value)=>{const negative=value.startsWith('-'),unsigned=negative?value.slice(1):value,[whole='0',fraction='']=unsigned.split('.');const coefficient=BigInt((whole||'0')+(fraction.padEnd(scale,'0')));return sum+(negative?-coefficient:coefficient);},BigInt(0));
 const negative=total<BigInt(0),absolute=negative?-total:total,base=BigInt(10)**BigInt(scale),whole=(absolute/base).toString();
 if(scale===0)return `${negative?'-':''}${whole}`;
 const fraction=(absolute%base).toString().padStart(scale,'0').replace(/0+$/,'');return `${negative?'-':''}${whole}${fraction?`.${fraction}`:''}`;
}
export function aggregateReportBreakdowns(rows:ReportBreakdown[]):ReportBreakdown[]{
 const grouped=new Map<string,ReportBreakdown[]>();for(const row of rows){const key=`${row.format}:${row.label}`;grouped.set(key,[...(grouped.get(key)||[]),row]);}
 return [...grouped.values()].map(group=>({...group[0],value:sumReportDecimals(group.map(row=>row.value)),count:sumReportDecimals(group.map(row=>row.count))}));
}
export function reportDonutPadding(sliceCount:number){return sliceCount>1?2:0;}
export function reportDonutStroke(sliceCount:number){return sliceCount>1?'var(--a-surface)':'none';}
export function hasReportRows(total:number|undefined){return (total??0)>0;}
export const reportModules:Record<string,ReportKind>={'sales-analytics':'sales','financial-reports':'balances','product-performance':'products','service-performance':'services','customer-analytics':'customers','quotation-analytics':'quotations','staff-activity':'staff'};
export function reportRange(input:{from?:string|null;to?:string|null;days?:string|null},now=new Date()){
 const parse=(value:string)=>{const date=new Date(value+'T00:00:00.000Z');if(!/^\d{4}-\d{2}-\d{2}$/.test(value)||!Number.isFinite(date.getTime())||date.getUTCFullYear()<1||date.toISOString().slice(0,10)!==value)throw Error('Enter valid start and end dates.');return date;};
 let since:Date,through:Date;
 if(input.from!=null||input.to!=null){if(!input.from||!input.to)throw Error('Both start and end dates are required.');since=parse(input.from);through=parse(input.to);}
 else{const days=input.days==null?30:Number(input.days);if(![7,30,90].includes(days))throw Error('Choose a valid report period.');through=new Date(now);through.setUTCHours(0,0,0,0);since=new Date(through);since.setUTCDate(since.getUTCDate()-days+1);}
 const days=(through.getTime()-since.getTime())/86400000+1;if(days<1||days>3660)throw Error('Choose an end date on or after the start date, within 3660 days.');
 const until=new Date(through);until.setUTCDate(until.getUTCDate()+1);
 return {since,until,from:since.toISOString().slice(0,10),to:through.toISOString().slice(0,10),days};
}
export function isReportKind(value:string):value is ReportKind{return Object.hasOwn(reportDefinitions,value);}
export function canReadReport(actor:AccessProfile,kind:ReportKind){return isReportKind(kind)&&hasAccess(actor,'reports.view')&&(kind!=='staff'||actor.root)&&reportDefinitions[kind].scopes.every(scope=>hasAccess(actor,scope));}
export function reportCsv(report:{columns:string[];rows:string[][]}){const cell=(value:string)=>'"'+(/^[\s]*[=+@-]|^[\t\r\n]/.test(value)?"'"+value:value).replaceAll('"','""')+'"';return [report.columns,...report.rows].map(row=>row.map(cell).join(',')).join('\r\n');}
