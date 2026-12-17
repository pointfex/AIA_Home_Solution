import {Suspense} from "react";
import {connection} from "next/server";
import {redirect,notFound} from "next/navigation";
import type {Metadata} from "next";
import {principal} from "@/lib/server/security";
import {Workspace as PremiumWorkspace} from "@/components/admin/workspace";
import {AdminWorkspaceSkeleton} from "@/components/admin/workspace-skeleton";
import {dashboardData} from "@/lib/server/dashboard";
import {businessReportOverview} from "@/lib/server/reports";
import {reportRange} from "@/lib/business/reporting";
import {administrationAlias,canonicalModule,canOpenModule} from "@/lib/business/workspace-access";
import {workspaceModules} from "@/lib/business/modules";
import {documentStamp} from "@/lib/business/documents";
import {prisma} from "@/lib/prisma";
import {accountAvatarUrl} from "@/lib/business/administration-avatar";
import "@/app/admin.css";
import "@/app/administration.css";

export const metadata:Metadata={robots:{index:false,follow:false}};
type Props={params:Promise<{section?:string[]}>;searchParams:Promise<{[key:string]:string|string[]|undefined}>};
const infoAdminPages={overview:"info",about:"about","our-team":"our-team",certificate:"certificate",terms:"terms",privacy:"privacy",returns:"return-policy"} as const;
type AdminInfoPage=(typeof infoAdminPages)[keyof typeof infoAdminPages];

async function Workspace({params,searchParams}:Props){
  await connection();
  const {section=[]}=await params;
  const lang="en";
  const actor=await principal();
  if(!actor)redirect(`/login`);
  if(actor.customerOnly)redirect(`/account`);
  const landing=actor.kind==="STAFF"?"requests":"dashboard";
  let infoPage:AdminInfoPage|undefined;
  if(section[0]==="info"){
    if(section.length===1)redirect("/admin/info/overview");
    if(section.length!==2||!Object.hasOwn(infoAdminPages,section[1]))notFound();
    infoPage=infoAdminPages[section[1] as keyof typeof infoAdminPages];
  }else if(section.length>1)notFound();
  const legacyKind=['quotation-register','quotations'].includes(section[0]||'')?'quotation':['sales-memos','memo-studio'].includes(section[0]||'')?'memo':section[0]==='invoices'?'invoice':null;
  if(legacyKind){
    if(!canOpenModule(actor,section[0]))redirect(`/admin/${landing}`);
    const oldQuery=await searchParams;
    const query=new URLSearchParams({kind:legacyKind});
    if(typeof oldQuery.request==='string')query.set('request',oldQuery.request);
    if(oldQuery.tab==='documentation')query.set('tab','documentation');
    redirect(`/admin/sales-documents?${query}`);
  }
  const id=section[0]==="info"?"info":canonicalModule(section[0]||landing);
  if(!workspaceModules.some(module=>module.id===id))notFound();
  if(!canOpenModule(actor,id))redirect(`/admin/${landing}`);
  if(id==="info"&&section[0]!=="info")redirect("/admin/info/overview");
  if(section[0]!==id){
    const tab=administrationAlias(section[0]||"")?.tab;
    redirect(`/admin/${id}${tab?`?tab=${tab}`:""}`);
  }
  const initialReportRange=id==="exports"?reportRange({days:"30"}):undefined;
  const [profile,initialDashboard,initialReports]=await Promise.all([
    prisma.user.findUnique({where:{id:actor.id},select:{displayName:true,image:true}}),
    id==="dashboard"?dashboardData(actor,30):undefined,
    initialReportRange?businessReportOverview(actor,initialReportRange,true):undefined,
  ]);
  const avatar=profile?{displayName:profile.displayName,image:accountAvatarUrl(profile.image)}:undefined;
  return <PremiumWorkspace actor={actor} avatar={avatar} locale={lang} initialSection={id} initialInfoPage={infoPage} initialDashboard={initialDashboard} initialReports={initialReports} stamp={documentStamp(new Date())}/>;
}
export default function Page(props:Props){
  return <Suspense fallback={<AdminWorkspaceSkeleton/>}><Workspace {...props}/></Suspense>;
}
