import test from 'node:test';
import assert from 'node:assert/strict';
import {aggregateReportBreakdowns,canReadReport,compareReportValue,fillReportDates,formatReportCurrency,hasReportRows,isReportKind,permittedReportKinds,reportCsv,reportDonutPadding,reportDonutStroke,reportRange,sumReportDecimals,validateReportFilters} from '../lib/business/reporting.ts';
import {canOpenModule} from '../lib/business/workspace-access.ts';
const actor={id:'unit-staff',active:true,root:false,customerOnly:false,roles:[],allowed:['reports.view','products.view','sales.view','reports.export'],denied:[]};
test('Report permissions require all source scopes and apply to navigation',()=>{assert(canReadReport(actor,'products'));assert(canOpenModule(actor,'product-performance'));assert(!canReadReport({...actor,denied:['sales.view']},'products'));assert(!canOpenModule({...actor,denied:['sales.view']},'product-performance'));assert(!canReadReport({...actor,customerOnly:true},'products'));assert(!canReadReport({...actor,active:false},'products'));assert(!canReadReport(actor,'staff'));assert(canReadReport({...actor,root:true},'staff'));assert(!isReportKind('__proto__'));assert(!isReportKind('unknown'));});
test('CSV exports escape spreadsheet formulas, quotes and line breaks',()=>{const csv=reportCsv({kind:'customers',title:'',description:'',days:30,limit:100,columns:['Name','Total'],rows:[['=1+1','10.00'],['A "quoted"\nname','2.50']]});assert(csv.includes('"\'=1+1"'));assert(csv.includes('"A ""quoted""\nname"'));assert(csv.includes('"10.00"'));});

test('Report ranges validate actual calendar days and include the complete final UTC day',()=>{
 const range=reportRange({from:'2024-02-29',to:'2024-03-01'});assert.equal(range.days,2);assert.equal(range.since.toISOString(),'2024-02-29T00:00:00.000Z');assert.equal(range.until.toISOString(),'2024-03-02T00:00:00.000Z');
 assert.equal(reportRange({days:'7'},new Date('2026-12-17T23:59:59Z')).from,'2026-12-11');
 for(const input of [{from:'2026-02-29',to:'2026-03-01'},{from:'2026-12-20',to:'2026-12-17'},{from:'2026-12-17'},{from:'',to:''},{from:'0000-01-01',to:'0000-01-02'},{days:'0'},{from:'2000-01-01',to:'2026-12-17'}])assert.throws(()=>reportRange(input));
});
test('Financial, request and quotation reports require every underlying data permission',()=>{
 assert(canReadReport(actor,'sales'));assert(!canReadReport(actor,'payments'));assert(!canReadReport(actor,'balances'));assert(!canReadReport(actor,'requests'));assert(!canReadReport({...actor,allowed:[...actor.allowed,'quotations.view']},'quotations'));
 assert(canReadReport({...actor,allowed:[...actor.allowed,'payments.view']},'balances'));assert(!canOpenModule({...actor,denied:['sales.view']},'sales-analytics'));
});
test('Report date filling preserves sparse zero days and a single-day point',()=>{
 assert.deepEqual(fillReportDates('2026-12-15','2026-12-17',[{date:'2026-12-17',value:199,count:1}]),[
  {date:'2026-12-15',value:0,count:0},{date:'2026-12-16',value:0,count:0},{date:'2026-12-17',value:199,count:1},
 ]);
 assert.deepEqual(fillReportDates('2026-12-17','2026-12-17',[{date:'2026-12-17',value:0.1+0.2,count:1}]),[{date:'2026-12-17',value:0.1+0.2,count:1}]);
});
test('Comparison math handles positive, negative and absent baselines',()=>{
 assert.equal(compareReportValue(125,100),25);assert.equal(compareReportValue(75,100),-25);assert.equal(compareReportValue(5,0),null);
 assert.equal(compareReportValue(-75,-100),25);assert.equal(compareReportValue(-125,-100),-25);
});
test('Summary and breakdown decimal aggregations preserve precision',()=>{
 assert.equal(sumReportDecimals(['0.10','0.20','1000000000000000000.01']),'1000000000000000000.31');
 assert.equal(formatReportCurrency('1234567.895'),'৳1,234,567.90');
 assert.deepEqual(aggregateReportBreakdowns([{label:'Cash',value:'0.10',count:'1',format:'currency'},{label:'Cash',value:'0.20',count:'2',format:'currency'}]),[{label:'Cash',value:'0.3',count:'3',format:'currency'}]);
});
test('Overview exposes only report segments authorized by the active actor',()=>{
 assert.deepEqual(permittedReportKinds(actor),['sales','products']);
 assert.deepEqual(permittedReportKinds({...actor,allowed:['reports.view','sales.view']}),['sales']);
 assert.deepEqual(permittedReportKinds({...actor,allowed:['reports.view']}),[]);
});
test('Report filters reject invalid enum and sort fields while preserving q as a bound value',()=>{
 assert.deepEqual(validateReportFilters('inventory',{q:"' OR 1=1 --",availability:'low',sort:'quantity',dir:'asc'}),{q:"' OR 1=1 --",availability:'low',status:undefined,method:undefined,balanceState:undefined,sort:'quantity',dir:'asc'});
 assert.equal(validateReportFilters('requests',{status:'COMPLETED',sort:'status'}).status,'COMPLETED');
 assert.equal(validateReportFilters('payments',{method:'Cash',sort:'total'}).method,'Cash');
 assert.equal(validateReportFilters('balances',{balanceState:'credit',sort:'balance'}).balanceState,'credit');
 for(const [kind,input] of [['sales',{status:'COMPLETED'}],['sales',{method:'Cash'}],['payments',{balanceState:'due'}],['requests',{status:'UNKNOWN'}],['balances',{balanceState:'even'}]])assert.throws(()=>validateReportFilters(kind,input));
 for(const [kind,input] of [['inventory',{availability:'all'}],['sales',{availability:'low'}],['sales',{sort:'unknown'}],['sales',{dir:'sideways'}],['products',{q:'x'.repeat(121)}]])assert.throws(()=>validateReportFilters(kind,input));
});
test('Donut formatting handles one slice without seam and keeps currency exact',()=>{
 assert.equal(reportDonutPadding(1),0);assert.equal(reportDonutStroke(1),'none');assert.equal(reportDonutPadding(2),2);assert.equal(reportDonutStroke(2),'var(--a-surface)');
 assert.equal(formatReportCurrency('199'),'৳199.00');
 assert.match(reportCsv({columns:['Segment','Metric','Value'],rows:[['=1+1','Gross','৳199.00']]}),/"'=1\+1"/);
});
test('Empty report state activates only when the real result count is zero',()=>{
 assert.equal(hasReportRows(0),false);assert.equal(hasReportRows(undefined),false);assert.equal(hasReportRows(1),true);
 assert.deepEqual(aggregateReportBreakdowns([]),[]);
});
