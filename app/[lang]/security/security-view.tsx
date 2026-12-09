import {Suspense} from "react";
import {connection} from "next/server";
import {notFound,redirect} from "next/navigation";
import {currentIdentity} from "@/lib/server/security";
import {requiresMfa} from "@/lib/business/access";
import {isLocale} from "@/lib/i18n";
import {SecurityPanel} from "@/components/auth/security-panel";
import "../login/auth.css";

type Props={params:Promise<{lang:string}>;step?:"setup"|"verify"};

async function Security({params,step}:Props){
  await connection();
  const {lang}=await params;
  if(!isLocale(lang))notFound();
  const identity=await currentIdentity();
  if(!identity)redirect(`/${lang}/login`);
  const enrolled=identity.enrolled;
  const mfaRequired=requiresMfa(identity.kind);
  if(step==="setup"){
    if(!identity.phone||!mfaRequired)redirect(`/${lang}/login`);
    if(enrolled)redirect(`/${lang}/security`);
  }
  if(step==="verify"){
    redirect(`/${lang}/security${mfaRequired&&!enrolled?"/mfa-setup":""}`);
  }
  return <SecurityPanel locale={lang} signedIn enrolled={enrolled} mfaRequired={mfaRequired}
    customerOnly={identity.kind==="CUSTOMER"}
    hasPassword={Boolean(identity.accounts.length)} enabled={process.env.AIA_MFA_ENABLED==="true"} step={step}/>;
}

export function SecurityView(props:Props){
  return <Suspense fallback={<main id="main-content" className="section-space security-panel"/>}><Security {...props}/></Suspense>;
}
