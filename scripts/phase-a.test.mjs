import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { calculateQuote, money } from '../lib/business/finance.ts';
import { emptyQuotation, renderQuotation, renderLetter } from '../lib/business/documents.ts';
import { may, eligibleClaim, canReadIssuedQuote, assertQuoteTransition } from '../lib/business/policy.ts';
import { assertEmailReviewed, renderVariables } from '../lib/business/contracts.ts';

const line = (quantity, unitPrice) => ({ id: 'test', code: '', description: 'TEST ONLY', unit: 'pcs', quantity, unitPrice });
const input = (items, extra = {}) => ({ items, discount: '0', taxPercent: '0', charges: '0', ...extra });
const company = { name: 'TEST ONLY', address: '', phone: '', email: '', logo: '', documentFooter: '' };
test('decimal finance rounds half-up per line without floating point drift', () => {
  assert.equal(calculateQuote(input([line('3', '0.10')])).total, '0.30');
  assert.equal(calculateQuote(input([line('0.5', '0.01')])).total, '0.01');
  assert.equal(calculateQuote(input([line('1.2345', '100.00')])).total, '123.45');
});
test('fixed discount, net tax, and untaxed charges use the documented policy', () => {
  assert.deepEqual(calculateQuote(input([line('2', '100.25')], { discount: '10.50', taxPercent: '7.50', charges: '25' })), { subtotal: '200.50', discount: '10.50', tax: '14.25', charges: '25.00', total: '229.25' });
});
test('quotation preview and PDF markup show the financial breakdown beside the total', () => {
  const draft = { ...emptyQuotation(), ...input([line('2', '100.25')], { discount: '10.50', taxPercent: '7.50', charges: '25' }) };
  for (const presentation of [{ mode: 'draft' }, { mode: 'issued', number: 'QUO-2026-000001' }]) {
    const html = renderQuotation(draft, company, '', presentation);
    const totals = html.match(/<section class="totals">([\s\S]*?)<\/section>/)?.[1];
    assert.ok(totals);
    const rows = [
      ['Subtotal', '200.50'],
      ['Discount', '10.50'],
      ['Tax (7.50%)', '14.25'],
      ['Service / delivery', '25.00'],
      ['Grand total', 'BDT 229.25'],
    ];
    let previous = -1;
    for (const [label, value] of rows) {
      const row = `<span>${label}</span><span>${value}</span>`;
      const position = totals.indexOf(row);
      assert.ok(position > previous, `${label} is missing or out of order`);
      previous = position;
    }
  }
});
test('large amounts retain exact cents and thousands separators', () => {
  assert.equal(calculateQuote(input([line('1', '999999999999.99')])).total, '999999999999.99');
  assert.equal(money('999999999999.99'), '999,999,999,999.99');
});
test('invalid amounts, precision, quantity, rates, limits and discounts are rejected', () => {
  for (const p of ['-1', 'NaN', 'Infinity', '1e3', '1.001', '', ' 1', '1,000']) assert.throws(() => calculateQuote(input([line('1', p)])));
  for (const q of ['0', '-1', '1.00001', '999999999']) assert.throws(() => calculateQuote(input([line(q, '1')])));
  assert.throws(() => calculateQuote(input([line('1', '1')], { discount: '1.01' })));
  assert.throws(() => calculateQuote(input([line('1', '1')], { taxPercent: '100.01' })));
  assert.throws(() => calculateQuote(input([line('2', '999999999999.99')])));
  assert.throws(() => calculateQuote(input(Array.from({ length: 201 }, () => line('1', '1')))));
});
test('unauthenticated, customer, and insufficient staff scope fail closed', () => {
  assert.equal(may(null, 'quotes.issue'), false);
  assert.equal(may({ id: 'c', role: 'CUSTOMER', permissions: ['quotes.issue'] }, 'quotes.issue'), false);
  const staff = { id: 's', role: 'STAFF', permissions: ['quotes.edit'] };
  assert.throws(() => assertQuoteTransition('APPROVED', 'ISSUED', staff));
  assert.throws(() => assertQuoteTransition('DRAFT', 'APPROVED', { id: 'a', role: 'ADMIN', permissions: ['quotes.approve'] }));
  assert.doesNotThrow(() => assertQuoteTransition('PENDING_APPROVAL', 'APPROVED', { id: 'a', role: 'ADMIN', permissions: ['quotes.approve'] }));
});
test('customer visibility requires deliberate grant and officially issued status', () => {
  const customer = { id: 'c', role: 'CUSTOMER', permissions: [] };
  for (const status of ['DRAFT', 'PENDING_APPROVAL', 'APPROVED']) assert.equal(canReadIssuedQuote(customer, 'c', status), false);
  assert.equal(canReadIssuedQuote(customer, 'unrelated', 'ISSUED'), false);
  assert.equal(canReadIssuedQuote(customer, 'c', 'ISSUED'), true);
});
test('claims require verified identity and reference proof with no conflict', () => {
  const good = { verifiedContact: true, referenceProof: true, conflict: false, alreadyOwned: false, expired: false };
  assert.equal(eligibleClaim(good), true);
  for (const key of Object.keys(good)) assert.equal(eligibleClaim({ ...good, [key]: !good[key] }), false);
});
test('documents escape hostile text, reject arbitrary logo URLs, and retain snapshots', () => {
  const draft = { ...emptyQuotation(), client: '<script>alert(1)</script>', items: [line('1', '10')] };
  const snapshot = { ...company, name: 'Original company', logo: 'https://untrusted.example/internal' };
  const html = renderQuotation(draft, snapshot);
  assert.ok(html.includes('&lt;script&gt;'));
  assert.ok(!html.includes('<script>') && !html.includes('https://untrusted'));
  snapshot.name = 'Updated company';
  assert.ok(html.includes('Original company') && !html.includes('Updated company'));
  assert.ok(!html.includes('class="document-badge">DRAFT') && !html.includes('Not issued'));
  assert.ok(!html.includes('Approval pending'));
  assert.ok(renderLetter({ recipient: '', designation: '', organization: '', address: '', subject: '<img>', body: 'বাংলা', date: '', sender: '', senderDesignation: '' }, company).includes('&lt;img&gt;'));
});
test('templates and reviewed emails reject missing variables or stale reviews', () => {
  assert.equal(renderVariables('Hello {{client_name}}', { client_name: 'Test' }), 'Hello Test');
  assert.throws(() => renderVariables('{{company_name}}', {}));
  assert.throws(() => renderVariables('{{constructor}}', {}));
  assert.throws(() => renderVariables('{{Company_name}}', {}));
  assert.throws(() => renderVariables('{{client_name', { client_name: 'Test' }));
  const email = { id: 'e', revision: 2, approvedRevision: 1, approvedBy: 's', to: ['test@example.invalid'], cc: [], bcc: [], subject: 'Test', html: '', attachmentIds: [] };
  assert.throws(() => assertEmailReviewed(email));
  assert.doesNotThrow(() => assertEmailReviewed({ ...email, approvedRevision: 2 }));
});
test('long descriptions split into continued rows without repeating financial values', () => {
  const html = renderQuotation({ ...emptyQuotation(), items: [{ ...line('1', '19.95'), description: 'Long description '.repeat(100) }] }, company);
  assert.ok(html.includes('description continued'));
  assert.equal((html.match(/class="num">19\.95<\/td>/g) || []).length, 2);
  assert.throws(() => renderQuotation({ ...emptyQuotation(), date: '2026-02-30' }, company));
  assert.throws(() => renderQuotation({ ...emptyQuotation(), date: '2026-11-08', validUntil: '2026-11-07' }, company));
});
test('migration proposal preserves existing health table and contains financial/document safeguards', () => {
  const sql = readFileSync('prisma/proposals/phase-a.sql', 'utf8');
  assert.ok(!/\b(DROP|TRUNCATE)\b/i.test(sql));
  assert.ok(!/ALTER TABLE "DatabaseHealthCheck"/i.test(sql));
  for (const marker of ['quotation_financials_valid', 'quotation_version_frozen', 'quotation_items_frozen', 'one_verified_claim_per_request', 'ENABLE ROW LEVEL SECURITY', 'current_quote_belongs_to_quote']) assert.ok(sql.includes(marker));
});

test('quotation renders the approved reference layout and amount in words', async () => {
  const { amountInWords } = await import('../lib/business/documents.ts');
  assert.equal(amountInWords('43000.00'), 'BDT Forty-Three Thousand Only.');
  assert.equal(amountInWords('100'), 'BDT One Hundred Only.');
  assert.equal(amountInWords('12.50'), 'BDT Twelve and Fifty Paisa Only.');
  assert.equal(amountInWords('-1'), '');
});

test('admin quotation settings override website, tag, note and prepared-by, with safe defaults', async () => {
  const { renderQuotation, emptyQuotation } = await import('../lib/business/documents.ts');
  const base = { name: 'AIA', address: 'Dhaka', phone: '+880 1', email: 'info@example.com', logo: '', documentFooter: '' };
  const issued = { mode: 'issued', number: 'QUO-2026-000001' };
  const def = renderQuotation(emptyQuotation(), base, '', issued);
  assert.ok(def.includes('www.example.com') && def.includes('OFFICIAL ESTIMATE') && !def.includes('Sales Memo') && !def.includes('Prepared by'));
  const custom = renderQuotation(emptyQuotation(), { ...base, quote: { website: 'aia.test', preparedBy: 'Sales <Desk>', note: { en: 'Custom note', bn: '' }, badge: { en: 'Formal offer', bn: '' } } }, '', issued);
  assert.ok(custom.includes('aia.test') && custom.includes('FORMAL OFFER') && custom.includes('Custom note') && custom.includes('Sales &lt;Desk&gt;') && !custom.includes('Sales Memo'));
});

test('phone search normalises Bangladesh number formats to the same digits', async () => {
  const { phoneSearchDigits } = await import('../lib/business/phone.ts');
  for (const typed of ['+880 1711-000000', '01711000000', '8801711000000', '1711000000']) assert.equal(phoneSearchDigits(typed), '1711000000');
  assert.equal(phoneSearchDigits('1711'), '1711');
  assert.equal(phoneSearchDigits('01'), '');
  assert.equal(phoneSearchDigits('abc'), '');
});

test('quotation tag treats $ literally and memos keep their compact terms layout', async () => {
  const { renderQuotation, renderSalesDocument, emptyQuotation } = await import('../lib/business/documents.ts');
  const company = { name: 'AIA', address: 'Dhaka', phone: '+880 1', email: 'info@example.com', logo: '', documentFooter: '', quote: { badge: { en: '$$ $1 offer', bn: '' } } };
  const quote = renderQuotation({ ...emptyQuotation(), terms: 'Valid 14 days' }, company, '', { mode: 'issued', number: 'QUO-2026-000001' });
  assert.ok(quote.includes('>$$ $1 OFFER<') && quote.includes('<ul><li>Valid 14 days</li></ul>') && quote.includes('<h2>Terms & Conditions</h2>'));
  const memo = renderSalesDocument({ ...emptyQuotation(), kind: 'MEMO', payments: [], issuer: '', demo: false, terms: 'Valid 14 days' }, company);
  assert.ok(memo.includes('<h2>Terms</h2><p>Valid 14 days</p>') && !memo.includes('<ul><li>'));
});

test('commercial templates use the Dhaka render stamp and omit empty sections', async () => {
  const { documentStamp, renderQuotation, renderSalesDocument } = await import('../lib/business/documents.ts');
  const stamp = documentStamp(new Date('2026-12-12T19:02:03Z'));
  assert.equal(stamp, 'Prepared: 13 Dec 2026, 01:02:03 (Asia/Dhaka)');

  const draft = { ...emptyQuotation(), terms: ' ', paymentTerms: ' ' };
  const presentation = { mode: 'draft', stamp };
  const quote = renderQuotation(draft, company, '', presentation);
  const memo = renderSalesDocument({ ...draft, kind: 'MEMO', payments: [], issuer: ' ', demo: false }, company, '', presentation);
  for (const html of [quote, memo]) {
    assert.ok(html.includes(`@bottom-left{content:"${stamp}"`));
    assert.ok(html.includes(`<p class="document-stamp">${stamp}</p>`));
    assert.doesNotMatch(html, /<h2>(Terms|Terms & Conditions|Payment terms|Payment Terms)<\/h2>|Prepared by|Final invoicing and payment receipts/i);
  }
  assert.match(memo, /class="sales-summary">.*Grand total.*Paid amount.*Balance due/);
});

test('quotation draft supports client phone validation and prints phone in prepared-for block', async () => {
  const { renderQuotation, emptyQuotation } = await import('../lib/business/documents.ts');
  const { quotationSchema } = await import('../lib/business/validation.ts');
  const base = emptyQuotation();
  assert.equal(base.phone, '');
  const parsed = quotationSchema.parse({
    ...base,
    client: 'Client Phone Co',
    phone: '01712-345678',
    date: '2026-12-10',
    items: [line('1', '500')],
  });
  assert.equal(parsed.phone, '01712-345678');
  const html = renderQuotation(parsed, company, '');
  assert.ok(html.includes('01712-345678'));
});
