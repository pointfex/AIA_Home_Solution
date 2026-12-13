"use client";
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Brand } from '@/components/site/brand';
import { ConfirmDialog } from '@/components/admin/confirm-dialog';
import { DocumentPreview } from '@/components/admin/ui';
import { authClient } from '@/lib/auth-client';
import { dictionaries, href, type Locale } from '@/lib/i18n';
type Grant = { id: string; quotationVersion: { id: string; status: string; total: string; quotation: { number: string | null } } };
export function CustomerAccount({ locale, identity }: { locale: Locale; identity: string }) {
  const bn = locale === 'bn';
  const home = href(locale);
  const request = href(locale, 'request');
  const browseLabel = ('Browse Catalog');
  const requestLabel = dictionaries[locale].quotation;
  const signOutLabel = ('Sign out');
  const [quotations, setQuotations] = useState<Grant[] | null>(null);
  const [error, setError] = useState('');
  const [html, setHtml] = useState('');
  const [signOutConfirm, setSignOutConfirm] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  useEffect(() => {
    let active = true;
    fetch('/api/portal', { cache: 'no-store' })
      .then(async (response) => {
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw Error(data.error || 'Request failed.');
        if (active) setQuotations(data);
      })
      .catch((e) => {
        if (active) setError(e.message);
      });
    return () => {
      active = false;
    };
  }, []);
  async function open(id: string) {
    setError('');
    try {
      const response = await fetch('/api/portal?version=' + encodeURIComponent(id) + '&lang=' + locale, { cache: 'no-store' });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw Error(data.error || 'Request failed.');
      setHtml(data.html);
    } catch (e) {
      setHtml('');
      setError((e as Error).message);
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
    { label: ('Total Quotations'), count: quotations?.length },
    { label: ('Pending / Active Quotations'), count: quotations && approved !== undefined ? quotations.length - approved : undefined },
    { label: ('Approved Quotations'), count: approved },
  ];

  return (
    <div lang={locale}>
      <header className="border-b border-(--border) bg-(--surface)">
        <div className="shell flex flex-wrap items-center justify-between gap-x-6 gap-y-3 py-4">
          <Brand locale={locale} />
          <nav aria-label={('Customer portal')} className="order-last flex basis-full flex-wrap items-center gap-x-5 gap-y-2 text-sm lg:order-0 lg:basis-auto [&_a]:py-2">
            <Link aria-current="page" className="text-link" href={href(locale, 'account')}>{('Dashboard')}</Link>
            <Link className="text-link" href={home}>{browseLabel}</Link>
            <Link className="text-link" href={request}>{requestLabel}</Link>
          </nav>
          <div className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-2">
            <span className="max-w-56 text-sm wrap-anywhere">{identity || (('Customer account'))}</span>
            <button type="button" className="button button-outline" disabled={signingOut} onClick={() => setSignOutConfirm(true)}>
              {signOutLabel}
            </button>
          </div>
        </div>
      </header>
      <main id="main-content" className="shell section-space security-panel">
        <h1>{('Customer dashboard')}</h1>
        <dl aria-label={('Quotation summary')} className="mb-8 grid gap-3 sm:grid-cols-3">
          {metrics.map(({ label, count }) => (
            <div key={label} className="border border-(--border) bg-(--surface) p-4 sm:p-5">
              <dt className="text-sm text-(--muted)">{label}</dt>
              <dd className="mt-1 text-2xl font-semibold tabular-nums">{count?.toLocaleString(locale) ?? '—'}</dd>
            </div>
          ))}
        </dl>
        {error && <p role="alert" className="notice security-alert">{error}</p>}
        <section aria-labelledby="account-quotations-heading">
          <h2 id="account-quotations-heading" className="mb-4 text-2xl">{('Your quotations')}</h2>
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
          {quotations?.map((row) => (
            <section className="security-card" key={row.id}>
              <h3>{row.quotationVersion.quotation.number}</h3>
              <p>{row.quotationVersion.status} · BDT {row.quotationVersion.total}</p>
              <div className="security-actions">
                <button type="button" className="button button-gold" onClick={() => void open(row.quotationVersion.id)}>
                  {('Open quotation / print PDF')}
                </button>
              </div>
            </section>
          ))}
          {html && (
            <DocumentPreview
              html={html}
              label={('Your issued quotation')}
              presentation="issued"
            />
          )}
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
