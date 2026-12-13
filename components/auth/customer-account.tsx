"use client";
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Brand } from '@/components/site/brand';
import { ConfirmDialog } from '@/components/admin/confirm-dialog';
import { DocumentPreview } from '@/components/admin/ui';
import { authClient } from '@/lib/auth-client';
import { dictionaries, href, type Locale } from '@/lib/i18n';
import { ThemeToggle } from '@/components/site/theme-toggle';
type Grant = { id: string; quotationVersion: { id: string; status: string; total: string; quotation: { number: string | null } } };
const portalErrors: Record<string, string> = {
  AUTHENTICATION_REQUIRED: "Your session has expired. Sign in again to view your quotations.",
  CUSTOMER_ACCOUNT_REQUIRED: "Sign in with a customer account to view your quotations.",
  QUOTATION_NOT_AVAILABLE: "This quotation is no longer available in your account.",
  PRIVATE_IDENTITY_DOCUMENT_RESTRICTED: "This quotation cannot be displayed. Contact us for a copy.",
};
export function CustomerAccount({ locale, identity }: { locale: Locale; identity: string }) {
  const home = href(locale);
  const request = href(locale, 'request');
  const browseLabel = ('Browse Catalog');
  const requestLabel = dictionaries[locale].quotation;
  const signOutLabel = ('Sign out');
  const [quotations, setQuotations] = useState<Grant[] | null>(null);
  const [error, setError] = useState('');
  const [html, setHtml] = useState('');
  const [opening, setOpening] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const preview = useRef<HTMLDivElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const [signOutConfirm, setSignOutConfirm] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  useEffect(() => {
    let active = true;
    fetch('/api/portal', { cache: 'no-store' })
      .then(async (response) => {
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw Error(portalErrors[data.error] || 'Could not load your quotations. Please try again.');
        if (active) setQuotations(data);
      })
      .catch((e) => {
        if (active) setError(e instanceof TypeError ? 'Could not connect. Check your connection and try again.' : e.message);
      });
    return () => {
      active = false;
    };
  }, [reloadKey]);
  useEffect(() => {
    if (html) preview.current?.focus();
  }, [html]);
  async function open(id: string, button: HTMLButtonElement) {
    if (opening) return;
    opener.current = button;
    setError('');
    setHtml('');
    setOpening(id);
    try {
      const response = await fetch('/api/portal?version=' + encodeURIComponent(id) + '&lang=' + locale, { cache: 'no-store' });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw Error(portalErrors[data.error] || 'Could not open this quotation. Please try again.');
      setHtml(data.html);
    } catch (e) {
      setError(e instanceof TypeError ? 'Could not connect. Check your connection and try again.' : (e as Error).message);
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
    { label: 'Awaiting acceptance', count: quotations && approved !== undefined ? quotations.length - approved : undefined },
    { label: 'Accepted quotations', count: approved },
  ];

  return (
    <div className="customer-portal" lang={locale}>
      <header className="border-b border-(--border) bg-(--surface)">
        <div className="shell flex flex-wrap items-center justify-between gap-x-6 gap-y-3 py-4">
          <Brand locale={locale} />
          <nav aria-label="Customer portal" className="order-last flex basis-full flex-wrap items-center gap-x-5 gap-y-2 text-sm lg:order-0 lg:basis-auto [&_a]:min-h-11">
            <Link aria-current="page" className="text-link" href={href(locale, 'account')}>{('Dashboard')}</Link>
            <Link className="text-link" href={home}>{browseLabel}</Link>
            <Link className="text-link" href={request}>{requestLabel}</Link>
          </nav>
          <div className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-2">
            <span className="max-w-56 text-sm wrap-anywhere">{identity || (('Customer account'))}</span>
            <ThemeToggle className="button button-outline" />
            <button type="button" className="button button-outline" disabled={signingOut} onClick={() => setSignOutConfirm(true)}>
              {signOutLabel}
            </button>
          </div>
        </div>
      </header>
      <main id="main-content" className="shell customer-workspace">
        <div className="customer-intro">
          <div>
            <h1>Customer dashboard</h1>
            <p>View, download, and print quotations shared with your account.</p>
          </div>
          <Link className="button button-gold" href={request}>{requestLabel}</Link>
        </div>
        <dl aria-label="Quotation summary" className="customer-metrics">
          {metrics.map(({ label, count }) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{count?.toLocaleString(locale) ?? '—'}</dd>
            </div>
          ))}
        </dl>
        {error && <div className="security-card">
          <p role="alert" className="notice security-alert">{error}</p>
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
          {quotations?.map(({ id, quotationVersion: version }) => (
            <section className="customer-quotation" key={id}>
              <h3>{version.quotation.number || 'Quotation'}</h3>
              <dl className="mt-2 flex flex-wrap gap-3">
                <div><dt className="sr-only">Status</dt><dd className="customer-status" data-status={version.status}>{version.status.replaceAll('_', ' ').toLowerCase()}</dd></div>
                <div><dt className="sr-only">Total</dt><dd className="py-1 text-sm tabular-nums">BDT {version.total}</dd></div>
              </dl>
              <div className="security-actions">
                <button type="button" className="button button-outline" disabled={opening !== null}
                  onClick={(event) => void open(version.id, event.currentTarget)}>
                  {opening === version.id ? 'Opening…' : 'View quotation'}
                </button>
              </div>
            </section>
          ))}
          {opening && <p role="status">Loading quotation…</p>}
          {html && <div ref={preview} tabIndex={-1} className="mt-5">
            <DocumentPreview
              html={html} label="Your issued quotation" presentation="issued"
              onClose={() => {
                setHtml('');
                opener.current?.focus({ preventScroll: true });
              }}
            />
          </div>}
        </section>
      </main>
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
