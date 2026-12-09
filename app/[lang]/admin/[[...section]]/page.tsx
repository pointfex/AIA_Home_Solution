import {Suspense} from "react";
import {connection} from "next/server";
import {redirect,notFound} from "next/navigation";
import type {Metadata} from "next";
import {principal} from "@/lib/server/security";
import {Workspace as PremiumWorkspace} from "@/components/admin/workspace";
import {AdminWorkspaceSkeleton} from "@/components/admin/workspace-skeleton";
import {dashboardData} from "@/lib/server/dashboard";
import {administrationAlias,canonicalModule,canOpenModule} from "@/lib/business/workspace-access";
import {workspaceModules} from "@/lib/business/modules";
import {prisma} from "@/lib/prisma";
import {googleAvatarUrl} from "@/lib/business/administration-avatar";
import {isLocale} from "@/lib/i18n";
import "@/app/admin.css";
import "@/app/administration.css";

export const metadata:Metadata={robots:{index:false,follow:false}};
type Props={params:Promise<{lang:string;section?:string[]}>};

async function Workspace({params}:Props){
  await connection();
  const {lang,section=[]}=await params;
  if(!isLocale(lang))notFound();
  const actor=await principal();
  if(!actor)redirect(`/${lang}/login`);
  if(actor.customerOnly)redirect(`/${lang}/account`);
  const landing=actor.kind==="STAFF"?"requests":"dashboard";
  const id=canonicalModule(section[0]||landing);
  if(section.length>1||!workspaceModules.some(module=>module.id===id))notFound();
  if(!canOpenModule(actor,id))redirect(`/${lang}/admin/${landing}`);
  if(section[0]!==id){
    const tab=administrationAlias(section[0]||"")?.tab;
    redirect(`/${lang}/admin/${id}${tab?`?tab=${tab}`:""}`);
  }
  const [profile,initialDashboard]=await Promise.all([
    prisma.user.findUnique({where:{id:actor.id},select:{displayName:true,image:true}}),
    id==="dashboard"?dashboardData(actor,30):undefined,
  ]);
  const avatar=profile?{displayName:profile.displayName,image:googleAvatarUrl(profile.image)}:undefined;
  return <PremiumWorkspace actor={actor} avatar={avatar} locale={lang} initialSection={id} initialDashboard={initialDashboard}/>;
}
export default function Page(props:Props){
  return <Suspense fallback={<AdminWorkspaceSkeleton/>}><Workspace {...props}/></Suspense>;
}
