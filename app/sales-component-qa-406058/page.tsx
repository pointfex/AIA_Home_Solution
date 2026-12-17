import {Suspense} from 'react';
import {connection} from 'next/server';
import {notFound} from 'next/navigation';
import {Workspace} from '@/components/admin/workspace';
import '@/app/admin.css';
import '@/app/administration.css';
async function Fixture({searchParams}:{searchParams:Promise<{section?:string}>}){
 await connection(); if(process.env.NODE_ENV!=='development')notFound();
 const {section}=await searchParams;
 return <Workspace locale="en" initialSection={section==='payments'?'payments':section==='orders'?'orders':'sales-documents'} stamp="Component QA" actor={{id:'synthetic-component-qa',kind:'ADMIN',active:true,root:false,customerOnly:false,roles:['Admin'],allowed:[],denied:[]}}/>;
}
export default function Page(props:{searchParams:Promise<{section?:string}>}){return <Suspense fallback={<p>Loading fixture…</p>}><Fixture {...props}/></Suspense>}
