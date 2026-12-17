import {hasAccess,type AccessProfile} from './access.ts';
export const reportDefinitions={
 sales:{title:'Sales by date',scopes:['sales.view'],description:'Committed, non-demo sales by sale date. Gross recorded sales; return credits are shown separately in Outstanding balances.'},
 payments:{title:'Payments by date',scopes:['payments.view','sales.view'],description:'Posted, non-demo payments allocated to committed sales, by receipt date. Refunds are reported separately in Outstanding balances.'},
 balances:{title:'Outstanding balances',scopes:['sales.view','payments.view'],description:'Current balances on committed sales dated within the period, including posted return credits, payments and refunds. Negative balances are customer credit.'},
 requests:{title:'Request funnel',scopes:['requests.view'],description:'Non-archived requests created within the period, grouped by request type and current status. Completed and cancelled requests remain in the funnel.'},
 products:{title:'Product performance',scopes:['products.view','sales.view'],description:'Committed sale quantities and line values before discounts and tax. Unlinked lines are excluded; units are kept separate.'},
 services:{title:'Service request activity',scopes:['services.view','requests.view'],description:'Distinct requests selecting each service. Request counts are not sales or service revenue.'},
 customers:{title:'Customer activity',scopes:['customers.view','sales.view','requests.view','quotations.view'],description:'Requests, quotations and committed sales linked to each customer within the period. Guest activity remains in the overall reports.'},
 quotations:{title:'Quotation pipeline',scopes:['quotations.view','requests.view'],description:'Latest revision of each non-archived quotation created within the period, by originating request type and status. Offered amounts are not recorded revenue.'},
 inventory:{title:'Inventory report',scopes:['inventory.view','products.view'],description:'Current stock and reorder points. No private product prices are included.'},
 staff:{title:'Staff activity',scopes:['audit.view'],description:'Recorded audit events by active or historical staff member. Counts do not measure staff productivity.'},
} as const;
export type ReportKind=keyof typeof reportDefinitions;
export type BusinessReport={kind:ReportKind;title:string;description:string;days:number;columns:string[];rows:string[][];limit:number;from?:string;to?:string;page?:number;hasNext?:boolean};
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
export function reportCsv(report:BusinessReport){const cell=(value:string)=>'"'+(/^[\s]*[=+@-]|^[\t\r\n]/.test(value)?"'"+value:value).replaceAll('"','""')+'"';return [report.columns,...report.rows].map(row=>row.map(cell).join(',')).join('\r\n');}
