"use client";
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Brand } from '@/components/site/brand';
import { DocumentPreview } from '@/components/admin/ui';
import { authClient } from '@/lib/auth-client';
import type { Locale } from '@/lib/i18n';
type Grant = { id: string; quotationVersion: { id: string; status: string; total: string; quotation: { number: string | null } } };
export function CustomerAccount({ locale }: { locale: Locale }) {
  const bn = locale === 'bn';
  const [rows, setRows] = useState<Grant[] | null>(null);
  const [error, setError] = useState('');
  const [html, setHtml] = useState('');
  useEffect(() => {
    let active = true;
    fetch('/api/portal', { cache: 'no-store' })
      .then(async (response) => {
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw Error(data.error || 'Request failed.');
        if (active) setRows(data);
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
  return (
    <main id="main-content" className="shell narrow section-space security-panel">
      <Brand locale={locale} />
      <h1>{bn ? 'আপনার কোটেশন' : 'Your quotations'}</h1>
      <p className="security-lead">
        {bn
          ? 'কেবল আপনার জন্য অনুমোদিত ইস্যুকৃত কোটেশন এখানে দেখানো হয়।'
          : 'Only issued quotations explicitly shared with your account appear here.'}
      </p>
      {error && <p role="alert" className="notice security-alert">{error}</p>}
      {!rows && !error && <p role="status">{bn ? 'লোড হচ্ছে…' : 'Loading…'}</p>}
      {rows?.map((row) => (
        <section className="security-card" key={row.id}>
          <h2>{row.quotationVersion.quotation.number}</h2>
          <p>{row.quotationVersion.status} · BDT {row.quotationVersion.total}</p>
          <div className="security-actions">
            <button
              type="button"
              className="button button-gold"
              onClick={() => void open(row.quotationVersion.id)}
            >
              {bn ? 'কোটেশন খুলুন / PDF প্রিন্ট করুন' : 'Open quotation / print PDF'}
            </button>
          </div>
        </section>
      ))}
      {rows && !rows.length && (
        <p className="notice">
          {bn
            ? 'আপনার অ্যাকাউন্টে কোনো কোটেশন শেয়ার করা হয়নি।'
            : 'No quotations have been shared with your account.'}
        </p>
      )}
      {html && (
        <DocumentPreview
          html={html}
          label={bn ? 'আপনার ইস্যুকৃত কোটেশন' : 'Your issued quotation'}
          presentation="issued"
        />
      )}
      <div className="security-links">
        <button
          type="button"
          className="button button-outline"
          onClick={() =>
            void authClient
              .signOut()
              .then((result) => {
                if (result.error) setError(bn ? 'লগআউট সম্পন্ন হয়নি।' : 'Sign out failed.');
                else location.replace(`/${locale}/login`);
              })
              .catch(() => setError(bn ? 'লগআউট সম্পন্ন হয়নি।' : 'Sign out failed.'))
          }
        >
          {bn ? 'লগআউট' : 'Sign out'}
        </button>
        <Link className="text-link" href={`/${locale}`}>
          {bn ? 'ওয়েবসাইট' : 'Website'}
        </Link>
      </div>
    </main>
  );
}
