import test from 'node:test';
import assert from 'node:assert/strict';
import {canReadReport,reportCsv,isReportKind,reportRange} from '../lib/business/reporting.ts';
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
