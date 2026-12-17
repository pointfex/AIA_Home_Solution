"use client";
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {usePathname} from 'next/navigation';
import {CustomerProfile} from './customer-profile';
import { Brand } from '@/components/site/brand';
import { ConfirmDialog } from '@/components/admin/confirm-dialog';
import { DocumentPreview } from '@/components/admin/ui';
import { authClient } from '@/lib/auth-client';
import { clearAdminApiCache } from '@/lib/admin/api-cache';
import { dictionaries, href, type Locale } from '@/lib/i18n';
import { ThemeToggle } from '@/components/site/theme-toggle';
type Grant = { id: string; canAccept: boolean; quotationVersion: { id: string; status: string; total: string; validUntil: string|null; quotation: { number: string | null } } };
const portalErrors: Record<string, string> = {
  AUTHENTICATION_REQUIRED: "Your session has expired. Sign in again to view your quotations.",
  CUSTOMER_ACCOUNT_REQUIRED: "Sign in with a customer account to view your quotations.",
  QUOTATION_NOT_AVAILABLE: "This quotation is no longer available in your account.",
  QUOTATION_REPLACED: "A newer quotation revision exists. Refresh your quotations or contact us.",
  QUOTATION_EXPIRED: "This quotation has expired. Contact us for an updated offer.",
  PRIVATE_IDENTITY_DOCUMENT_RESTRICTED: "This quotation cannot be displayed. Contact us for a copy.",
};
export function CustomerAccount({ locale, identity }: { locale: Locale; identity: string }) {
  const profilePage=usePathname()==='/account/profile';
  const [accountName,setAccountName]=useState(identity);
  const home = href(locale);
  const request = href(locale, 'request');
  const browseLabel = ('Browse Catalog');
  const requestLabel = dictionaries[locale].quotation;
  const signOutLabel = ('Sign out');
  const [quotations, setQuotations] = useState<Grant[] | null>(null);
  const [error, setError] = useState('');
  const [actionError,setActionError]=useState('');
  const [html, setHtml] = useState('');
  const [opening, setOpening] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [loadedKey,setLoadedKey]=useState(-1);
  const refreshing=loadedKey!==reloadKey;
  const [acceptId,setAcceptId]=useState<string|null>(null),[accepting,setAccepting]=useState(false);
  const displayedVersion=useRef<string|null>(null);
  const preview = useRef<HTMLDivElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const [signOutConfirm, setSignOutConfirm] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  useEffect(() => {
    if(profilePage)return;
    let active = true;const controller=new AbortController();
    fetch('/api/portal', { cache: 'no-store',signal:controller.signal })
      .then(async (response) => {
        const data = await response.json().catch(() => ({}));
        if (!response.ok) {
          if(active&&(response.status===401||response.status===403)){setQuotations(null);setHtml('');displayedVersion.current=null;}
          throw Error(portalErrors[data.error] || 'Could not load your quotations. Please try again.');
        }
        if (active){setQuotations(data);setError('');if(displayedVersion.current&&!data.some((grant:Grant)=>grant.quotationVersion.id===displayedVersion.current)){setHtml('');displayedVersion.current=null;}}
      })
      .catch((e) => {
        if (active&&e.name!=='AbortError') setError(e instanceof TypeError ? 'Could not connect. Check your connection and try again.' : e.message);
      }).finally(()=>{if(active)setLoadedKey(reloadKey);});
    return () => {
      active = false;controller.abort();
    };
  }, [reloadKey,profilePage]);
  useEffect(()=>{if(profilePage)return;const refresh=()=>{if(document.visibilityState==='visible')setReloadKey(key=>key+1);};const timer=window.setInterval(refresh,30000);window.addEventListener('focus',refresh);document.addEventListener('visibilitychange',refresh);return()=>{window.clearInterval(timer);window.removeEventListener('focus',refresh);document.removeEventListener('visibilitychange',refresh);};},[profilePage]);
  async function acceptQuotation(){if(!acceptId||accepting)return;setAccepting(true);setActionError('');try{const response=await fetch('/api/portal',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({versionId:acceptId,confirm:true})});const data=await response.json();if(!response.ok)throw Error(portalErrors[data.error]||'Could not accept this quotation. Please try again.');setAcceptId(null);setReloadKey(key=>key+1);}catch(error){setActionError((error as Error).message);setAcceptId(null);setReloadKey(key=>key+1);}finally{setAccepting(false);}}
  useEffect(() => {
    if (html) preview.current?.focus();
  }, [html]);
  async function open(id: string, button: HTMLButtonElement) {
    if (opening) return;
    opener.current = button;
    setActionError('');
    setHtml('');
    setOpening(id);
    try {
      const response = await fetch('/api/portal?version=' + encodeURIComponent(id) + '&lang=' + locale, { cache: 'no-store' });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw Error(portalErrors[data.error] || 'Could not open this quotation. Please try again.');
      displayedVersion.current=id;setHtml(data.html);
    } catch (e) {
      setActionError(e instanceof TypeError ? 'Could not connect. Check your connection and try again.' : (e as Error).message);
    } finally {
      setOpening(null);
    }
  }

  async function signOut() {
    if (signingOut) return;
    setSigningOut(true);
    setError('');
    try {
      const result = await authClient.signOut();
      if (result.error) throw result.error;
      clearAdminApiCache();
      location.replace(href(locale, 'login'));
    } catch {
      setError(('Sign out failed.'));
      setSigningOut(false);
      setSignOutConfirm(false);
    }
  }

  // Shared quotations can be issued, sent, viewed, or accepted.
  const approved = quotations?.filter(({ quotationVersion }) => quotationVersion.status === 'ACCEPTED').length;
  const metrics = [
    { label: 'Shared quotations', count: quotations?.length },
    { label: 'Awaiting acceptance', count: quotations?.filter(quote=>quote.canAccept).length },
    { label: 'Accepted quotations', count: approved },
  ];

  return (
    <div className="customer-portal" lang={locale}>
      <header className="border-b border-(--border) bg-(--surface)">
        <div className="shell flex flex-wrap items-center justify-between gap-x-6 gap-y-3 py-4">
          <Brand locale={locale} />
          <nav aria-label="Customer portal" className="order-last flex basis-full flex-wrap items-center gap-x-5 gap-y-2 text-sm lg:order-0 lg:basis-auto [&_a]:min-h-11">
            <Link aria-current={profilePage?undefined:'page'} className="text-link" href={href(locale, 'account')}>{('Dashboard')}</Link>
            <Link className="text-link" href={home}>{browseLabel}</Link>
            <Link className="text-link" href={request}>{requestLabel}</Link>
          </nav>
          <div className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-2">
            <Link aria-label="View your profile" aria-current={profilePage?'page':undefined} href="/account/profile" className="text-link max-w-56 text-sm wrap-anywhere">{accountName || 'Your profile'}</Link>
            <ThemeToggle className="button button-outline" />
            <button type="button" className="button button-outline" disabled={signingOut} onClick={() => setSignOutConfirm(true)}>
              {signOutLabel}
            </button>
          </div>
        </div>
      </header>
      <main id="main-content" className="shell customer-workspace">
        {profilePage&&error&&<p role="alert" className="notice security-alert">{error}</p>}
        {profilePage?<CustomerProfile onSaved={setAccountName}/>:<>
        <div className="customer-intro">
          <div>
            <h1>Customer dashboard</h1>
            <p>View, download, and print quotations shared with your account.</p>
          </div>
          <Link className="button button-gold" href={request}>{requestLabel}</Link>
        </div>
        <div className="security-actions"><button type="button" className="button button-outline" disabled={refreshing} onClick={()=>setReloadKey(key=>key+1)}>{refreshing?"Refreshing…":"Refresh quotations"}</button></div>
        <dl aria-label="Quotation summary" className="customer-metrics">
          {metrics.map(({ label, count }) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{count?.toLocaleString(locale) ?? '—'}</dd>
            </div>
          ))}
        </dl>
        {(error||actionError) && <div className="security-card">
          <p role="alert" className="notice security-alert">{actionError||error}</p>
          {error&&quotations&&<p className="security-note">Showing your last loaded quotations. They may have changed; refresh to try again.</p>}
          {!quotations && <button type="button" className="button button-outline" onClick={() => {
            setError('');
            setReloadKey((key) => key + 1);
          }}>Retry loading quotations</button>}
        </div>}
        <section className="customer-quotations" aria-labelledby="account-quotations-heading">
          <h2 id="account-quotations-heading">Your quotations</h2>
          {!quotations && !error && <p role="status">{('Loading…')}</p>}
          {quotations?.length === 0 && (
            <div className="security-card">
              <h3>{('No quotations yet')}</h3>
              <p className="security-note">
                {('Issued quotations shared with your account will appear here.')}
              </p>
              <div className="security-actions">
                <Link className="button button-gold" href={request}>{requestLabel}</Link>
                <Link className="button button-outline" href={home}>{browseLabel}</Link>
              </div>
            </div>
          )}
          {quotations?.map(({ id, canAccept, quotationVersion: version }) => (
            <section className="customer-quotation" key={id}>
              <h3>{version.quotation.number || 'Quotation'}</h3>
              <dl className="mt-2 flex flex-wrap gap-3">
                <div><dt className="sr-only">Status</dt><dd className="customer-status" data-status={version.status}>{version.status.replaceAll('_', ' ').toLowerCase()}</dd></div>
                <div><dt className="sr-only">Total</dt><dd className="py-1 text-sm tabular-nums">BDT {version.total}</dd></div>
                {version.validUntil&&<div><dt className="sr-only">Valid until</dt><dd className="py-1 text-sm">Valid until {version.validUntil.slice(0,10)}</dd></div>}
              </dl>
              <div className="security-actions">
                <button type="button" className="button button-outline" disabled={opening !== null}
                  onClick={(event) => void open(version.id, event.currentTarget)}>
                  {opening === version.id ? 'Opening…' : 'View quotation'}
                </button>
                {canAccept&&<button type="button" className="button button-gold" disabled={accepting} onClick={()=>setAcceptId(version.id)}>Accept quotation</button>}
              </div>
            </section>
          ))}
          {opening && <p role="status">Loading quotation…</p>}
          {html && <div ref={preview} tabIndex={-1} className="mt-5">
            <DocumentPreview
              html={html} label="Your issued quotation" presentation="issued"
              onClose={() => {
                setHtml('');displayedVersion.current=null;
                opener.current?.focus({ preventScroll: true });
              }}
            />
          </div>}
        </section>
        </>}
      </main>
      <ConfirmDialog open={!!acceptId} title="Accept this quotation?" message="Confirm that you accept this issued quotation and its terms." confirmLabel="Accept quotation" busy={accepting} onConfirm={()=>void acceptQuotation()} onCancel={()=>{if(!accepting)setAcceptId(null);}}/>
      <ConfirmDialog
        open={signOutConfirm}
        title={('Sign out of your account?')}
        message={('You will need to sign in again to view your quotations and account dashboard.')}
        confirmLabel={signOutLabel}
        cancelLabel={('Cancel')}
        busyLabel={(undefined)}
        variant="danger"
        busy={signingOut}
        onCancel={() => setSignOutConfirm(false)}
        onConfirm={() => void signOut()}
      />
    </div>
  );
}
