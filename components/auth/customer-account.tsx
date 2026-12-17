"use client";
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { CustomerProfile } from './customer-profile';
import { CustomerHistory, type CustomerQuotationSummary } from './customer-history';
import { Brand } from '@/components/site/brand';
import { ConfirmDialog } from '@/components/admin/confirm-dialog';
import { DocumentPreview } from '@/components/admin/ui';
import { authClient } from '@/lib/auth-client';
import { clearAdminApiCache } from '@/lib/admin/api-cache';
import { dictionaries, href, type Locale } from '@/lib/i18n';
import {Icon} from '@/components/ui/icon';
import { ThemeToggle } from '@/components/site/theme-toggle';

const portalErrors: Record<string, string> = {
  AUTHENTICATION_REQUIRED: "Your session has expired. Sign in again to view your account.",
  CUSTOMER_ACCOUNT_REQUIRED: "Sign in with a customer account to view this dashboard.",
  QUOTATION_NOT_AVAILABLE: "This quotation is no longer available in your account.",
  QUOTATION_REPLACED: "A newer quotation revision exists. Contact us for the latest copy.",
  QUOTATION_EXPIRED: "This quotation has expired. Contact us for an updated offer.",
  PRIVATE_IDENTITY_DOCUMENT_RESTRICTED: "This quotation cannot be displayed. Contact us for a copy.",
};

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "C";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function CustomerAccount({ locale, identity }: { locale: Locale; identity: string }) {
  const pathname=usePathname();
  const profilePage = pathname === '/account/profile';
  const [menuPath,setMenuPath]=useState<string|null>(null);
  const menuOpen=menuPath===pathname;
  const navigationId=useId();
  const headerRef=useRef<HTMLElement>(null),menuTrigger=useRef<HTMLButtonElement>(null);
  useEffect(()=>{
    const close=(event:PointerEvent)=>{if(!menuOpen||document.querySelector('[aria-modal="true"]'))return;if(event.target instanceof Node&&!headerRef.current?.contains(event.target))setMenuPath(null);};
    const desktop=window.matchMedia('(min-width:1024px)');
    const resize=()=>{if(desktop.matches)setMenuPath(null);};
    const navigate=()=>setMenuPath(null);
    document.addEventListener('pointerdown',close);desktop.addEventListener('change',resize);window.addEventListener('popstate',navigate);
    return()=>{document.removeEventListener('pointerdown',close);desktop.removeEventListener('change',resize);window.removeEventListener('popstate',navigate);};
  },[menuOpen]);
  const [accountName, setAccountName] = useState(identity);
  const home = href(locale);
  const request = href(locale, 'request');
  const browseLabel = 'Browse Catalog';
  const requestLabel = dictionaries[locale].quotation;
  const signOutLabel = 'Sign out';
  const [quotations, setQuotations] = useState<CustomerQuotationSummary[] | null>(null);
  const [historySummary, setHistorySummary] = useState<{
    orders: number;
    requests: number;
    deliveredOrders: number;
    loaded: boolean;
  }>({ orders: 0, requests: 0, deliveredOrders: 0, loaded: false });
  const [error, setError] = useState('');
  const [actionError, setActionError] = useState('');
  const [html, setHtml] = useState('');
  const [opening, setOpening] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [acceptId, setAcceptId] = useState<string | null>(null);
  const [accepting, setAccepting] = useState(false);
  const displayedVersion = useRef<string | null>(null);
  const preview = useRef<HTMLDivElement>(null);
  const opener = useRef<HTMLButtonElement | null>(null);
  const [signOutConfirm, setSignOutConfirm] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  const handleSummaryChange = useCallback(
    (summary: { orders: number; requests: number; deliveredOrders: number; loaded: boolean }) => {
      setHistorySummary(summary);
    },
    [],
  );

  useEffect(() => {
    if (profilePage) return;
    let active = true;
    const controller = new AbortController();
    fetch('/api/portal', { cache: 'no-store', signal: controller.signal })
      .then(async (response) => {
        const data = await response.json().catch(() => ({}));
        if (!response.ok) {
          if (active && (response.status === 401 || response.status === 403)) {
            setQuotations(null);
            setHtml('');
            displayedVersion.current = null;
          }
          throw Error(portalErrors[data.error] || 'Could not load your quotations. Please try again.');
        }
        if (active) {
          setQuotations(data);
          setError('');
          if (
            displayedVersion.current &&
            !data.some((grant: CustomerQuotationSummary) => grant.quotationVersion.id === displayedVersion.current)
          ) {
            setHtml('');
            displayedVersion.current = null;
          }
        }
      })
      .catch((e) => {
        if (active && e.name !== 'AbortError') {
          setError(
            e instanceof TypeError
              ? 'Could not connect. Check your connection and try again.'
              : e.message,
          );
        }
      });
    return () => {
      active = false;
      controller.abort();
    };
  }, [reloadKey, profilePage]);

  useEffect(() => {
    if (profilePage) return;
    const refresh = () => {
      if (document.visibilityState === 'visible') setReloadKey((key) => key + 1);
    };
    const timer = window.setInterval(refresh, 30000);
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [profilePage]);

  async function acceptQuotation() {
    if (!acceptId || accepting) return;
    setAccepting(true);
    setActionError('');
    try {
      const response = await fetch('/api/portal', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ versionId: acceptId, confirm: true }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw Error(portalErrors[data.error] || 'Could not accept this quotation. Please try again.');
      }
      setAcceptId(null);
      setReloadKey((key) => key + 1);
    } catch (e) {
      setActionError((e as Error).message);
      setAcceptId(null);
      setReloadKey((key) => key + 1);
    } finally {
      setAccepting(false);
    }
  }

  useEffect(() => {
    if (html) {
      preview.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      preview.current?.focus({ preventScroll: true });
    }
  }, [html]);

  async function openQuotation(id: string, button: HTMLButtonElement) {
    if (opening) return;
    opener.current = button;
    setActionError('');
    setHtml('');
    setOpening(id);
    try {
      const response = await fetch(
        '/api/portal?version=' + encodeURIComponent(id) + '&lang=' + locale,
        { cache: 'no-store' },
      );
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw Error(portalErrors[data.error] || 'Could not open this quotation. Please try again.');
      }
      displayedVersion.current = id;
      setHtml(data.html);
    } catch (e) {
      setActionError(
        e instanceof TypeError
          ? 'Could not connect. Check your connection and try again.'
          : (e as Error).message,
      );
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
      setError('Sign out failed.');
      setSigningOut(false);
      setSignOutConfirm(false);
    }
  }

  const acceptedCount = quotations?.filter(({ quotationVersion }) => quotationVersion.status === 'ACCEPTED').length;
  const metrics = [
    { label: 'Orders', count: historySummary.loaded ? historySummary.orders : undefined },
    { label: 'Requests & consultations', count: historySummary.loaded ? historySummary.requests : undefined },
    { label: 'Shared quotations', count: quotations?.length },
    {
      label: 'Accepted & delivered',
      count:
        quotations !== null && historySummary.loaded
          ? (acceptedCount ?? 0) + historySummary.deliveredOrders
          : undefined,
    },
  ];

  return (
    <div className="customer-portal" lang={locale}>
      <header ref={headerRef} className="customer-topbar" onKeyDown={event=>{if(event.key==='Escape'&&menuOpen){setMenuPath(null);menuTrigger.current?.focus();}}}>
        <div className="shell customer-topbar-inner">
          <Brand locale={locale} />
          <button ref={menuTrigger} type="button" className="button button-outline customer-menu-toggle" aria-expanded={menuOpen} aria-controls={navigationId} aria-label={menuOpen?'Close account menu':'Open account menu'} onClick={()=>setMenuPath(menuOpen?null:pathname)}><Icon name={menuOpen?'close':'menu'}/><span>Menu</span></button>
          <div id={navigationId} className="customer-navigation" data-open={menuOpen} onClick={event=>{if(event.target instanceof Element&&event.target.closest('a'))setMenuPath(null);}}>
          <nav aria-label="Customer portal" className="customer-nav">
            <Link aria-current={profilePage ? undefined : 'page'} href={href(locale, 'account')}>
              Dashboard
            </Link>
            <Link aria-current={profilePage ? 'page' : undefined} href="/account/profile">
              My Profile
            </Link>
            <Link href={home}>{browseLabel}</Link>
            <Link href={request}>{requestLabel}</Link>
          </nav>
          <div className="customer-topbar-tools">
            <Link
              aria-label="View your profile"
              aria-current={profilePage ? 'page' : undefined}
              href="/account/profile"
              className="customer-account-pill"
            >
              <span className="customer-avatar-chip" aria-hidden="true">
                {initials(accountName)}
              </span>
              <span className="customer-account-name">{accountName || 'Your profile'}</span>
            </Link>
            <ThemeToggle className="button button-outline" />
            <button
              type="button"
              className="button button-outline"
              disabled={signingOut}
              onClick={() => setSignOutConfirm(true)}
            >
              {signOutLabel}
            </button>
          </div>
          </div>
        </div>
      </header>
      <main id="main-content" className="shell customer-workspace">
        {profilePage && error && (
          <p role="alert" className="notice security-alert">
            {error}
          </p>
        )}
        {profilePage ? (
          <CustomerProfile onSaved={setAccountName} />
        ) : (
          <div className="customer-stack">
            <section className="customer-intro" aria-label="Account overview">
              <div>
                <div className="customer-intro-kicker">
                  <span className="customer-overline">AIA CUSTOMER PORTAL</span>
                  <span className="customer-connected-pill">Connected</span>
                </div>
                <h1>Customer Dashboard</h1>
                <p>
                  Track your orders, quotation requests, consultations, and shared quotations with live status updates.
                </p>
              </div>
              <Link className="button button-gold" href={request}>
                {requestLabel}
              </Link>
            </section>

            <dl aria-label="Account summary" className="customer-metrics">
              {metrics.map(({ label, count }) => (
                <div key={label}>
                  <dt>{label}</dt>
                  <dd>{count?.toLocaleString(locale) ?? '—'}</dd>
                </div>
              ))}
            </dl>

            {(error || actionError) && (
              <div className="customer-panel">
                <p role="alert" className="notice security-alert">
                  {actionError || error}
                </p>
                {!quotations && (
                  <div className="security-actions">
                    <button
                      type="button"
                      className="button button-outline"
                      onClick={() => {
                        setError('');
                        setReloadKey((key) => key + 1);
                      }}
                    >
                      Retry
                    </button>
                  </div>
                )}
              </div>
            )}

            <CustomerHistory
              quotations={quotations}
              reloadKey={reloadKey}
              requestHref={request}
              browseHref={home}
              dashboardHref={href(locale, 'account')}
              openingQuotationId={opening}
              acceptingQuotation={accepting}
              onOpenQuotation={(versionId, trigger) => void openQuotation(versionId, trigger)}
              onAcceptQuotation={(versionId) => setAcceptId(versionId)}
              onSummaryChange={handleSummaryChange}
            />

            {opening && (
              <p role="status" className="security-note">
                Loading quotation preview…
              </p>
            )}
            {html && (
              <div ref={preview} tabIndex={-1} className="customer-preview-box">
                <DocumentPreview
                  html={html}
                  label="Your issued quotation"
                  presentation="issued"
                  onClose={() => {
                    setHtml('');
                    displayedVersion.current = null;
                    opener.current?.focus({ preventScroll: true });
                  }}
                />
              </div>
            )}
          </div>
        )}
      </main>
      <ConfirmDialog
        open={!!acceptId}
        title="Accept this quotation?"
        message="Confirm that you accept this issued quotation and its terms."
        confirmLabel="Accept quotation"
        busy={accepting}
        onConfirm={() => void acceptQuotation()}
        onCancel={() => {
          if (!accepting) setAcceptId(null);
        }}
      />
      <ConfirmDialog
        open={signOutConfirm}
        title="Sign out of your account?"
        message="You will need to sign in again to view your orders, requests, and quotations."
        confirmLabel={signOutLabel}
        cancelLabel="Cancel"
        busyLabel={undefined}
        variant="danger"
        busy={signingOut}
        onCancel={() => setSignOutConfirm(false)}
        onConfirm={() => void signOut()}
      />
    </div>
  );
}
