// Run against an empty, isolated local QA schema. The target JSON contains { env } for that server.
// AIA_BANNER_QA_TARGET=.tmp/banner-qa/target.json AIA_TEST_CHROME=/snap/bin/chromium node scripts/verify-homepage-banners.mjs
import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { PrismaClient } from '@prisma/client';
import { hashPassword } from 'better-auth/crypto';
import { chromium } from 'playwright-core';
import sharp from 'sharp';

const { env } = JSON.parse(await readFile(process.env.AIA_BANNER_QA_TARGET, 'utf8'));
const database = new URL(env.DATABASE_URL), base = new URL(env.BETTER_AUTH_URL);
assert.equal(database.hostname, '127.0.0.1');
assert.match(database.searchParams.get('schema') ?? '', /^banner_qa_[a-z0-9_]+$/);
assert.equal(base.hostname, 'localhost');
assert.equal(base.protocol, 'http:');
const db = new PrismaClient({ datasourceUrl: database.href });
const out = '.tmp/banner-qa', checks = [], errors = [], networkErrors = [];
const browser = await chromium.launch({ executablePath: process.env.AIA_TEST_CHROME, headless: true, args: ['--no-sandbox'] });
const password = randomBytes(24).toString('base64url');
let admin, page;
async function check(name, run) {
  try { await run(); checks.push(name); console.log('PASS', name); }
  catch (error) { await page?.screenshot({ path: `${out}/failure.png`, fullPage: true }).catch(() => {}); throw error; }
}
try {
  assert.equal(await db.user.count({ where: { disabledAt: null } }), 0, 'Use a fresh QA schema; this script seeds its own users.');
  assert.equal(await db.homepageSegment.count(), 0);
  const userId = randomUUID();
  admin = await db.user.create({ data: { id: userId, email: `banner-${randomUUID()}@example.invalid`, phone: `+88017${String(randomBytes(4).readUInt32BE() % 100000000).padStart(8, '0')}`, displayName: 'LOCAL VERIFICATION ONLY', emailVerified: true, accounts: { create: { providerId: 'credential', accountId: userId, password: await hashPassword(password) } }, roles: { create: { role: { create: { name: `Banner QA admin ${randomUUID()}`, kind: 'ADMIN' } } } } } });
  await db.contentEntry.upsert({ where: { kind_slug: { kind: 'PAGE', slug: 'future-theme' } }, update: {}, create: { slug: 'future-theme', kind: 'PAGE', status: 'PUBLISHED', translations: { create: { locale: 'en', title: 'Legacy banner', body: { heroImage: '/images/residential-concept.webp' }, seo: {} } } } });
  await mkdir(out, { recursive: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 960 } });
  page = await context.newPage();
  page.setDefaultTimeout(20000);
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error' && !message.text().includes('Failed to load resource')) errors.push(message.text()); });
  page.on('response', response => { if (response.url().startsWith(base.origin) && response.status() >= 400) networkErrors.push({ url: new URL(response.url()).pathname, status: response.status() }); });
  async function goto(path) {
    const response = await page.goto(new URL(path, base).href);
    assert.equal(response.status(), 200, path);
    await page.locator('[data-brand-preloader]').waitFor({ state: 'detached' });
  }
  async function editor() {
    await goto('/admin/homepage');
    await page.getByRole('heading', { name: 'Homepage Manager', exact: true }).waitFor();
    const section = page.locator('details').filter({ has: page.locator('summary strong', { hasText: /^Banner carousel$/ }) });
    await section.locator('summary').first().click();
    return section;
  }
  async function upload(section, number, file) {
    const response = page.waitForResponse(response => new URL(response.url()).pathname === '/api/media' && response.request().method() === 'POST');
    await section.getByLabel(`Upload Banner ${number} image`, { exact: true }).setInputFiles(file);
    assert.equal((await response).status(), 201);
    await section.getByRole('progressbar').waitFor({ state: 'detached' });
  }
  async function save(section, publish = false) {
    await Promise.all([
      page.waitForResponse(response => new URL(response.url()).pathname === '/api/admin/homepage-segments' && response.request().method() === 'POST').then(response => assert.equal(response.status(), 200)),
      (async () => {
        await section.getByRole('button', { name: publish ? 'Publish' : 'Save to Draft', exact: true }).click();
        if (publish) await page.getByRole('alertdialog').getByRole('button', { name: 'Publish', exact: true }).click();
      })(),
    ]);
    await section.getByRole('button', { name: 'Publish', exact: true }).waitFor();
    await page.waitForFunction(() => !document.querySelector('.a-home-segment-actions button')?.textContent?.includes('Saving'));
  }
  const images = [];
  for (const [index, source] of ['public/images/residential-concept.webp', 'public/images/hospitality-concept.webp', 'public/images/lighting-hero.webp'].entries()) {
    const image = `${out}/leaderboard-${index}.webp`;
    await sharp(source).resize(970, 90).webp().toFile(image);
    images.push(image);
  }
  await check('Real Admin sign-in and legacy image fallback', async () => {
    await goto('/login');
    await page.getByLabel('Phone number or email', { exact: true }).fill(admin.email);
    await page.getByLabel('Password', { exact: true }).fill(password);
    const response = page.waitForResponse(response => new URL(response.url()).pathname === '/api/auth/sign-in/email');
    await page.locator('button[type="submit"]').click();
    assert.equal((await response).status(), 200);
    await page.waitForURL('**/admin/dashboard');
    // The fixture was seeded after build; publish through the real API to expire its CMS cache.
    const published = await context.request.post(new URL('/api/admin/homepage-segments', base).href, { headers: { origin: base.origin }, data: { id: 'order', revision: 0, publish: true, data: { sectionOrder: [] } } });
    assert.equal(published.status(), 200);
    await goto('/');
    assert.equal(await page.locator('#storefront-future:visible .storefront-banner-slide').count(), 1);
    assert.equal(await page.getByRole('button', { name: 'Next banner', exact: true }).count(), 0);
  });
  await check('Three real uploads, descriptions, reorder, private draft and reload', async () => {
    let section = await editor();
    await upload(section, 1, images[0]);
    for (let i = 1; i < 3; i++) {
      await section.getByRole('button', { name: 'Add banner', exact: true }).click();
      await upload(section, i + 1, images[i]);
    }
    await section.getByLabel('Image description (accessibility only)', { exact: true }).nth(2).fill('Lighting banner QA');
    const destination = section.locator('input[name$="-href"]');
    await destination.first().fill('javascript:alert(1)');
    await section.locator('input[aria-invalid="true"]').waitFor();
    assert.equal(await destination.first().getAttribute('aria-invalid'), 'true');
    assert.equal(await section.getByRole('button', { name: 'Save to Draft', exact: true }).isDisabled(), true);
    assert.equal(await section.getByRole('button', { name: 'Publish', exact: true }).isDisabled(), true);
    const preview = section.locator('details').filter({ has: page.locator('summary', { hasText: /^Preview banner carousel$/ }) });
    await preview.locator('summary').click();
    assert.equal(await preview.getByRole('link').count(), 0, 'Invalid draft URLs must not become preview links');
    await preview.locator('summary').click();
    await destination.first().fill('/products?banner=one');
    await destination.nth(2).fill('https://example.com/offers');
    await section.getByRole('button', { name: 'Move banner 3 up', exact: true }).click();
    await save(section);
    section = await editor();
    assert.equal(await section.locator('[data-banner-slide]').count(), 3);
    assert.equal(await section.getByLabel('Image description (accessibility only)', { exact: true }).nth(1).inputValue(), 'Lighting banner QA');
    assert.equal(await section.getByLabel('Destination link (optional)', { exact: true }).first().inputValue(), '/products?banner=one');
    assert.equal(await section.getByLabel('Destination link (optional)', { exact: true }).nth(1).inputValue(), 'https://example.com/offers');
    await goto('/');
    assert.equal(await page.locator('#storefront-future:visible .storefront-banner-slide').count(), 1, 'Draft images must stay private');
    section = await editor();
    await save(section, true);
    await goto('/');
    assert.equal(await page.locator('#storefront-future:visible .storefront-banner-slide').count(), 3);
  });
  const carousel = page.locator('#storefront-future:visible');
  async function active(number) {
    await page.waitForFunction(number => {
      const node = [...document.querySelectorAll('#storefront-future .storefront-banner-track')].find(node => node.clientWidth > 0);
      return node && Math.abs(node.scrollLeft - (number - 1) * node.clientWidth) < 2 && node.querySelector(`.storefront-banner-slide[aria-label="${number} of ${node.children.length}"]`)?.getAttribute('aria-hidden') === 'false';
    }, number);
  }
  await check('970:90 banners align with neighboring content without arrows, dots or extra space at eight widths in both themes', async () => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    for (const theme of ['light', 'dark']) for (const width of [320, 390, 768, 970, 1024, 1280, 1440, 1920]) {
      await page.setViewportSize({ width, height: 960 });
      await page.evaluate(theme => { document.documentElement.dataset.theme = theme; }, theme);
      await carousel.scrollIntoViewIfNeeded();
      const metrics = await carousel.evaluate(node => {
        const track = node.querySelector('.storefront-banner-track'), image = track.querySelector('img');
        const trackBounds = track.getBoundingClientRect();
        const bounds = node.getBoundingClientRect(), container = node.closest('main').querySelector('.storefront-warranty .storefront-wrap').getBoundingClientRect();
        return { left: bounds.left, right: bounds.right, width: bounds.width, height: bounds.height, paddingTop: parseFloat(getComputedStyle(node).paddingTop), paddingBottom: parseFloat(getComputedStyle(node).paddingBottom), containerLeft: container.left, containerRight: container.right, imageHeight: trackBounds.height, overflow: document.documentElement.scrollWidth > innerWidth + 1, fit: getComputedStyle(image).objectFit, controls: node.querySelectorAll('button, .storefront-banner-dots, .storefront-banner-arrow').length };
      });
      assert(metrics.left > 0 && metrics.width < width, 'Banner must keep the page gutters');
      assert(Math.abs(metrics.left - metrics.containerLeft) < 1 && Math.abs(metrics.right - metrics.containerRight) < 1, 'Banner edges must match the neighboring section container');
      assert.equal(metrics.overflow, false); assert.equal(metrics.fit, 'cover'); assert.equal(metrics.controls, 0);
      assert(Math.abs(metrics.imageHeight - metrics.width * 90 / 970) < 1, 'Image must preserve the leaderboard ratio');
      assert.equal(metrics.paddingTop, 24); assert.equal(metrics.paddingBottom, 24);
      assert(Math.abs(metrics.height - metrics.imageHeight - 48) < 1, 'Only the requested top/bottom padding may surround the image');
      await carousel.locator('.storefront-banner-track').focus();
      await page.keyboard.press('Home'); await active(1);
      await page.keyboard.press('ArrowLeft'); await active(3);
      await page.keyboard.press('ArrowRight'); await active(1);
      await page.keyboard.press('ArrowRight'); await active(2);
      await page.keyboard.press('End'); await active(3);
      assert.equal(await carousel.getByRole('img').count(), 1, 'Only the current slide is exposed');
      assert.equal(await carousel.locator('img').evaluateAll(nodes => nodes.every(node => node.complete && node.naturalWidth > 0)), true);
      await page.keyboard.press('Home'); await active(1);
      await page.keyboard.press('Tab');
      const link = carousel.getByRole('link');
      assert.equal(await link.count(), 1, 'Only the current banner link belongs in the tab order');
      assert.equal(await link.getAttribute('href'), '/products?banner=one');
      assert.equal(await link.evaluate(node => node.matches(':focus-visible') && getComputedStyle(node, '::after').borderTopWidth === '2px'), true, 'Banner link must show keyboard focus');
      if ([390, 970, 1440].includes(width)) await carousel.screenshot({ path: `${out}/carousel-${theme}-${width}.png` });
      if ([390, 1440].includes(width)) await page.screenshot({ path: `${out}/container-${theme}-${width}.png` });
    }
  });
  await check('Autoplay wraps every five seconds, pauses on mouse hold and resumes without following the link', async () => {
    await page.setViewportSize({ width: 1440, height: 960 });
    const track = carousel.locator('.storefront-banner-track');
    await track.focus(); await page.keyboard.press('End'); await active(3);
    await page.evaluate(() => document.activeElement.blur());
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await carousel.scrollIntoViewIfNeeded();
    await active(1);
    const box = await track.boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.waitForTimeout(5500); await active(1);
    await page.mouse.up();
    assert.equal(new URL(page.url()).pathname, '/', 'Releasing a hold must not follow its banner link');
    await active(2);
    assert.equal(await carousel.getByRole('link').getAttribute('href'), 'https://example.com/offers');
  });
  await check('Touch hold pauses and resumes; reduced motion, offscreen state and keyboard focus pause autoplay', async () => {
    await page.setViewportSize({ width: 390, height: 844 });
    const track = carousel.locator('.storefront-banner-track');
    await track.focus(); await page.keyboard.press('Home'); await active(1);
    await page.evaluate(() => document.activeElement.blur());
    await carousel.scrollIntoViewIfNeeded();
    const box = await track.boundingBox(), cdp = await context.newCDPSession(page);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: box.x + box.width / 2, y: box.y + box.height / 2 }] });
    await page.waitForTimeout(5500); await active(1);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    assert.equal(new URL(page.url()).pathname, '/');
    await active(2); await cdp.detach();
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.waitForTimeout(5500); await active(2);
    await track.focus(); await page.keyboard.press('Home'); await active(1);
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.waitForTimeout(5500); await active(1);
    await page.evaluate(() => { document.activeElement.blur(); window.scrollTo({ top: 0, behavior: 'instant' }); });
    await page.waitForTimeout(5500); await active(1);
    await carousel.scrollIntoViewIfNeeded(); await active(2);
    await page.emulateMedia({ reducedMotion: 'reduce' });
  });
  await check('Normal mouse clicks, touch taps and keyboard activation follow the saved internal destination', async () => {
    const track = carousel.locator('.storefront-banner-track');
    await track.focus(); await page.keyboard.press('Home'); await active(1);
    await carousel.getByRole('link').click(); await page.waitForURL('**/products?banner=one');
    await goto('/'); await carousel.scrollIntoViewIfNeeded();
    await track.focus(); await page.keyboard.press('Home'); await active(1);
    await page.keyboard.press('Tab'); await page.keyboard.press('Enter'); await page.waitForURL('**/products?banner=one');
    await goto('/'); await carousel.scrollIntoViewIfNeeded();
    const box = await track.boundingBox(), cdp = await context.newCDPSession(page);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: box.x + box.width / 2, y: box.y + box.height / 2 }] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await page.waitForURL('**/products?banner=one'); await cdp.detach();
    await goto('/'); await carousel.scrollIntoViewIfNeeded();
  });
  await check('Selected slide survives resize; mouse drag and reduced motion work', async () => {
    await carousel.locator('.storefront-banner-track').focus(); await page.keyboard.press('End'); await active(3);
    await page.setViewportSize({ width: 1440, height: 960 }); await active(3);
    await page.setViewportSize({ width: 390, height: 960 }); await active(3);
    await page.setViewportSize({ width: 1440, height: 960 }); await active(3);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const track = carousel.locator('.storefront-banner-track');
    await track.focus(); await page.keyboard.press('Home'); await active(1);
    await track.scrollIntoViewIfNeeded();
    const box = await track.boundingBox();
    await page.mouse.move(box.x + box.width * 0.85, box.y + box.height * 0.4);
    await page.mouse.down(); await page.mouse.move(box.x + box.width * 0.15, box.y + box.height * 0.4, { steps: 18 }); await page.mouse.up(); await active(2);
  });
  await check('Touch swipe selects the next banner on mobile', async () => {
    await page.setViewportSize({ width: 390, height: 844 });
    await carousel.locator('.storefront-banner-track').focus(); await page.keyboard.press('Home'); await active(1);
    await carousel.scrollIntoViewIfNeeded();
    const box = await carousel.locator('.storefront-banner-track').boundingBox(), cdp = await context.newCDPSession(page);
    const y = box.y + box.height * 0.3;
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 350, y }] });
    for (let x = 330; x >= 30; x -= 20) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y }] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await active(2); await cdp.detach();
  });
  await check('Twenty banners remain usable without showing navigation controls', async () => {
    const row = await db.homepageSegment.findUnique({ where: { id: 'future' } });
    const slides = Array.from({ length: 20 }, (_, i) => ({ ...row.draft.futureTheme.slides[i % 3], id: `maximum-${i}` }));
    const write = (revision, data) => context.request.post(new URL('/api/admin/homepage-segments', base).href, { headers: { origin: base.origin }, data: { id: 'future', revision, publish: true, data } });
    assert.equal((await write(row.revision, { ...row.draft, futureTheme: { ...row.draft.futureTheme, slides } })).status(), 200);
    await goto('/'); await carousel.scrollIntoViewIfNeeded();
    assert.equal(await carousel.locator('.storefront-banner-slide').count(), 20);
    await carousel.locator('.storefront-banner-track').focus(); await page.keyboard.press('End'); await active(20);
    assert.equal(await carousel.getByRole('button').count(), 0);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    await carousel.screenshot({ path: `${out}/carousel-20-mobile.png` });
    assert.equal((await write(row.revision + 1, row.draft)).status(), 200);
  });
  await check('Upload error, empty-slot omission, deletion, single image and explicit clearing', async () => {
    let section = await editor();
    await section.getByLabel('Upload Banner 1 image', { exact: true }).setInputFiles({ name: 'invalid.txt', mimeType: 'text/plain', buffer: Buffer.from('invalid') });
    await section.getByRole('alert').filter({ hasText: 'Choose a JPEG' }).waitFor();
    await section.getByRole('button', { name: 'Add banner', exact: true }).click();
    await section.getByLabel('Image description (accessibility only)', { exact: true }).first().fill('Updated banner QA');
    await save(section, true);
    assert.equal((await db.homepageSegment.findUnique({ where: { id: 'future' } })).published.futureTheme.slides.length, 3);
    for (let i = 0; i < 3; i++) await section.getByRole('button', { name: 'Delete banner', exact: true }).last().click();
    await section.getByLabel('Destination link (optional)', { exact: true }).fill('');
    await save(section, true); await goto('/');
    assert.equal(await carousel.locator('.storefront-banner-slide').count(), 1);
    assert.equal(await carousel.getByRole('button').count(), 0);
    assert.equal(await carousel.getByRole('link').count(), 0, 'Clearing a destination must remove its public link');
    section = await editor(); await section.getByRole('button', { name: 'Delete banner', exact: true }).click();
    await save(section, true); await goto('/');
    assert.equal(await carousel.count(), 0, 'Clearing slides must not restore the legacy image');
  });
  await check('Additional carousel saves, publishes and hides independently', async () => {
    await editor();
    await page.getByRole('button', { name: 'Add carousel', exact: true }).click();
    const extra = page.locator('[data-home-banner]').last();
    await extra.getByRole('button', { name: 'Add banner', exact: true }).click(); await upload(extra, 1, images[1]);
    await extra.getByLabel('Destination link (optional)', { exact: true }).fill('/contact');
    await save(extra); await page.reload();
    await page.getByRole('heading', { name: 'Homepage Manager', exact: true }).waitFor();
    assert.equal(await extra.locator('[data-banner-slide]').count(), 1);
    assert.equal(await extra.getByLabel('Destination link (optional)', { exact: true }).inputValue(), '/contact');
    await save(extra, true); const id = await extra.getAttribute('data-home-banner');
    await goto('/'); assert.equal(await page.locator(`#${id}:visible`).count(), 1);
    assert.equal(await page.locator(`#${id}:visible`).getByRole('link').getAttribute('href'), '/contact');
    await editor();
    const down = extra.getByRole('button', { name: 'Move Banner carousel 2 down', exact: true });
    while (!await down.isDisabled()) await down.click();
    const order = page.locator('details').filter({ has: page.locator('summary strong', { hasText: /^Section order$/ }) });
    await order.locator('summary').click(); await save(order, true);
    await goto('/'); assert.equal(await page.locator('main#main-content:visible > :last-child').getAttribute('id'), id, 'Saved order must change DOM reading order');
    await editor();
    for (const width of [390, 1440]) {
      await page.setViewportSize({ width, height: 960 });
      await extra.scrollIntoViewIfNeeded();
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
      await extra.screenshot({ path: `${out}/admin-carousel-${width}.png` });
    }
    await extra.getByRole('checkbox').uncheck(); await save(extra, true);
    await goto('/'); assert.equal(await page.locator(`#${id}:visible`).count(), 0);
  });
  await check('Server rejects stale drafts, unsafe data, missing origin and anonymous writes', async () => {
    const row = await db.homepageSegment.findUnique({ where: { id: 'future' } });
    const payload = { id: 'future', revision: row.revision - 1, publish: false, data: row.draft };
    const request = (data, origin = base.origin) => context.request.post(new URL('/api/admin/homepage-segments', base).href, { headers: origin ? { origin } : {}, data });
    assert.equal((await request(payload)).status(), 409);
    assert.equal((await request({ ...payload, revision: row.revision, data: { futureTheme: { slides: [{ id: 'unsafe', image: 'https://external.invalid/image.webp', alt: '' }] } } })).status(), 422);
    assert.equal((await request({ ...payload, revision: row.revision, data: { futureTheme: { slides: [{ id: 'unsafe-link', image: '/images/residential-concept.webp', alt: '', href: 'javascript:alert(1)' }] } } })).status(), 422);
    assert.equal((await request(payload, 'http://untrusted.invalid')).status(), 403);
    assert.equal((await request(payload, '')).status(), 403);
    const anonymous = await browser.newContext();
    assert.equal((await anonymous.request.post(new URL('/api/admin/homepage-segments', base).href, { headers: { origin: base.origin }, data: payload })).status(), 401);
    await anonymous.close();
  });
  await check('Carousel limit preserves conflict recovery and permits edits to saved carousels', async () => {
    const post = data => context.request.post(new URL('/api/admin/homepage-segments', base).href, { headers: { origin: base.origin }, data });
    const data = { banner: { slides: [], visible: false } };
    const count = await db.homepageSegment.count({ where: { id: { startsWith: 'banner-' } } });
    for (let i = count; i < 20; i++) assert.equal((await post({ id: `banner-limit-${i}`, revision: 0, publish: false, data })).status(), 200);
    assert.equal((await post({ id: 'banner-over-limit', revision: 0, publish: false, data })).status(), 422);
    assert.equal((await post({ id: 'banner-limit-19', revision: 0, publish: false, data })).status(), 409);
    assert.equal((await post({ id: 'banner-limit-19', revision: 1, publish: false, data })).status(), 200);
  });
  assert.deepEqual(errors, [], 'Browser runtime / hydration errors');
  // Deliberate API rejection checks use APIRequestContext, so page response errors remain unexpected.
  assert.deepEqual(networkErrors, [], 'Unexpected same-origin network failures');
  await writeFile(`${out}/results.json`, JSON.stringify({ checks, errors, networkErrors, interceptedApis: false, isolatedSchema: true }, null, 2));
  console.log(JSON.stringify({ passed: checks.length, browserErrors: errors.length, networkErrors: networkErrors.length }));
} finally {
  if (admin) await db.user.update({ where: { id: admin.id }, data: { disabledAt: new Date() } });
  await browser.close(); await db.$disconnect();
}
