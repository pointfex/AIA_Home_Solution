import assert from "node:assert/strict";
import { chromium } from "playwright-core";

const target = new URL(process.env.AIA_TEST_BASE ?? "http://127.0.0.1:3000");
assert.ok(target.protocol === "http:" && ["127.0.0.1", "localhost"].includes(target.hostname),
  "Use an isolated local storefront.");
const base = target.origin;
const browser = await chromium.launch({ executablePath: process.env.AIA_TEST_CHROME });
async function check(width) {
  const page = await browser.newPage({ viewport: { width, height: 900 } });
  const pageErrors = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  page.on("console", (message) => {
    if (/Encountered two children with the same key|parent element with invalid "position"/.test(message.text())) {
      pageErrors.push(message.text());
    }
  });
  await page.route("**/*", (route) => route.request().url().startsWith(base) ? route.continue() : route.abort());
  const header = page.locator(".storefront-header");
  const footer = page.locator(".storefront-footer");
  const search = header.getByRole("button", { name: "Search products", exact: true });
  const field = header.getByRole("searchbox", { name: "Search products" });
  async function storefront(route) {
    await page.waitForURL(base + route);
    await header.waitFor();
    assert.equal(await header.count(), 1);
    assert.equal(await footer.count(), 1);
    assert.equal(await search.count(), 1);
    assert.equal(await header.locator(".storefront-nav-actions button:visible svg").count(), width < 1024 ? 3 : 2);
    assert.equal(await field.count(), 0);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true);
  }

  if (process.env.AIA_TEST_REQUIRE_CONNECTED === "true") {
    const session = await page.request.get(base + "/api/auth/get-session");
    assert.equal(session.status(), 200, "Use a business-enabled storefront to exercise the connected header.");
  }
  await page.goto(base + "/en/login");
  assert.equal(await header.count(), 0);
  await page.locator(".auth-top a").click();
  await storefront("/en");
  await search.click();
  await field.waitFor();
  assert.equal(await search.count(), 1);
  assert.equal(await field.evaluate((input) => document.activeElement === input), true);
  await page.keyboard.press("Escape");
  assert.equal(await search.evaluate((button) => document.activeElement === button), true);
  await search.click();
  await field.fill("sensor & light");
  await field.press("Enter");
  await page.waitForURL((url) => url.pathname === "/en/products" && url.searchParams.get("q") === "sensor & light");
  await field.waitFor({ state: "hidden" });
  await header.getByRole("link", { name: /quotation cart/i }).click();
  await storefront("/en/cart");
  await footer.getByRole("link", { name: "Terms & Conditions" }).click();
  await storefront("/en/terms");
  await footer.getByRole("link", { name: "Return Policy" }).click();
  await storefront("/en/return-policy");
  await header.getByRole("link", { name: "Account", exact: true }).click();
  await page.waitForURL(base + "/en/login");
  await page.locator(".auth-top a").click();
  await storefront("/en");
  await page.goto(base + "/en/does-not-exist");
  await storefront("/en/does-not-exist");
  assert.deepEqual(pageErrors, []);
  await page.close();
  console.log(`${width}px passed`);
}
try {
  for (const width of [320, 375, 1024, 1440]) await check(width);
} finally {
  await browser.close();
}
