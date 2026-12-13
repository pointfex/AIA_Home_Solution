import assert from 'node:assert/strict';

const target = new URL(process.env.AIA_TEST_BASE ?? 'http://localhost:3000');
assert(target.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(target.hostname), 'Use an isolated local server.');
const base = target.origin;

for (const locale of ['en', 'bn']) {
  for (const [path, expected] of [
    ['', '/'],
    ['/products', '/products'],
    ['/about', '/info/about'],
    ['/account', '/account'],
    ['/admin/quotations', '/admin/quotations'],
  ]) {
    const response = await fetch(`${base}/${locale}${path}?source=legacy&value=a%2Bb`, { redirect: 'manual' });
    assert.equal(response.status, 308, `${locale}${path}: status`);
    const destination = new URL(response.headers.get('location'), base);
    assert.equal(destination.origin, base);
    assert.equal(destination.pathname, expected);
    assert.equal(destination.search, '?source=legacy&value=a%2Bb');
  }
}
console.log('Legacy English and Bengali routes permanently redirect to unprefixed URLs with query strings preserved.');
