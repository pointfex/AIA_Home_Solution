import {hasAccess, type AccessProfile} from './access.ts';

import {reportModules,canReadReport} from './reporting.ts';
// The same policy controls navigation and direct server-rendered module routes.
const scopes:Record<string,string>={
 notifications:'requests',activities:'audit',tasks:'tasks',customers:'customers',requests:'requests',consultations:'requests',
 'quotation-register':'quotations','sales-memos':'documents',invoices:'documents',payments:'payments',orders:'sales',returns:'returns',bookings:'requests','site-visits':'requests',
 products:'products',categories:'categories',collections:'products',inventory:'inventory','private-pricing':'pricing',services:'services','service-categories':'categories','product-service-mapping':'services',
 applications:'applications',homepage:'content',info:'content',contact:'content',projects:'projects',clients:'content',partners:'content',reviews:'content',certificates:'content',careers:'content',navigation:'content',footer:'company',translations:'content',
 quotations:'quotations','memo-studio':'documents',documents:'documents',email:'email',templates:'email',dispatch:'email',
 'sales-analytics':'reports','quotation-analytics':'reports','customer-analytics':'reports','product-performance':'reports','service-performance':'reports','staff-activity':'reports','financial-reports':'reports',operations:'requests',exports:'reports',
 users:'users','audit-logs':'audit',settings:'company',
};
export const administrationAliases:Record<string,{page:string;tab?:string}> = {
 about:{page:'info'},
 'root-admin':{page:'users'},
 staff:{page:'users'},
 'staff-management':{page:'users'},
 roles:{page:'users',tab:'roles'},
 permissions:{page:'users',tab:'roles'},
 'company-settings':{page:'settings'},
 'system-settings':{page:'settings',tab:'security'},
 company:{page:'settings'},
 access:{page:'users'},
};
export function administrationAlias(id:string){
 return Object.hasOwn(administrationAliases,id)?administrationAliases[id]:undefined;
}
export function canonicalModule(id:string){return administrationAlias(id)?.page??(id==='home'?'homepage':id);}
export function canOpenModule(actor:AccessProfile,id:string){
 if(actor.kind==='STAFF')return actor.active&&!actor.customerOnly&&['orders','requests','email'].includes(id);
 if(id==='sales-documents')return hasAccess(actor,'quotations.view')||hasAccess(actor,'documents.view');
 if(id==='notifications')return hasAccess(actor,'requests.view')||hasAccess(actor,'tasks.view');
 if(id==='returns')return hasAccess(actor,'returns.view')&&hasAccess(actor,'sales.view');
 if(reportModules[id])return canReadReport(actor,reportModules[id]);
 if(id==='private-pricing')return hasAccess(actor,'pricing.view')&&hasAccess(actor,'products.view');
 if(id==='dashboard')return actor.active&&!actor.customerOnly;
 if(id==='root-admin'||id==='audit-logs'||id==='activities')return actor.active&&actor.root&&!actor.customerOnly;
 return !!scopes[id]&&hasAccess(actor,`${scopes[id]}.view`);
}
export const connectedModules=['reviews','certificates','navigation','tasks','returns','email','templates','dispatch','operations','applications','product-performance','service-performance','staff-activity','translations','footer','collections','private-pricing','product-service-mapping','system-settings','exports','contact','careers','notifications','activities','service-categories','sales-analytics','financial-reports','quotation-analytics','customer-analytics','bookings','site-visits','orders','payments','inventory','customers','services','quotations','quotation-register','sales-documents','memo-studio','sales-memos','invoices','documents','dashboard','products','categories','homepage','info','projects','clients','partners','settings','requests','consultations','root-admin','users','roles','permissions','staff','audit-logs'];
