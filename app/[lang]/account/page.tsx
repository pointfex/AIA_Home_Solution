import {Suspense} from 'react';
import {connection} from 'next/server';
import {notFound,redirect} from 'next/navigation';
import {isLocale} from '@/lib/i18n';
import {prisma} from '@/lib/prisma';
import {principal,HttpError} from '@/lib/server/security';
import {CustomerAccount} from '@/components/auth/customer-account';
import '../../admin.css';
export const metadata={title:'Customer dashboard',robots:{index:false,follow:false}};

type Props = {params: Promise<{lang: string}>};

async function Account({params}: Props) {
  await connection();
  const {lang}=await params;
  if(!isLocale(lang))notFound();

  let actor;
  try {
    actor=await principal();
  } catch(error) {
    if(error instanceof HttpError&&error.code==='MFA_REQUIRED')redirect(`/${lang}/security`);
    throw error;
  }
  if(!actor)redirect(`/${lang}/login`);
  if(!actor.customerOnly)redirect(`/${lang}/admin`);

  const profile=await prisma.user.findUnique({where:{id:actor.id},select:{displayName:true,phone:true}});
  return <CustomerAccount locale={lang} identity={profile?.displayName.trim() || profile?.phone || ''}/>;
}

export default function Page(props: Props) {
  return (
    <Suspense fallback={<main id="main-content" className="shell section-space security-panel"><p role="status">Loading account…</p></main>}>
      <Account {...props}/>
    </Suspense>
  );
}
