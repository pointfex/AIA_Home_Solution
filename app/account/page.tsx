import {Suspense} from 'react';
import {connection} from 'next/server';
import {redirect} from 'next/navigation';
import {prisma} from '@/lib/prisma';
import {principal,HttpError} from '@/lib/server/security';
import {CustomerAccount} from '@/components/auth/customer-account';
import '../admin.css';
export const metadata={title:'Customer dashboard',robots:{index:false,follow:false}};

async function Account() {
  await connection();
  const lang="en";

  let actor;
  try {
    actor=await principal();
  } catch(error) {
    if(error instanceof HttpError&&error.code==='MFA_REQUIRED')redirect(`/security`);
    throw error;
  }
  if(!actor)redirect(`/login`);
  if(!actor.customerOnly)redirect(`/admin`);

  const profile=await prisma.user.findUnique({where:{id:actor.id},select:{displayName:true,phone:true}});
  return <CustomerAccount locale={lang} identity={profile?.displayName.trim() || profile?.phone || ''}/>;
}

export default function Page() {
  return (
    <Suspense fallback={<main id="main-content" className="shell section-space security-panel"><p role="status">Loading account…</p></main>}>
      <Account/>
    </Suspense>
  );
}
