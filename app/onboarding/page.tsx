import {Suspense} from "react";
import "../login/auth.css";
import {OnboardingPanel} from "@/components/auth/onboarding-panel";
export const metadata={title:'Account onboarding',robots:{index:false,follow:false}};
export default function Page(){return <Suspense fallback={null}><OnboardingPanel locale="en"/></Suspense>;}
