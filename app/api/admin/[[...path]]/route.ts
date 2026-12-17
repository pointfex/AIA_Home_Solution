import {requestDateRange,requestOrderBy,requestStatusFilter} from "@/lib/business/request-inbox";
import {revalidateTag} from "next/cache";
import {ZodError,z} from "zod";
import {Prisma} from "@prisma/client";
import {prisma} from "@/lib/prisma";
import {hasAccess,primaryRole} from "@/lib/business/access";
import {authorize,principal,HttpError,requireOrigin,jsonBody} from "@/lib/server/security";
import {reorderCatalog,listProducts,saveProduct,productState,saveCategory,adjustStock,archiveCategory,savePublicPriceVisibility,saveProductPriceVisibility} from "@/lib/server/catalog";
import {saveContent,publishContent,archiveContent,reorderContent,saveCompany,saveService,publishService,archiveService} from "@/lib/server/cms";
import {administrationMutation,MFA_SETUP_PATH} from "@/lib/server/administration-step-up";
import {accountStatus} from "@/lib/business/administration";
import {accountAvatarUrl} from "@/lib/business/administration-avatar";
import {activityHistory,listDirectory} from "@/lib/server/administration";
import {updateAccess} from "@/lib/server/access-management";
import {saveQuotation,quoteAction,saveCommercialDraft,documentAction,commitSale,recordPayment,receiptDraft,documentContext,issuedPreview,documentFromSale,recordDelivery,recordQuotationDispatch,archiveQuotation,archiveCommercialDocument} from "@/lib/server/commercial";
import {inviteStaff} from "@/lib/server/onboarding";
import {requestSearchWhere,quotationSearchWhere,documentSearchWhere,saleSearchWhere} from "@/lib/server/phone-search";
import {sensitiveSession} from "@/lib/server/sensitive-session";
import {privateIdentityEmails} from "@/lib/server/identity-privacy";
import {redactIdentities} from "@/lib/business/identity-redaction";
import {customerProfile,customerAction,requestAction} from '@/lib/server/relationships';
import {dashboardData} from '@/lib/server/dashboard';
import {grantQuotation} from '@/lib/server/portal';
import {documentSettings,saveDocumentSettings,saveDefaultCommercialTerms} from '@/lib/server/document-settings';
import {orderStatus} from '@/lib/business/order-status';
import {businessReport,businessReportOverview} from '@/lib/server/reports';
import {isReportKind,reportCsv,reportRange,validateReportFilters,type BusinessReport} from '@/lib/business/reporting';
import {saveReorderPoint,savePaymentMethod} from '@/lib/server/operations-settings';
import {paymentMethodOptions} from '@/lib/business/payment-methods';
import {internalEmailSuffix} from "@/lib/business/auth-identity.mjs";
const operationalRequests={archivedAt:null,NOT:{guest:{is:{name:'LOCAL VERIFICATION ONLY',email:{endsWith:'@example.invalid'}}}}};
const operationalCategory={NOT:{slug:{startsWith:'local-qa-'}}};
type Context={params:Promise<{path?:string[]}>};
const revisionInput=z.object({revision:z.number().int().nonnegative()}).strict();
const privateHeaders={"Cache-Control":"private, no-store","X-Robots-Tag":"noindex, nofollow"};
async function handle(request:Request,{params}:Context) {
  try {
    const [resource="me",rawId,rawAction,...extra]=(await params).path||[],url=new URL(request.url);
    if(extra.length||[resource,rawId,rawAction].some(part=>part&&part.length>200))throw new HttpError(404,"UNKNOWN_ROUTE");
    const isPriceVisibilityRoute=resource==="products"&&(rawId==="price-visibility"&&!rawAction||rawId==="settings"&&rawAction==="price-visibility");
    const id=isPriceVisibilityRoute?"settings":rawId,action=isPriceVisibilityRoute?"price-visibility":rawAction;
    const identity=await principal(request.headers);
    if(!identity)throw new HttpError(401,"AUTHENTICATION_REQUIRED");
    if(identity.customerOnly)throw new HttpError(403,"PERMISSION_DENIED");
    if(identity.kind==="STAFF"&&(request.method!=="GET"||!["me","requests","sales"].includes(resource)))throw new HttpError(403,"PERMISSION_DENIED");
    if(resource==="me"&&request.method==="GET")return Response.json(identity,{headers:privateHeaders});
    if(resource==='tasks')throw new HttpError(404,'MODULE_REMOVED');
    if(resource==='dashboard'){
      if(request.method!=='GET'||id)throw new HttpError(405,'READ_ONLY_DASHBOARD');
      const actor=identity;
      const days=[7,30,90].includes(Number(url.searchParams.get('days')))?Number(url.searchParams.get('days')):30;
      return Response.json(await dashboardData(actor,days),{headers:privateHeaders});
    }
    if(resource==='notifications'){
      if(action||!['GET','PATCH'].includes(request.method))throw new HttpError(405,'METHOD_REJECTED');
      const actor=identity;const notificationKinds=hasAccess(actor,'requests.view')?[{NOT:{kind:{startsWith:'Task assigned or updated:'}}}]:[];if(!notificationKinds.length)throw new HttpError(403,'PERMISSION_DENIED');
      if(request.method==='GET'){if(id)throw new HttpError(404,'UNKNOWN_NOTIFICATION_ROUTE');const notifications=await prisma.notification.findMany({where:{userId:actor.id,OR:notificationKinds},select:{id:true,kind:true,readAt:true,createdAt:true},orderBy:{createdAt:'desc'},take:100});return Response.json(actor.root?notifications:redactIdentities(notifications,await privateIdentityEmails(prisma)),{headers:privateHeaders});}
      requireOrigin(request);z.object({read:z.literal(true)}).strict().parse(await jsonBody(request));if(!id)throw new HttpError(422,'NOTIFICATION_ID_REQUIRED');const changed=await prisma.notification.updateMany({where:{id,userId:actor.id,OR:notificationKinds},data:{readAt:new Date()}});if(!changed.count)throw new HttpError(404,'NOTIFICATION_NOT_FOUND');return Response.json({saved:true},{headers:privateHeaders});
    }
    const resourceScope=resource==="document-settings"||resource==="system-status"?"company":resource==="dashboard"?"reports":resource==="payment-methods"?"payments":["staff","invitations"].includes(resource)?"users":resource;
    const permittedActions:Record<string,string[]>={products:['publish','unpublish','archive','price-visibility'],categories:['archive'],services:['publish','unpublish','archive'],content:['publish','unpublish','archive'],projects:['publish','unpublish','archive'],company:['publish'],customers:['archive','followup'],requests:['note','visit'],quotations:['submit','approve','issue','preview','portal-grant','portal-revoke','mark-sent','archive'],documents:['submit','approve','issue','preview','archive'],inventory:['threshold'],sales:['commit','document','deliver'],payments:['receipt']};
    if(action&&!permittedActions[resource]?.includes(action))throw new HttpError(404,'UNKNOWN_ACTION');
    if(action==="price-visibility"&&request.method!=="POST")throw new HttpError(405,'ACTION_METHOD_REJECTED');
    if(action&&(request.method==='GET')!==(action==='preview'))throw new HttpError(405,'ACTION_METHOD_REJECTED');
    let permission=action?.startsWith('portal-')?'manage':(resource==='payments'&&action==='receipt'||resource==='sales'&&action==='document')?'view':request.method==="GET"?"view":action==="commit"?"create":action==="approve"?"approve":action==="issue"?"issue":action==="publish"||action==="unpublish"||action==="price-visibility"?"publish":action==="archive"?"archive":['users','roles','staff','invitations','payment-methods'].includes(resource)?"manage":request.method==="POST"&&!id?"create":"update";
    if((resource==="company"||resource==="document-settings")&&request.method!=="GET"&&!action)permission="update";
    if(resource==="requests"&&request.method!=="GET")permission="update";
    if(resource==="payments"&&request.method!=="GET"&&!action)permission="create";
    if(resource==="inventory"&&request.method!=="GET")permission="update";
    const actor=identity;if(!hasAccess(actor,`${resourceScope}.${permission}`))throw new HttpError(403,"PERMISSION_DENIED");
    // Prepared modules outside the verified release MVP stay closed server-side.
    if(resource==='media'&&request.method!=='GET')throw new HttpError(501,'MODULE_NOT_ENABLED_FOR_RELEASE');
    if(request.method==='GET'&&resource==='customers'&&id){let result:unknown=await customerProfile(actor,id);if(!actor.root)result=redactIdentities(result,await privateIdentityEmails(prisma));return Response.json(result,{headers:privateHeaders});}
    if(request.method==='GET'&&['quotations','documents'].includes(resource)&&id==='defaults'){return Response.json(await documentSettings(),{headers:privateHeaders});}
    if(request.method==='GET'&&['quotations','documents'].includes(resource)&&id==='context'){
      let result=JSON.parse(JSON.stringify(await documentContext()));if(!actor.root)result=redactIdentities(result,await privateIdentityEmails(prisma));return Response.json(result,{headers:privateHeaders});
    }
    if(request.method==='GET'&&['quotations','documents'].includes(resource)&&action==='preview'){
      await authorize(resource+'.export',request.headers);if(url.searchParams.has('lang')&&url.searchParams.get('lang')!=='en')throw new HttpError(422,'INVALID_LANGUAGE');let result:unknown=await issuedPreview(resource,id);if(!actor.root)result=redactIdentities(result,await privateIdentityEmails(prisma));return Response.json(result,{headers:privateHeaders});
    }
    if(id&&id!=="reorder"&&["content","projects"].includes(resource)){const entry=await prisma.contentEntry.findUnique({where:{id},select:{kind:true}});if(resource==="projects"&&entry?.kind!=="PROJECT")throw new HttpError(404,"PROJECT_NOT_FOUND");if(resource==="content"&&entry?.kind==="PROJECT")await authorize(`projects.${permission}`,request.headers);}
    if(request.method==='DELETE')throw new HttpError(405,'USE_REVIEWED_ARCHIVE_ACTION');
    const page=Math.max(1,Math.min(10000,Math.floor(Number(url.searchParams.get("page"))||1))),q=(url.searchParams.get("q")||"").slice(0,120),skip=(page-1)*20;
    let result:unknown;
    if(request.method==="GET") {
      switch(resource) {
        case 'reports':{
          if(id)throw new HttpError(404,'UNKNOWN_REPORT');
          const days=[7,30,90].includes(Number(url.searchParams.get('days')))?Number(url.searchParams.get('days')):30;
          const kind=url.searchParams.get('kind'),exporting=url.searchParams.get('format')==='csv';
          if(kind){
            let range:ReturnType<typeof reportRange>;
            try{range=reportRange({from:url.searchParams.get('from'),to:url.searchParams.get('to'),days:url.searchParams.get('days')});}catch{throw new HttpError(422,'INVALID_REPORT_RANGE');}
            if(kind==='overview'){
              if(exporting)await authorize('reports.export',request.headers);
              const overview=await businessReportOverview(actor,range,exporting);
              if(exporting)return new Response(reportCsv(overview),{headers:{...privateHeaders,'Content-Type':'text/csv; charset=utf-8','Content-Disposition':'attachment; filename="aia-all-report-summaries.csv"'}});
              result=overview;break;
            }
            if(!isReportKind(kind))throw new HttpError(404,'UNKNOWN_REPORT');
            let filters:ReturnType<typeof validateReportFilters>;try{filters=validateReportFilters(kind,{q:url.searchParams.get('q'),availability:url.searchParams.get('availability'),status:url.searchParams.get('status'),method:url.searchParams.get('method'),balanceState:url.searchParams.get('balanceState'),sort:url.searchParams.get('sort'),dir:url.searchParams.get('dir')});}catch{throw new HttpError(422,'INVALID_REPORT_FILTER');}
            const report=await businessReport(actor,kind,range,{page,exporting},filters);
            if(exporting){await authorize('reports.export',request.headers);const safe=actor.root?report:redactIdentities(report,await privateIdentityEmails(prisma));return new Response(reportCsv(safe as BusinessReport),{headers:{...privateHeaders,'Content-Type':'text/csv; charset=utf-8','Content-Disposition':'attachment; filename="aia-'+kind+'-report.csv"'}});}
            result=report;break;
          }
          const data=await dashboardData(actor,days);
          if(exporting){await authorize('reports.export',request.headers);return new Response(['Date UTC,Committed sales BDT,Allocated payments BDT',...data.series!.map(p=>[p.date,p.sales,p.payments].join(','))].join('\r\n'),{headers:{...privateHeaders,'Content-Type':'text/csv; charset=utf-8','Content-Disposition':'attachment; filename="aia-recorded-revenue.csv"'}});}
          result=data;break;
        }
        case 'document-settings':result=await documentSettings();break;
        case 'system-status':{await prisma.databaseHealthCheck.count();const pdfEndpoint=process.env.AIA_PDF_BROWSER_WS;result={database:true,storageDriver:process.env.AIA_STORAGE_DRIVER||'unconfigured',storageVerification:process.env.AIA_STORAGE_PRIVATE_VERIFIED==='true',remotePdfConfigured:!!pdfEndpoint&&(!pdfEndpoint.startsWith('wss://api.cloudflare.com/')||!!process.env.AIA_PDF_BROWSER_TOKEN),localPdfOnly:process.env.AIA_STORAGE_DRIVER==='local',mfaEnabled:process.env.AIA_MFA_ENABLED==='true',productionAuthVerified:process.env.AIA_PRODUCTION_AUTH_VERIFIED==='true',automaticMigrations:false,backups:'Operator-managed private backups; no database reset or automatic restore.'};break;}
        case "products":result=await listProducts(actor,page,q,{status:url.searchParams.get('status')||undefined,categoryId:(url.searchParams.get('category')||'').slice(0,200)||undefined,limit:Number(url.searchParams.get('limit'))||undefined});break;
        case "categories":result=await prisma.category.findMany({where:operationalCategory,include:{translations:true,_count:{select:{products:{where:{archivedAt:null}},services:{where:{status:{not:"ARCHIVED"}}},children:{where:{status:{not:"ARCHIVED"}}}}}},orderBy:[{sortOrder:"asc"},{id:"asc"}],take:200});break;
        case "services":result=await prisma.service.findMany({where:{status:{not:"ARCHIVED"},...(q?{OR:[{slug:{contains:q,mode:'insensitive'}},{translations:{some:{name:{contains:q,mode:'insensitive'}}}}]}:{})},include:{translations:true,products:true},orderBy:[{sortOrder:"asc"},{id:"asc"}],skip,take:100});break;
        case "projects":case "content":result=id?await prisma.contentEntry.findUnique({where:{id},include:{translations:true,revisions:{orderBy:{revision:"desc"},take:10}}}):await prisma.contentEntry.findMany({where:{status:{not:"ARCHIVED"},...(resource==="projects"?{kind:"PROJECT" as const}:{kind:url.searchParams.get("kind")==="CAREER"?"CAREER" as const:"PAGE" as const}),...(url.searchParams.get("slug")?{slug:url.searchParams.get("slug")!}:{})},include:{translations:true},orderBy:[{sortOrder:"asc"},{updatedAt:"desc"},{id:"asc"}],skip:(page-1)*500,take:500});break;
        case "company":result=await prisma.companySettings.findUnique({where:{id:"company"}});break;
        case "roles":result=await prisma.role.findMany({where:{NOT:{OR:['local-qa-','browser-qa-','mfa-qa-'].map(prefix=>({name:{startsWith:prefix}}))}},include:{permissions:true},orderBy:{name:"asc"},take:100});break;
        case "users":case "staff": {
          if(id==="directory")return Response.json(await listDirectory(url.searchParams,resource==="staff"),{headers:privateHeaders});
          const rows=await prisma.user.findMany({
            select:{id:true,email:true,phone:true,displayName:true,image:true,disabledAt:true,suspendedAt:true,isProtectedRoot:true,twoFactorEnabled:true,
              twoFactors:{where:{verified:true},select:{id:true},take:1},roles:{select:{role:{select:{kind:true}}}},
            },
            orderBy:[{createdAt:"desc"},{id:"asc"}],skip,take:20,
          });
          return Response.json(rows.map(({roles,twoFactors,twoFactorEnabled,email,phone,image,...user})=>{
            const role=primaryRole(roles.map(assignment=>assignment.role.kind));
            return {...user,role,status:accountStatus(user),image:accountAvatarUrl(image),email:email.endsWith(internalEmailSuffix)?null:email,phone,
              mfaEnabled:twoFactorEnabled&&twoFactors.length>0};
          }),{headers:privateHeaders});
        }
        case "requests":{const kindParam=url.searchParams.get('kind')||'';const kindFilters:Record<string,Prisma.CustomerRequestWhereInput>={ENQUIRY:{kind:'ENQUIRY'},QUOTATION:{kind:{in:['PRODUCT_QUOTATION','MULTI_PRODUCT_QUOTATION']}},CONSULTATION:{kind:'CONSULTATION'},BOOKING:{kind:{in:['SERVICE_BOOKING','INSTALLATION']}},VISIT:{AND:[{OR:[{kind:{in:['SITE_VISIT','OFFICE_VISIT']}},{visits:{some:{}}}]}]}};let createdAt:ReturnType<typeof requestDateRange>;let statusWhere:ReturnType<typeof requestStatusFilter>;let orderBy:ReturnType<typeof requestOrderBy>;
          try {createdAt=requestDateRange(url.searchParams.get('from')||'',url.searchParams.get('to')||'');} catch {throw new HttpError(422,'INVALID_DATE_RANGE');}
          try {statusWhere=requestStatusFilter(url.searchParams.get('status')||'',url.searchParams.get('active')||'');orderBy=requestOrderBy(url.searchParams.get('sort')||'status');} catch (error) {throw new HttpError(422,error instanceof Error?error.message:'INVALID_REQUEST_FILTER');}
          const base:Prisma.CustomerRequestWhereInput={AND:[operationalRequests,...(url.searchParams.get('id')?[{id:url.searchParams.get('id')!.slice(0,200)}]:[]),kindFilters[kindParam]||{},q?await requestSearchWhere(q):{}]};
          const where:Prisma.CustomerRequestWhereInput={AND:[base,{createdAt}],...(statusWhere!==undefined?{status:statusWhere}:{})};
          if(url.searchParams.get('summary')==='true'){
            const today=new Date(new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Dhaka',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date())+'T00:00:00+06:00');
            const tomorrow=new Date(today.getTime()+86400000),week=new Date(today.getTime()-6*86400000);
            const [total,todayCount,weekCount,pending]=await Promise.all([
              prisma.customerRequest.count({where}),
              prisma.customerRequest.count({where:{AND:[where,{createdAt:{gte:today,lt:tomorrow}}]}}),
              prisma.customerRequest.count({where:{AND:[where,{createdAt:{gte:week,lt:tomorrow}}]}}),
              prisma.customerRequest.count({where:{AND:[where,{status:'PENDING_REVIEW'}]}}),
            ]);
            result={total,today:todayCount,week:weekCount,pending};
          }else result=await prisma.customerRequest.findMany({where,include:{guest:true,items:true,notes:{orderBy:{createdAt:'desc'},take:20},history:{orderBy:{createdAt:'desc'},take:20},visits:true},orderBy,skip,take:20});break;}
        case "customers":result=await prisma.customer.findMany({include:{organization:true},where:{archivedAt:null,...(q?{OR:[{name:{contains:q,mode:"insensitive"}},{email:{contains:q,mode:"insensitive"}},{phone:{contains:q}}]}:{})},orderBy:{createdAt:"desc"},skip,take:20});break;
        case "quotations":result=await prisma.quotation.findMany({where:{archivedAt:null,...(url.searchParams.get('id')?{id:url.searchParams.get('id')!}:{} ),...(q?await quotationSearchWhere(q):{})},include:{versions:{orderBy:{revision:"desc"},take:1},customer:{select:{name:true,phone:true}},request:{select:{reference:true,guest:{select:{name:true,phone:true}}}}},orderBy:{createdAt:"desc"},skip,take:20});break;
        case "sales": {
          if(id){
            const sale=await prisma.sale.findFirst({
              where:{id,demoScope:null,state:{in:["COMMITTED","VOIDED"]}},
              include:{
                customer:{select:{name:true,phone:true,email:true}},
                items:{orderBy:{position:"asc"},include:{deliveries:{select:{quantity:true}}}},
                deliveries:{orderBy:{deliveredAt:"desc"},include:{items:{select:{quantity:true}}}},
                documents:{include:{documentVersion:{select:{revision:true,status:true,document:{select:{kind:true,reference:true}}}}}},
                ...(hasAccess(actor,"payments.view")?{allocations:{include:{payment:{select:{state:true,reference:true,receivedAt:true,method:{select:{label:true,code:true}}}}}}}:{}),
              },
            });
            if(!sale)throw new HttpError(404,"ORDER_NOT_FOUND");
            const snap=(sale.customerSnapshot&&typeof sale.customerSnapshot==="object"&&!Array.isArray(sale.customerSnapshot)?sale.customerSnapshot:{}) as Record<string,unknown>;
            const str=(value:unknown)=>typeof value==="string"&&value.trim()?value.trim():null;
            const customer={
              name:str(snap.client)||str(snap.name)||str(sale.customer?.name),
              phone:str(snap.phone)||str(sale.customer?.phone),
              email:str(snap.email)||str(sale.customer?.email),
              address:str(snap.address),
            };
            const items=sale.items.map(item=>{
              const itemSnap=(item.snapshot&&typeof item.snapshot==="object"&&!Array.isArray(item.snapshot)?item.snapshot:{}) as Record<string,unknown>;
              const delivered=item.deliveries.reduce((sum,d)=>sum.add(d.quantity),new Prisma.Decimal(0));
              const remaining=item.quantity.sub(delivered);
              return {
                id:item.id,
                code:str(itemSnap.code),
                description:str(itemSnap.description)||"Order item",
                unit:str(itemSnap.unit)||"pcs",
                quantity:item.quantity.toString(),
                deliveredQuantity:delivered.toString(),
                remainingQuantity:remaining.gt(0)?remaining.toString():"0",
                unitPrice:item.unitPrice.toFixed(2),
                lineTotal:item.lineTotal.toFixed(2),
              };
            });
            const deliveries=sale.deliveries.map(d=>{
              const ev=(d.evidence&&typeof d.evidence==="object"&&!Array.isArray(d.evidence)?d.evidence:{}) as Record<string,unknown>;
              return {
                id:d.id,
                reference:d.reference,
                deliveredAt:d.deliveredAt,
                evidenceRef:str(ev.ref)||str(ev.reference)||str(ev.note),
                quantity:d.items.reduce((sum,item)=>sum.add(item.quantity),new Prisma.Decimal(0)).toString(),
                lineCount:d.items.length,
              };
            });
            const documents=sale.documents.map(doc=>({
              kind:doc.kind,
              reference:doc.documentVersion.document.reference,
              revision:doc.documentVersion.revision,
              status:doc.documentVersion.status,
            }));
            let adjustments:{credit:Prisma.Decimal;refunded:Prisma.Decimal}|undefined;
            if(hasAccess(actor,"payments.view")){
              const returns=await prisma.saleReturn.findMany({where:{saleId:sale.id,state:"POSTED"},include:{refunds:true}});
              let credit=new Prisma.Decimal(0),refunded=new Prisma.Decimal(0);
              for(const r of returns){credit=credit.add(r.credit);for(const f of r.refunds)refunded=refunded.add(f.amount);}
              adjustments={credit,refunded};
            }
            result={
              id:sale.id,
              reference:sale.reference,
              state:sale.state,
              fulfilmentStatus:orderStatus(sale.state,sale.items),
              saleDate:sale.saleDate,
              committedAt:sale.committedAt,
              currency:sale.currency,
              subtotal:sale.subtotal.toFixed(2),
              discount:sale.discount.toFixed(2),
              taxPercent:sale.taxPercent.toString(),
              tax:sale.tax.toFixed(2),
              charges:sale.charges.toFixed(2),
              total:sale.total.toFixed(2),
              customer,
              items,
              deliveries,
              documents,
              ...(hasAccess(actor,"payments.view")?{allocations:(sale as {allocations?:unknown}).allocations||[],adjustments}:{}),
            };
            break;
          }
          const orderId=url.searchParams.get("id");
          const where:Prisma.SaleWhereInput={
            demoScope:null,state:"COMMITTED",
            ...(q?await saleSearchWhere(q,actor.kind!=="STAFF"):{}),
            ...(orderId?{id:orderId}:{}),
          };
          const paging={orderBy:[{saleDate:"desc" as const},{createdAt:"desc" as const},{id:"desc" as const}],skip,take:20};
          if(actor.kind==="STAFF"){
            const rows=await prisma.sale.findMany({
              ...paging,
              where,
              select:{id:true,reference:true,state:true,saleDate:true,total:true,items:{select:{quantity:true,deliveries:{select:{quantity:true}}}}},
            });
            result=rows.map(({items,...row})=>({...row,fulfilmentStatus:orderStatus(row.state,items)}));
          }else{
            const rows=await prisma.sale.findMany({...paging,where,include:{items:{include:{deliveries:true}},...(hasAccess(actor,"payments.view")?{allocations:{include:{payment:{select:{state:true,reference:true}}}}}:{}),...(hasAccess(actor,"documents.archive")?{documents:{select:{kind:true,documentVersion:{select:{documentId:true}}}}}:{})}});
            result=rows.map(row=>({...row,fulfilmentStatus:orderStatus(row.state,row.items)}));
          }
          break;
        }
        case "payments":result=await prisma.paymentRecord.findMany({where:{demoScope:null,allocations:{some:{sale:{state:'COMMITTED',demoScope:null}}},...(q?{OR:[{reference:{contains:q,mode:"insensitive"}},{externalRef:{contains:q,mode:"insensitive"}}]}:{})},include:{method:true,allocations:{where:{sale:{state:'COMMITTED'}},select:{saleId:true,amount:true}}},orderBy:{receivedAt:"desc"},skip,take:20});break;
        case "payment-methods":result=paymentMethodOptions(await prisma.paymentMethod.findMany({select:{id:true,code:true,label:true,active:true},take:30}));break;
        case "documents":{
          const kind=url.searchParams.get('kind');
          if(kind&&!['SALE','MEMO','INVOICE','RECEIPT','CHALLAN','LETTER'].includes(kind))throw new HttpError(422,'INVALID_DOCUMENT_KIND');
          const docs=await prisma.businessDocument.findMany({where:{archivedAt:null,...(kind==='SALE'?{kind:{in:['MEMO','INVOICE'] as const}}:kind?{kind:kind as 'MEMO'|'INVOICE'|'RECEIPT'|'CHALLAN'|'LETTER'}:{}),...(url.searchParams.get('id')?{id:url.searchParams.get('id')!}:{}),...(q?await documentSearchWhere(q):{})},include:{versions:{orderBy:{revision:"desc"},take:1,include:{commercial:{select:{saleId:true}}}},customer:{select:{name:true,phone:true}}},orderBy:{createdAt:"desc"},skip,take:20});
          const openDocIds=docs.filter(d=>(d.kind==='MEMO'||d.kind==='INVOICE')&&!d.versions[0]?.commercial).map(d=>d.id);
          const deductedByDoc=new Map<string,Record<string,string>>();
          if(openDocIds.length){
            const movements=await prisma.stockMovement.findMany({where:{OR:openDocIds.map(docId=>({idempotencyKey:{startsWith:`doc:${docId}:`}}))},select:{idempotencyKey:true,quantityDelta:true,product:{select:{sku:true,unit:true}}}});
            const acc=new Map<string,Map<string,Prisma.Decimal>>();
            for(const m of movements){
              const docId=m.idempotencyKey.split(":")[1];
              if(!docId||!m.product?.sku)continue;
              const key=`${m.product.sku.trim()}::${m.product.unit}`;
              const byKey=acc.get(docId)||new Map<string,Prisma.Decimal>();
              byKey.set(key,(byKey.get(key)||new Prisma.Decimal(0)).sub(m.quantityDelta));
              acc.set(docId,byKey);
            }
            for(const [docId,byKey] of acc){
              const rec:Record<string,string>={};
              for(const [k,qty] of byKey)if(qty.gt(0))rec[k]=qty.toString();
              deductedByDoc.set(docId,rec);
            }
          }
          result=docs.map(d=>({...d,deductedStock:deductedByDoc.get(d.id)||{}}));
          break;
        }
        case "inventory":result=await prisma.inventory.findMany({where:{product:{archivedAt:null,...(q?{OR:[{sku:{contains:q,mode:"insensitive"}},{slug:{contains:q,mode:"insensitive"}},{translations:{some:{name:{contains:q,mode:"insensitive"}}}}]}:{})}},include:{product:{select:{id:true,sku:true,slug:true,unit:true,status:true,draft:true,translations:{where:{locale:"en"},select:{name:true}},category:{select:{id:true,slug:true,translations:{where:{locale:"en"},select:{name:true}},parent:{select:{id:true,slug:true,translations:{where:{locale:"en"},select:{name:true}}}}}},stockMovements:{where:{demoScope:null},orderBy:{recordedAt:'desc'},take:20}}}},orderBy:[{product:{sortOrder:"asc"}},{productId:"asc"}],skip,take:20});break;
        case "media": {
          const images=url.searchParams.get("images");
          const publicImages=images==="public";
          const rows=await prisma.mediaAsset.findMany({
            where:{
              resumes:{none:{}},creditNotes:{none:{}},NOT:{objectKey:{startsWith:"avatars/"}},
              ...(publicImages?{
                documents:{none:{}},archivedAt:null,status:"READY",visibility:"PUBLIC",
                mimeType:{in:["image/webp","image/png","image/jpeg"]},
              }:{}),
            },
            select:{id:true,status:true,visibility:true,mimeType:true,bytes:true,alt:true,createdAt:true},
            orderBy:[{createdAt:"desc"},{id:"asc"}],skip,take:publicImages?21:20,
          });
          result=publicImages?{items:rows.slice(0,20),hasNext:rows.length>20}:rows;
          break;
        }
        case "audit":if(!actor.root)throw new HttpError(403,"ROOT_REQUIRED");if(id==="history")return Response.json(await activityHistory(url.searchParams),{headers:privateHeaders});result=await prisma.auditLog.findMany({select:{id:true,actorId:true,action:true,entityType:true,entityId:true,metadata:true,createdAt:true},orderBy:{createdAt:"desc"},skip,take:20});break;
        default:throw new HttpError(404,"MODULE_NOT_CONNECTED");
      }
    } else {
      requireOrigin(request);const body=await jsonBody(request);
      if(!body||typeof body!=="object"||Array.isArray(body))throw new HttpError(422,"INVALID_INPUT");
      if(!action&&id!=="reorder"&&id!=="defaults"&&['products','categories','services','content','projects','quotations','documents','customers'].includes(resource)) {
        await authorize(`${resourceScope}.${body.id?'update':'create'}`,request.headers);
      }
      switch(resource) {
        case 'document-settings':result=await administrationMutation(actor,request.headers,body,(tx,input)=>saveDocumentSettings(tx,actor.id,input));break;
        case "products":result=action==="price-visibility"?(id==="settings"?await savePublicPriceVisibility(actor,body):await saveProductPriceVisibility(actor,id!,body)):id&&action?await productState(actor,id,revisionInput.parse(body).revision,action==="publish"?"PUBLISHED":action==="archive"?"ARCHIVED":"DRAFT"):await saveProduct(actor,body);break;
        case "categories":if(id==="reorder"&&!action){result=await reorderCatalog(actor,"categories",body);break;}result=id&&action?await archiveCategory(actor,id,revisionInput.parse(body).revision):await saveCategory(actor,body);break;
        case "customers":result=await customerAction(actor,id,action,body);break;
        case "inventory":result=action==='threshold'?await saveReorderPoint(actor,id,body):await adjustStock(actor,body);break;
        case "projects":case "content":if(id==="reorder"&&!action){result=await reorderContent(actor,body);break;}if(resource==="projects"&&!action&&body.kind!=="PROJECT")throw new HttpError(422,"PROJECT_REQUIRED");if(resource==="content"&&!action&&body.kind==="PROJECT")await authorize(`projects.${body.id?"update":"create"}`,request.headers);result=id&&action==="archive"?await archiveContent(actor.id,id,revisionInput.parse(body).revision):id&&action?await publishContent(actor.id,id,revisionInput.parse(body).revision,action==="publish"):await saveContent(actor.id,body);break;
        case "services":if(id==="reorder"&&!action){result=await reorderCatalog(actor,"services",body);break;}result=action==='archive'?await archiveService(actor.id,id,revisionInput.parse(body).revision):id&&action?await publishService(actor.id,id,revisionInput.parse(body).revision,action==="publish"):await saveService(actor.id,body);break;
        case "company":await authorize("company.update",request.headers);if(action==="publish"&&!hasAccess(actor,"company.publish"))throw new HttpError(403,"PUBLISH_PERMISSION_REQUIRED");result=await administrationMutation(actor,request.headers,body,(tx,input)=>saveCompany(tx,actor.id,input,action==="publish"));break;
        case "invitations":result=await administrationMutation(actor,request.headers,body,(tx,input)=>inviteStaff(tx,actor,input));break;
        case "users":case "staff":result=await administrationMutation(actor,request.headers,body,(tx,input)=>updateAccess(tx,actor,input));break;
        case "roles":throw new HttpError(405,"ROLE_TIERS_FIXED");
        case "quotations":if(id==='defaults'&&!action){if(request.method!=='POST')throw new HttpError(405,'METHOD_REJECTED');await authorize('company.update',request.headers);result=await saveDefaultCommercialTerms(actor,body);break;}if(action==='archive'){result=await archiveQuotation(actor,id,body);break;}if(action==='mark-sent'){await authorize('quotations.issue',request.headers);result=await recordQuotationDispatch(actor,id,body);break;}if(action?.startsWith('portal-')){if(actor.root&&!await sensitiveSession(request.headers))throw new HttpError(403,'RECENT_PASSWORD_AND_MFA_REQUIRED');z.object({confirm:z.literal(true)}).strict().parse(body);result=await grantQuotation(actor,id,action==='portal-revoke');break;}if(!action&&body.requestId)await authorize('requests.view',request.headers);if(!action&&body.customerId)await authorize('customers.view',request.headers);result=id&&action?await quoteAction(actor,id,action as 'submit'|'approve'|'issue',body):await saveQuotation(actor,body);break;
        case "documents":if(id==='defaults'&&!action){if(request.method!=='POST')throw new HttpError(405,'METHOD_REJECTED');await authorize('company.update',request.headers);result=await saveDefaultCommercialTerms(actor,body);break;}if(!action&&body.requestId)await authorize('requests.view',request.headers);if(action==='archive'){result=await archiveCommercialDocument(actor,id,body);break;}if(!action&&body.sourceQuotationVersionId)await authorize('quotations.view',request.headers);result=id&&action?await documentAction(actor,id,action as 'submit'|'approve'|'issue',body):await saveCommercialDraft(actor,body);break;
        case "sales":if(action==='deliver'){await authorize('sales.view',request.headers);await authorize('inventory.update',request.headers);await authorize('documents.create',request.headers);if(body.saleId!==id)throw new HttpError(422,'SALE_ID_MISMATCH');result=await recordDelivery(actor,body);break;}if(action==='document'){await authorize('documents.create',request.headers);await authorize('payments.view',request.headers);result=await documentFromSale(actor,body);break;}await authorize('documents.view',request.headers);if(action!=='commit')throw new HttpError(501,'SALE_ACTION_NOT_CONNECTED');result=await commitSale(actor,body);break;
        case "payments":if(action==='receipt'){await authorize('documents.create',request.headers);result=await receiptDraft(actor,body);}else{if(request.method!=='POST'||id)throw new HttpError(405,'METHOD_REJECTED');result=await recordPayment(actor,body);}break;
        case "payment-methods":result=await savePaymentMethod(actor,body);break;
        case "requests":result=await requestAction(actor,id,action,body);break;
        default:throw new HttpError(501,"WRITE_WORKFLOW_NOT_CONNECTED");
      }
      if(["products","categories","services","company","content","projects","inventory","documents","sales"].includes(resource))revalidateTag("public-cms",{expire:0});
    }
    if(resource==='sales'&&request.method==='GET'&&hasAccess(actor,'payments.view')&&Array.isArray(result)&&result.length){
      const saleIds=result.map(sale=>String((sale as {id:string}).id));
      const returns=await prisma.saleReturn.findMany({where:{saleId:{in:saleIds},state:'POSTED'},include:{refunds:true}});
      const bySale=new Map<string,{credit:Prisma.Decimal;refunded:Prisma.Decimal}>();
      for(const r of returns){
        const entry=bySale.get(r.saleId)||{credit:new Prisma.Decimal(0),refunded:new Prisma.Decimal(0)};
        entry.credit=entry.credit.add(r.credit);
        for(const f of r.refunds)entry.refunded=entry.refunded.add(f.amount);
        bySale.set(r.saleId,entry);
      }
      result=result.map(sale=>{const id=String((sale as {id:string}).id);return {...sale,adjustments:bySale.get(id)||{credit:new Prisma.Decimal(0),refunded:new Prisma.Decimal(0)}};});
    }
    let serialized=JSON.parse(JSON.stringify(result,(_,value)=>typeof value==='bigint'?value.toString():value));
    if(!actor.root)serialized=redactIdentities(serialized,await privateIdentityEmails(prisma));
    return Response.json(serialized,{headers:privateHeaders});
  } catch(error) {
    const isDuplicate=error instanceof Prisma.PrismaClientKnownRequestError&&error.code==='P2002';
    const status=error instanceof HttpError?error.status:error instanceof ZodError?422:isDuplicate?409:503;
    return Response.json({error:error instanceof HttpError?error.code:error instanceof ZodError?"INVALID_INPUT":isDuplicate?"DUPLICATE_RECORD":"BUSINESS_SERVICE_UNAVAILABLE",...(error instanceof HttpError&&error.code==="ADMIN_MFA_SETUP_REQUIRED"?{redirectTo:MFA_SETUP_PATH}:{}),...(error instanceof ZodError?{issues:error.issues.map(i=>({path:i.path,message:i.message}))}:{})},{status,headers:privateHeaders});
  }
}
export const GET=handle;export const POST=handle;export const PUT=handle;export const PATCH=handle;
export const DELETE=handle;
