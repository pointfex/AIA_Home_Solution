import {Suspense} from "react";
import {connection} from "next/server";
import {notFound,redirect} from "next/navigation";
import {LoginPanel} from "@/components/auth/login-panel";
import {isLocale} from "@/lib/i18n";
import {googleConfigured} from "@/lib/server/auth";
import {businessEnabled} from "@/lib/server/config";
import {currentIdentity,principal} from "@/lib/server/security";
import "./auth.css";

type Props={params:Promise<{lang:string}>;searchParams:Promise<{oauth?:string;error?:string;registered?:string}>};
export const metadata={title:"Sign in or create an account",robots:{index:false,follow:false}};

async function Login({params,searchParams}:Props) {
  await connection();
  const [{lang},query]=await Promise.all([params,searchParams]);
  if(!isLocale(lang))notFound();
  const configured=businessEnabled()&&Boolean(process.env.BETTER_AUTH_SECRET&&process.env.BETTER_AUTH_URL);
  const identity=configured?await currentIdentity():null;
  if(identity?.phone){
    const actor=await principal();
    if(actor)redirect(`/${lang}/${actor.customerOnly?"account":actor.kind==="STAFF"?"admin/requests":"admin"}`);
  }
  const oauthFailed=query.oauth==="failed"||Boolean(query.error);
  const initialMessage=oauthFailed
    ? "Google sign-in was cancelled or could not be completed. Try again or sign in with your phone or email."
    : query.registered==="1"
      ? "Your account is ready. Sign in with your phone number or email to continue."
      : "";
  return <LoginPanel locale={lang} configured={configured} google={googleConfigured()} bindPhone={Boolean(identity)}
    initialMessage={initialMessage} initialMessageType={oauthFailed?"error":initialMessage?"success":undefined}/>;
}
export default function LoginPage(props:Props){
  return <Suspense fallback={<main id="main-content" className="auth-page account-auth"/>}><Login {...props}/></Suspense>;
}
