import 'server-only';
import {Prisma} from '@prisma/client';
import {prisma} from '@/lib/prisma';
import type {AccessProfile} from '@/lib/business/access';
import {aggregateReportBreakdowns,canReadReport,formatReportCurrency,permittedReportKinds,reportDefinitions,type ReportKind,type BusinessReport,type BusinessReportOverview,type ReportFilters,reportRange,type ReportMetric,validateReportFilters} from '@/lib/business/reporting';
import {HttpError} from './security';

function reportQuery(kind:ReportKind,since:Date,until:Date,filters:ReportFilters={}):{columns:string[];query:Prisma.Sql}{
 let columns:string[],query:Prisma.Sql;
 switch(kind){
  case 'sales':columns=['Sale date','Committed sales','Gross sales BDT'];query=Prisma.sql`SELECT s."saleDate"::text AS day,COUNT(*)::text AS sales,SUM(s.total)::text AS total FROM "Sale" s WHERE s.state='COMMITTED' AND s."demoScope" IS NULL AND s."saleDate">=${since}::date AND s."saleDate"<${until}::date GROUP BY s."saleDate" ORDER BY s."saleDate" DESC`;break;
  case 'payments':columns=['Received date','Payments','Allocated receipts BDT'];query=Prisma.sql`SELECT (p."receivedAt" AT TIME ZONE 'UTC')::date::text AS day,COUNT(DISTINCT p.id)::text AS payments,SUM(a.amount)::text AS total FROM "PaymentRecord" p JOIN "PaymentMethod" m ON m.id=p."methodId" JOIN "PaymentAllocation" a ON a."paymentId"=p.id JOIN "Sale" s ON s.id=a."saleId" WHERE p.state='POSTED' AND p."demoScope" IS NULL AND s.state='COMMITTED' AND s."demoScope" IS NULL AND p."receivedAt">=${since} AND p."receivedAt"<${until} AND (${filters.method??null}::text IS NULL OR m.label=${filters.method??''}) GROUP BY 1 ORDER BY 1 DESC`;break;
  case 'balances':columns=['Sale','Customer','Sale date','Gross sales BDT','Return credits BDT','Allocated receipts BDT','Refunds BDT','Balance BDT'];query=Prisma.sql`WITH positions AS(SELECT s.id,s.reference,COALESCE(c.name,s."customerSnapshot"->>'client','Guest') AS customer,s."saleDate",s.total,COALESCE((SELECT SUM(r.credit) FROM "SaleReturn" r WHERE r."saleId"=s.id AND r.state='POSTED'),0) AS credits,COALESCE((SELECT SUM(a.amount) FROM "PaymentAllocation" a JOIN "PaymentRecord" p ON p.id=a."paymentId" WHERE a."saleId"=s.id AND p.state='POSTED' AND p."demoScope" IS NULL),0) AS receipts,COALESCE((SELECT SUM(f.amount) FROM "RefundRecord" f JOIN "SaleReturn" r ON r.id=f."returnId" JOIN "PaymentRecord" p ON p.id=f."paymentId" WHERE r."saleId"=s.id AND r.state='POSTED' AND p.state='POSTED' AND p."demoScope" IS NULL),0) AS refunds FROM "Sale" s LEFT JOIN "Customer" c ON c.id=s."customerId" WHERE s.state='COMMITTED' AND s."demoScope" IS NULL AND s."saleDate">=${since}::date AND s."saleDate"<${until}::date) SELECT reference,customer,"saleDate"::text AS day,total::text,credits::text,receipts::text,refunds::text,(total-credits-receipts+refunds)::text AS balance FROM positions WHERE total-credits-receipts+refunds<>0 ORDER BY "saleDate" DESC,id`;break;
  case 'requests':columns=['Request type','Current status','Requests'];query=Prisma.sql`SELECT r.kind::text AS kind,r.status::text AS status,COUNT(*)::text AS requests FROM "CustomerRequest" r WHERE r."archivedAt" IS NULL AND r."createdAt">=${since} AND r."createdAt"<${until} GROUP BY r.kind,r.status ORDER BY r.kind,r.status`;break;
  case 'products':columns=['SKU','Product','Unit','Quantity sold','Line value BDT'];query=Prisma.sql`SELECT COALESCE(p.sku,'') AS sku,p.slug AS product,COALESCE(i.snapshot->>'unit','') AS unit,SUM(i.quantity)::text AS quantity,SUM(i."lineTotal")::text AS value FROM "SaleItem" i JOIN "Sale" s ON s.id=i."saleId" JOIN "Product" p ON p.id=i."productId" WHERE s.state='COMMITTED' AND s."demoScope" IS NULL AND s."saleDate">=${since}::date AND s."saleDate"<${until}::date GROUP BY p.id,i.snapshot->>'unit' ORDER BY SUM(i."lineTotal") DESC,p.id`;break;
  case 'services':columns=['Service','Requests','Completed','Cancelled'];query=Prisma.sql`SELECT s.slug AS service,COUNT(DISTINCT r.id)::text AS requests,COUNT(DISTINCT r.id) FILTER(WHERE r.status='COMPLETED')::text AS completed,COUNT(DISTINCT r.id) FILTER(WHERE r.status='CANCELLED')::text AS cancelled FROM "Service" s JOIN "RequestItem" i ON i."serviceId"=s.id JOIN "CustomerRequest" r ON r.id=i."requestId" WHERE r."archivedAt" IS NULL AND r."createdAt">=${since} AND r."createdAt"<${until} GROUP BY s.id ORDER BY COUNT(DISTINCT r.id) DESC,s.id`;break;
  case 'customers':columns=['Customer ID','Customer','Requests','Quotations','Committed sales','Gross sales BDT'];query=Prisma.sql`SELECT c.id,c.name,requests.count::text AS requests,quotes.count::text AS quotations,sales.count::text AS sales,COALESCE(sales.total,0)::text AS total FROM "Customer" c CROSS JOIN LATERAL(SELECT COUNT(*) AS count FROM "CustomerRequest" r WHERE r."customerId"=c.id AND r."archivedAt" IS NULL AND r."createdAt">=${since} AND r."createdAt"<${until}) requests CROSS JOIN LATERAL(SELECT COUNT(*) AS count FROM "Quotation" q WHERE q."customerId"=c.id AND q."archivedAt" IS NULL AND q."createdAt">=${since} AND q."createdAt"<${until}) quotes CROSS JOIN LATERAL(SELECT COUNT(*) AS count,SUM(s.total) AS total FROM "Sale" s WHERE s."customerId"=c.id AND s.state='COMMITTED' AND s."demoScope" IS NULL AND s."saleDate">=${since}::date AND s."saleDate"<${until}::date) sales WHERE requests.count+quotes.count+sales.count>0 ORDER BY COALESCE(sales.total,0) DESC,c.id`;break;
  case 'quotations':columns=['Request type','Latest status','Quotations','Offered total BDT'];query=Prisma.sql`WITH latest AS(SELECT DISTINCT ON(v."quotationId") COALESCE(r.kind::text,'UNLINKED') AS kind,v.status,v.total FROM "QuotationVersion" v JOIN "Quotation" q ON q.id=v."quotationId" LEFT JOIN "CustomerRequest" r ON r.id=q."requestId" WHERE q."archivedAt" IS NULL AND q."createdAt">=${since} AND q."createdAt"<${until} ORDER BY v."quotationId",v.revision DESC) SELECT kind,status::text AS status,COUNT(*)::text AS quotations,SUM(total)::text AS total FROM latest GROUP BY kind,status ORDER BY kind,status`;break;
  case 'inventory':columns=['SKU','Product','Unit','On hand','Reorder point','Availability'];query=Prisma.sql`SELECT COALESCE(p.sku,'') AS sku,p.slug AS product,p.unit AS unit,i.quantity::text AS quantity,i."reorderPoint"::text AS reorder,CASE WHEN i.quantity<=i."reorderPoint" THEN 'At or below reorder point' ELSE 'Stock available' END AS availability FROM "Inventory" i JOIN "Product" p ON p.id=i."productId" WHERE p."archivedAt" IS NULL ORDER BY (i.quantity<=i."reorderPoint") DESC,p.id`;break;
  case 'staff':columns=['Staff name','Audit events','Last activity'];query=Prisma.sql`SELECT u."displayName" AS name,COUNT(a.id)::text AS events,MAX(a."createdAt")::text AS latest FROM "User" u JOIN "AuditLog" a ON a."actorId"=u.id WHERE a."createdAt">=${since} AND a."createdAt"<${until} AND EXISTS(SELECT 1 FROM "RoleAssignment" ra JOIN "Role" r ON r.id=ra."roleId" WHERE ra."userId"=u.id AND r.kind!='CUSTOMER') AND NOT(u."displayName"='LOCAL VERIFICATION ONLY' AND u.email LIKE '%@example.invalid') GROUP BY u.id ORDER BY COUNT(a.id) DESC,u.id`;break;
 }
 return {columns,query};
}
function filteredQuery(kind:ReportKind,query:Prisma.Sql,filters:ReportFilters){
 const conditions:Prisma.Sql[]=[];
 if(filters.q)conditions.push(Prisma.sql`to_jsonb(report_filtered)::text ILIKE ${`%${filters.q}%`}`);
 if(filters.availability)conditions.push(Prisma.sql`availability=${filters.availability==='low'?'At or below reorder point':'Stock available'}`);
 if(filters.status)conditions.push(Prisma.sql`status=${filters.status}`);
 if(filters.balanceState)conditions.push(Prisma.sql`balance::numeric ${filters.balanceState==='due'?Prisma.raw('>'):Prisma.raw('<')} 0`);
 let result=conditions.length?Prisma.sql`SELECT * FROM (${query}) AS report_filtered WHERE ${Prisma.join(conditions,' AND ')}`:query;
 if(filters.sort){const direction=filters.dir==='asc'?'ASC':'DESC';result=Prisma.sql`SELECT * FROM (${result}) AS report_sorted ORDER BY ${Prisma.raw(`"${filters.sort}"`)} ${Prisma.raw(direction)}`;}
 return result;
}
function summarySql(kind:ReportKind,query:Prisma.Sql){
 const expr:Record<ReportKind,string>={
  sales:'COALESCE(SUM(sales::numeric),0)::text AS count,COALESCE(SUM(total::numeric),0)::text AS gross,COALESCE(AVG(total::numeric/NULLIF(sales::numeric,0)),0)::text AS average',
  payments:'COALESCE(SUM(payments::numeric),0)::text AS count,COALESCE(SUM(total::numeric),0)::text AS collected,COALESCE(AVG(total::numeric/NULLIF(payments::numeric,0)),0)::text AS average',
  balances:'COUNT(*)::text AS count,COALESCE(SUM(total::numeric),0)::text AS gross,COALESCE(SUM(credits::numeric),0)::text AS credits,COALESCE(SUM(receipts::numeric),0)::text AS receipts,COALESCE(SUM(refunds::numeric),0)::text AS refunds,COALESCE(SUM(balance::numeric),0)::text AS outstanding',
  requests:'COALESCE(SUM(requests::numeric),0)::text AS count,COUNT(DISTINCT kind)::text AS kinds',
  products:'COUNT(*)::text AS count,COALESCE(SUM(quantity::numeric),0)::text AS quantity,COALESCE(SUM(value::numeric),0)::text AS value',
  services:'COALESCE(SUM(requests::numeric),0)::text AS count,COALESCE(SUM(completed::numeric),0)::text AS completed,COALESCE(SUM(cancelled::numeric),0)::text AS cancelled',
  customers:'COALESCE(SUM(requests::numeric),0)::text AS requests,COALESCE(SUM(quotations::numeric),0)::text AS quotations,COALESCE(SUM(sales::numeric),0)::text AS count,COALESCE(SUM(total::numeric),0)::text AS gross',
  quotations:'COALESCE(SUM(quotations::numeric),0)::text AS count,COALESCE(SUM(total::numeric),0)::text AS offered',
  inventory:'COUNT(*)::text AS count,COALESCE(SUM(quantity::numeric),0)::text AS stock,COALESCE(SUM(reorder::numeric),0)::text AS reorder_point,COUNT(*) FILTER(WHERE availability=\'At or below reorder point\')::text AS reorder',
  staff:'COALESCE(SUM(events::numeric),0)::text AS events,COUNT(*)::text AS count',
 };
 return Prisma.sql`SELECT COUNT(*)::text AS __total,${Prisma.raw(expr[kind])} FROM (${query}) report_rows`;
}
function breakdownQuery(kind:ReportKind,query:Prisma.Sql,since:Date,until:Date,filters:ReportFilters={}){
 switch(kind){
  case 'sales':return Prisma.sql`SELECT CASE WHEN p.id IS NULL THEN 'Other sale lines' ELSE p.slug END AS label,SUM(i."lineTotal")::text AS value,SUM(i.quantity)::text AS count,'currency'::text AS format FROM "SaleItem" i JOIN "Sale" s ON s.id=i."saleId" LEFT JOIN "Product" p ON p.id=i."productId" WHERE s.state='COMMITTED' AND s."demoScope" IS NULL AND s."saleDate">=${since}::date AND s."saleDate"<${until}::date AND s."saleDate" IN (SELECT day::date FROM (${query}) AS sales_days) GROUP BY p.id,p.slug ORDER BY SUM(i."lineTotal") DESC,p.slug LIMIT 12`;
  case 'payments':return Prisma.sql`SELECT m.label AS label,SUM(a.amount)::text AS value,COUNT(DISTINCT p.id)::text AS count,'currency'::text AS format FROM "PaymentRecord" p JOIN "PaymentMethod" m ON m.id=p."methodId" JOIN "PaymentAllocation" a ON a."paymentId"=p.id JOIN "Sale" s ON s.id=a."saleId" WHERE p.state='POSTED' AND p."demoScope" IS NULL AND s.state='COMMITTED' AND s."demoScope" IS NULL AND p."receivedAt">=${since} AND p."receivedAt"<${until} AND (p."receivedAt" AT TIME ZONE 'UTC')::date IN (SELECT day::date FROM (${query}) AS payment_days) AND (${filters.method??null}::text IS NULL OR m.label=${filters.method??''}) GROUP BY m.id ORDER BY SUM(a.amount) DESC,m.label LIMIT 12`;
  case 'balances':return Prisma.sql`SELECT customer AS label,SUM(balance::numeric)::text AS value,COUNT(*)::text AS count,'currency'::text AS format FROM (${query}) AS balances GROUP BY customer ORDER BY ABS(SUM(balance::numeric)) DESC,customer LIMIT 12`;
  case 'requests':return Prisma.sql`SELECT kind||' · '||status AS label,SUM(requests::numeric)::text AS value,SUM(requests::numeric)::text AS count,'number'::text AS format FROM (${query}) AS requests GROUP BY kind,status ORDER BY SUM(requests::numeric) DESC,kind,status LIMIT 12`;
  case 'products':return Prisma.sql`SELECT product||CASE WHEN unit='' THEN '' ELSE ' · '||unit END AS label,SUM(value::numeric)::text AS value,SUM(quantity::numeric)::text AS count,'currency'::text AS format FROM (${query}) AS products GROUP BY product,unit ORDER BY SUM(value::numeric) DESC,product LIMIT 12`;
  case 'services':return Prisma.sql`SELECT service AS label,SUM(requests::numeric)::text AS value,SUM(requests::numeric)::text AS count,'number'::text AS format FROM (${query}) AS services GROUP BY service ORDER BY SUM(requests::numeric) DESC,service LIMIT 12`;
  case 'customers':return Prisma.sql`SELECT name AS label,SUM(total::numeric)::text AS value,SUM(sales::numeric)::text AS count,'currency'::text AS format FROM (${query}) AS customers GROUP BY name ORDER BY SUM(total::numeric) DESC,name LIMIT 12`;
  case 'quotations':return Prisma.sql`SELECT kind||' · '||status AS label,SUM(total::numeric)::text AS value,SUM(quotations::numeric)::text AS count,'currency'::text AS format FROM (${query}) AS quotations GROUP BY kind,status ORDER BY SUM(total::numeric) DESC,kind,status LIMIT 12`;
  case 'inventory':return Prisma.sql`SELECT availability AS label,SUM(quantity::numeric)::text AS value,COUNT(*)::text AS count,'number'::text AS format FROM (${query}) AS inventory GROUP BY availability ORDER BY availability`;
  case 'staff':return Prisma.sql`SELECT name AS label,SUM(events::numeric)::text AS value,SUM(events::numeric)::text AS count,'number'::text AS format FROM (${query}) AS staff GROUP BY name ORDER BY SUM(events::numeric) DESC,name LIMIT 12`;
 }
}
function paymentMethodOptions(since:Date,until:Date){
 return Prisma.sql`SELECT DISTINCT m.label AS method FROM "PaymentRecord" p JOIN "PaymentMethod" m ON m.id=p."methodId" JOIN "PaymentAllocation" a ON a."paymentId"=p.id JOIN "Sale" s ON s.id=a."saleId" WHERE p.state='POSTED' AND p."demoScope" IS NULL AND s.state='COMMITTED' AND s."demoScope" IS NULL AND p."receivedAt">=${since} AND p."receivedAt"<${until} ORDER BY m.label LIMIT 50`;
}
function metrics(kind:ReportKind,row:Record<string,string>):ReportMetric[]{
 const n=(key:string)=>row[key]??'0';
 const make=(key:string,label:string,value:string,format:'currency'|'number',definition:string):ReportMetric=>({key,label,value,format,definition});
 switch(kind){
  case 'sales':return [make('gross','Gross sales',n('gross'),'currency','Committed sale totals before return credits.'),make('count','Committed sales',n('count'),'number','Number of committed, non-demo sales.'),make('average','Average order value',n('average'),'currency','Gross sales divided by committed sales.')];
  case 'payments':return [make('collected','Collected payments',n('collected'),'currency','Posted allocations to committed sales.'),make('count','Payments',n('count'),'number','Distinct posted payment records.'),make('average','Average payment',n('average'),'currency','Allocated receipts divided by payment count.')];
  case 'balances':return [make('outstanding','Outstanding balance',n('outstanding'),'currency','Gross less return credits and receipts, plus refunds.'),make('count','Accounts with balance',n('count'),'number','Committed sales with a non-zero balance.'),make('credits','Return credits',n('credits'),'currency','Posted sale return credits.'),make('receipts','Allocated receipts',n('receipts'),'currency','Posted allocations on committed sales.'),make('refunds','Refunds',n('refunds'),'currency','Posted refunds for posted sale returns.')];
  case 'requests':return [make('count','Requests',n('count'),'number','Non-archived requests created in the range.'),make('kinds','Request types',n('kinds'),'number','Distinct request kinds in the result.')];
  case 'products':return [make('value','Product line value',n('value'),'currency','Committed linked product lines before discounts and tax.'),make('quantity','Quantity sold',n('quantity'),'number','Sum of sale line quantities.'),make('count','Products / units',n('count'),'number','Distinct product and unit groups.')];
  case 'services':return [make('count','Service requests',n('count'),'number','Distinct requests selecting services.'),make('completed','Completed',n('completed'),'number','Requests currently marked completed.'),make('cancelled','Cancelled',n('cancelled'),'number','Requests currently marked cancelled.')];
  case 'customers':return [make('gross','Gross sales',n('gross'),'currency','Committed non-demo customer sales.'),make('count','Committed sales',n('count'),'number','Customer linked committed sales.'),make('requests','Requests',n('requests'),'number','Non-archived customer requests.'),make('quotations','Quotations',n('quotations'),'number','Non-archived customer quotations.')];
  case 'quotations':return [make('offered','Offered total',n('offered'),'currency','Latest quotation revision amounts; not recorded revenue.'),make('count','Quotations',n('count'),'number','Non-archived quotations created in the range.')];
  case 'inventory':return [make('count','Products stocked',n('count'),'number','Active products with inventory records.'),make('stock','Units on hand',n('stock'),'number','Current inventory quantity.'),make('reorder','At reorder point',n('reorder'),'number','Products at or below their reorder point.')];
  case 'staff':return [make('events','Audit events',n('events'),'number','Recorded audit events by staff.'),make('count','Staff with activity',n('count'),'number','Staff accounts with events in the range.')];
 }
}
function breakdownTitle(kind:ReportKind){
 const titles:Record<ReportKind,string>={sales:'Product line value by product',payments:'Allocated receipts by payment method',balances:'Outstanding balance by customer',requests:'Requests by type and status',products:'Line value by product and unit',services:'Requests by service',customers:'Sales by customer',quotations:'Offered value by request type and status',inventory:'Stock by availability',staff:'Audit events by staff'};
 return titles[kind];
}
function tableTotals(kind:ReportKind,row:Record<string,string>):string[]{
 const n=(key:string)=>row[key]??'0';
 switch(kind){
  case 'sales':return ['Summary · full range',n('count'),n('gross')];
  case 'payments':return ['Summary · full range',n('count'),n('collected')];
  case 'balances':return ['Summary · full range','','',n('gross'),n('credits'),n('receipts'),n('refunds'),n('outstanding')];
  case 'requests':return ['Summary · full range','',n('count')];
  case 'products':return ['Summary · full range','','',n('quantity'),n('value')];
  case 'services':return ['Summary · full range',n('count'),n('completed'),n('cancelled')];
  case 'customers':return ['Summary · full range','',n('requests'),n('quotations'),n('count'),n('gross')];
  case 'quotations':return ['Summary · full range','',n('count'),n('offered')];
  case 'inventory':return ['Summary · snapshot','','',n('stock'),n('reorder_point'),''];
  case 'staff':return ['Summary · full range',n('events'),''];
 }
}
export async function businessReport(actor:AccessProfile,kind:ReportKind,range:ReturnType<typeof reportRange>,options:{page:number;exporting:boolean;summaryOnly?:boolean},filters:ReportFilters={}):Promise<BusinessReport>{
 if(!canReadReport(actor,kind))throw new HttpError(403,'REPORT_PERMISSION_REQUIRED');
 try{filters=validateReportFilters(kind,filters);}catch{throw new HttpError(422,'INVALID_REPORT_FILTER');}
 const {since,until,days,from,to}=range,limit=options.exporting?10000:100,offset=options.exporting?0:(options.page-1)*limit;
 const {columns,query:baseQuery}=reportQuery(kind,since,until,filters),query=filteredQuery(kind,baseQuery,filters);
 const priorRange=kind!=='inventory'&&!options.exporting?(()=>{const priorUntil=new Date(since),priorSince=new Date(since);priorSince.setUTCDate(priorSince.getUTCDate()-days);return {priorSince,priorUntil};})():null;
 const priorQuery=priorRange?filteredQuery(kind,reportQuery(kind,priorRange.priorSince,priorRange.priorUntil,filters).query,filters):null;
 const seriesQuery=!options.exporting&&!options.summaryOnly&&(kind==='sales'||kind==='payments')?Prisma.sql`SELECT * FROM (${query}) AS report_series ORDER BY day ASC`:!options.exporting&&!options.summaryOnly&&kind==='balances'?Prisma.sql`SELECT day AS date,SUM(balance::numeric)::text AS value,COUNT(*)::text AS count FROM (${query}) report_balance_series GROUP BY day ORDER BY day`:null;
 const [records,statsRows,breakdownRows,priorRows,seriesRows,methodRows]=await Promise.all([
  options.summaryOnly?Promise.resolve([] as Record<string,string>[]):prisma.$queryRaw<Record<string,string>[]>(Prisma.sql`${query} LIMIT ${limit+1} OFFSET ${offset}`),
  options.exporting?Promise.resolve([] as Record<string,string>[]):prisma.$queryRaw<Record<string,string>[]>(summarySql(kind,query)),
  options.exporting||options.summaryOnly?Promise.resolve([] as Record<string,string>[]):prisma.$queryRaw<Record<string,string>[]>(breakdownQuery(kind,query,since,until,filters)),
  priorQuery?prisma.$queryRaw<Record<string,string>[]>(summarySql(kind,priorQuery)):Promise.resolve([] as Record<string,string>[]),
  seriesQuery?prisma.$queryRaw<Record<string,string>[]>(seriesQuery):Promise.resolve([] as Record<string,string>[]),
  kind==='payments'&&!options.exporting&&!options.summaryOnly?prisma.$queryRaw<{method:string}[]>(paymentMethodOptions(since,until)):Promise.resolve([] as {method:string}[]),
 ]);
 if(options.exporting&&records.length>limit)throw new HttpError(422,'REPORT_EXPORT_TOO_LARGE');
 const summaryRow=statsRows[0]??{};
 const total=options.exporting?records.length:Number(summaryRow.__total??0);
 delete summaryRow.__total;
 const prior=priorQuery?priorRows[0]??{}:undefined;
 const series:BusinessReport['series']=[];
 if(kind==='sales'||kind==='payments')for(const row of seriesRows)series.push({date:String(row.day),value:Number(row.total),count:Number(kind==='sales'?row.sales:row.payments)});
 else if(kind==='balances')for(const row of seriesRows)series.push({date:String(row.date),value:Number(row.value),count:Number(row.count)});
 return {kind,title:reportDefinitions[kind].title,description:reportDefinitions[kind].description,days,from,to,page:options.exporting?1:options.page,columns,rows:records.slice(0,limit).map(row=>Object.values(row).map(String)),limit,total,totals:tableTotals(kind,summaryRow),hasNext:!options.summaryOnly&&records.length>limit,summaryOnly:options.summaryOnly,summary:{metrics:metrics(kind,summaryRow),prior},series,breakdowns:aggregateReportBreakdowns(breakdownRows.map(row=>({label:String(row.label),value:String(row.value),count:String(row.count),format:row.format as 'currency'|'number'}))),breakdownTitle:breakdownTitle(kind),breakdownValueLabel:kind==='sales'?'Product line value':kind==='payments'?'Allocated receipts':kind==='balances'?'Outstanding balance':kind==='products'?'Line value':kind==='customers'?'Gross sales':kind==='quotations'?'Offered value':kind==='inventory'?'Units on hand':kind==='staff'?'Audit events':'Requests',filterOptions:kind==='payments'?{methods:methodRows.map(row=>row.method)}:undefined};
}
export async function businessReportOverview(actor:AccessProfile,range:ReturnType<typeof reportRange>,summaryOnly=false):Promise<BusinessReportOverview>{
 const kinds=permittedReportKinds(actor),segments=await Promise.all(kinds.map(kind=>businessReport(actor,kind,range,{page:1,exporting:false,summaryOnly})));
 const metrics:ReportMetric[]=[],prior:Record<string,string>={},rows:string[][]=[];
 for(const segment of segments){for(const metric of segment.summary?.metrics||[]){const key=`${segment.kind}.${metric.key}`,copy={...metric,key,label:`${segment.title} · ${metric.label}`};metrics.push(copy);const baseline=segment.summary?.prior?.[metric.key];if(baseline!==undefined)prior[key]=baseline;rows.push([segment.title,metric.label,metric.format==='currency'?formatReportCurrency(metric.value):metric.value]);}}
 return {kind:'overview',title:'All Segments Overview',description:'Headline metrics from every report segment available to your role. Values use committed, non-demo records, BDT and the selected UTC boundaries.',days:range.days,from:range.from,to:range.to,columns:['Report segment','Metric','Value'],rows,segments,summaryOnly,summary:{metrics,prior}};
}
