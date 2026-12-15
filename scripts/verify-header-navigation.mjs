import assert from "node:assert/strict";
import { chromium } from "playwright-core";

const target = new URL(process.env.AIA_TEST_BASE ?? "http://127.0.0.1:3000");
assert.ok(target.protocol === "http:" && ["127.0.0.1", "localhost"].includes(target.hostname),
  "Use an isolated local storefront.");
const base = target.origin;
const browser = await chromium.launch({ executablePath: process.env.AIA_TEST_CHROME });
async function check(width) {
  const page = await browser.newPage({ viewport: { width, height: 900 }, reducedMotion: "reduce" });
  if (process.env.AIA_TEST_CLIENT_IP_HEADER) {
    // Keep fixture traffic independent of the rate limit used by other browser checks.
    await page.setExtraHTTPHeaders({ [process.env.AIA_TEST_CLIENT_IP_HEADER]: `192.0.2.${width % 251 + 1}` });
  }
  const pageErrors = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  page.on("console", (message) => {
    if (/Encountered two children with the same key|parent element with invalid "position"/.test(message.text())) {
      pageErrors.push(message.text());
    }
  });
  await page.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.origin === base) return route.continue();
    if (url.href === "https://www.youtube.com/iframe_api") {
      return route.fulfill({ contentType: "text/javascript", body: `
        window.YT = { Player: class {
          constructor(iframe, { events }) {
            this.iframe = iframe;
            queueMicrotask(() => events.onReady({ target: this }));
          }
          mute() {}
          playVideo() {}
          getPlayerState() { return 1; }
          destroy() { this.iframe.remove(); }
        } };
      ` });
    }
    if (url.origin === "https://www.youtube-nocookie.com" && url.pathname.startsWith("/embed/")) {
      return route.fulfill({ contentType: "text/html", body: "<!doctype html><title>Hero test frame</title>" });
    }
    return route.abort();
  });
  const header = page.locator(".storefront-header:visible");
  const footer = page.locator(".storefront-footer:visible");
  const search = header.getByRole("button", { name: "Search products", exact: true });
  const field = header.getByRole("searchbox", { name: "Search products" });
  async function storefront(route) {
    await page.waitForURL(base + route);
    await header.waitFor();
    assert.equal(await header.count(), 1);
    assert.equal(await footer.count(), 1);
    const catalogLinks = footer.getByRole("navigation", { name: "Lighting and catalogs" }).getByRole("link");
    const categories = await catalogLinks.evaluateAll(links => links.map(link => ({
      name: link.getAttribute("aria-label"),
      title: link.title,
      text: link.textContent.trim(),
      icon: !!link.querySelector("svg[aria-hidden=true]"),
      width: link.getBoundingClientRect().width,
    })));
    assert.ok(categories.length);
    for (const { name, title, text, icon, width } of categories) {
      assert.ok(name && name === title && text === "" && icon && width >= 44);
    }
    assert.equal(await search.count(), 1);
    const actionGroup = header.locator(".storefront-nav-actions");
    await actionGroup.getByRole("button", { name: "Open menu" }).waitFor({ state: width < 1024 ? "visible" : "hidden" });
    await actionGroup.getByRole("button", { name: /switch to (dark|light) mode/i }).waitFor({ state: width < 1024 ? "hidden" : "visible" });
    assert.equal(await field.count(), 0);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true);
    for (const { width, height } of await actionGroup.locator("button:visible, a:visible").evaluateAll(
      items => items.map(item => item.getBoundingClientRect().toJSON()))) {
      assert.ok(width >= 44 && height >= 44);
    }
  }

  if (process.env.AIA_TEST_REQUIRE_CONNECTED === "true") {
    const session = await page.request.get(base + "/api/auth/get-session");
    assert.equal(session.status(), 200, "Use a business-enabled storefront to exercise the connected header.");
  }
  await page.goto(base + "/login");
  assert.equal(await header.count(), 0);
  await page.locator(".auth-top a").click();
  await storefront("/");
  const hero = page.locator(".storefront-hero");
  const media = hero.locator(".storefront-hero-media");
  const image = media.locator(".storefront-hero-backdrop img");
  await image.waitFor();
  const heroBox = await hero.boundingBox();
  assert.equal(heroBox.width, width);
  assert.ok(heroBox.y + heroBox.height >= 899);
  assert.deepEqual(await media.boundingBox(), heroBox);
  assert.deepEqual(await image.boundingBox(), heroBox);
  const action = hero.locator(".storefront-hero-actions a").first();
  if (await action.count()) await action.click({ trial: true });
  const videoToggle = hero.getByRole("button", { name: /play video|stop video/i });
  if (process.env.AIA_TEST_REQUIRE_HERO_VIDEO === "true") await videoToggle.waitFor();
  if (await videoToggle.count()) {
    if (await videoToggle.textContent().then(text => /play video/i.test(text))) await videoToggle.click();
    const player = hero.locator(".storefront-hero-player[data-ready=true]");
    await player.waitFor();
    const iframe = player.locator("iframe");
    const canvas = await player.boundingBox();
    assert.deepEqual(canvas, await hero.boundingBox());
    const frame = await iframe.boundingBox();
    assert.ok(frame.width >= canvas.width - 1 && frame.height >= canvas.height - 1);
    assert.ok(Math.abs(frame.width / frame.height - 16 / 9) < 0.002);
    assert.ok(Math.abs(frame.x + frame.width / 2 - canvas.x - canvas.width / 2) < 1);
    assert.ok(Math.abs(frame.y + frame.height / 2 - canvas.y - canvas.height / 2) < 1);
    assert.equal(await player.getAttribute("aria-hidden"), "true");
    assert.equal(await player.evaluate(node => getComputedStyle(node).pointerEvents), "none");
    const scrim = hero.locator(".storefront-hero-scrim");
    if (await scrim.count()) assert.equal(await scrim.evaluate(node => getComputedStyle(node).pointerEvents), "none");
    const embed = new URL(await iframe.getAttribute("src"));
    assert.equal(embed.origin, "https://www.youtube-nocookie.com");
    assert.equal(embed.searchParams.get("playlist"), embed.pathname.split("/").at(-1));
    assert.equal(embed.searchParams.get("controls"), "0");
    await hero.getByRole("button", { name: "Stop video", exact: true }).click();
    await iframe.waitFor({ state: "detached" });
    assert.equal(await image.isVisible(), true);
  }
  await search.click();
  await field.waitFor();
  assert.equal(await search.count(), 1);
  assert.equal(await field.evaluate((input) => document.activeElement === input), true);
  await page.keyboard.press("Escape");
  assert.equal(await search.evaluate((button) => document.activeElement === button), true);
  await search.click();
  await field.fill("sensor & light");
  await field.press("Enter");
  await page.waitForURL((url) => url.pathname === "/products" && url.searchParams.get("q") === "sensor & light");
  await field.waitFor({ state: "hidden" });
  await header.getByRole("link", { name: /quotation cart/i }).click();
  await storefront("/cart");
  const drawer = header.getByRole("dialog");
  if (width < 1024) {
    await header.getByRole("button", { name: "Open menu" }).click();
    const closeButton = drawer.getByRole("button", { name: "Close menu" });
    assert.equal(await closeButton.evaluate(button => button === document.activeElement), true);
  }
  const navigation = header.getByRole("navigation", { name: width < 1024 ? "Mobile navigation" : "Primary navigation" });
  const info = navigation.locator(".storefront-info-disclosure > button");
  const product = navigation.getByRole("button", { name: "Product", exact: true });
  await product.click();
  assert.equal(await product.getAttribute("aria-expanded"), "true");
  if (width >= 1024) {
    await info.hover();
    assert.equal(await info.getAttribute("aria-expanded"), "false");
  }
  await info.click();
  assert.equal(await product.getAttribute("aria-expanded"), "false");
  assert.equal(await navigation.locator('button[aria-expanded="true"]').count(), 1);
  assert.equal(await navigation.locator(".storefront-info-groups > div:visible").count(), 2);
  for (const slug of ["about", "our-team", "certificate", "terms", "privacy", "return-policy"]) {
    await navigation.locator(`a[href="/info/${slug}"]`).waitFor();
  }
  await info.press("Escape");
  assert.equal(await info.getAttribute("aria-expanded"), "false");
  assert.equal(await info.evaluate(button => button === document.activeElement), true);
  await info.click();
  await navigation.locator('a[href="/info"]').click();
  await storefront("/info");
  await drawer.waitFor({ state: "hidden" });
  assert.equal(await page.locator(".info-directory a:visible").count(), 6);
  assert.equal(await page.locator(".info-directory-group:visible").count(), 2);
  assert.equal(await page.locator("html").getAttribute("lang"), "en");
  assert.equal(await page.locator(".info-language").count(), 0);
  await footer.locator('a[href="/terms"]').click();
  await storefront("/info/terms");
  if (width < 1024) await header.getByRole("button", { name: "Open menu" }).click();
  assert.equal(await info.getAttribute("data-active"), "true");
  if (width < 1024) {
    await page.keyboard.press("Escape");
    await drawer.waitFor({ state: "hidden" });
  }
  const jump = page.locator(".info-jump:visible a").first();
  if (await jump.count()) {
    const fragment = await jump.getAttribute("href");
    await jump.click();
    await page.waitForURL(base + "/info/terms" + fragment);
    await page.locator(`.info-section${fragment}:target`).waitFor();
  }
  await footer.locator('a[href="/return-policy"]').click();
  await storefront("/info/return-policy");
  await header.getByRole("link", { name: "Sign in or create an account", exact: true }).click();
  await page.waitForURL(base + "/login");
  await page.locator(".auth-top a").click();
  await storefront("/");
  await page.goto(base + "/does-not-exist");
  await storefront("/does-not-exist");
  assert.deepEqual(pageErrors, []);
  await page.close();
  console.log(`${width}px passed`);
}
try {
  for (const width of [320, 390, 768, 1024, 1440]) await check(width);
} finally {
  await browser.close();
}
