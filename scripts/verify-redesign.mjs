import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { PrismaClient } from "@prisma/client";
import { hashPassword } from "better-auth/crypto";
import { chromium } from "playwright-core";
import { catalogTaxonomy } from "../lib/catalog-taxonomy.ts";
import { documentStamp, emptyQuotation, renderQuotation, renderSalesDocument } from "../lib/business/documents.ts";
import { emptyMemo } from "../lib/business/sales.ts";
import { authenticatorCode } from "../lib/business/totp.ts";
import { workspaceModules } from "../lib/business/modules.ts";

const target = new URL(process.env.AIA_TEST_BASE);
const database = new URL(process.env.DATABASE_URL);
assert.equal(target.protocol, "http:");
assert.equal(target.hostname, "127.0.0.1");
assert.equal(database.hostname, "127.0.0.1");
assert.match(database.pathname, /^\/aia_(baseline|final)(?:_recheck[0-9]*)?$/);
assert.equal(database.username, "redesign");
assert.equal(process.env.AIA_REDESIGN_TEST_ONLY, "true");

const output = process.env.AIA_TEST_EVIDENCE;
assert(output && output.startsWith("/tmp/aia-redesign."));
await mkdir(output, { recursive: true });
const db = new PrismaClient();
const browser = await chromium.launch({ executablePath: process.env.AIA_TEST_CHROME });
const base = target.origin;
const comparingBaseline = database.pathname.includes("baseline");
const synthetic = randomUUID().slice(0, 8);
const password = `Test-only-${randomUUID()}!`;
const email = (name) => `${synthetic}-${name}@example.invalid`;
const localized = (en) => ({ en, bn: "" });
const productName = "QA pendant lamp";
const productSlug = "qa-pendant-lamp";
const price = "98371.67";
const stock = "89173";
const poster = "/images/residential-concept.webp";
const video = "dQw4w9WgXcQ"; // The public provider is intercepted by this fixture.
const results = [];
const requests = new Map();

async function check(id, title, run) {
  try {
    await run();
    results.push({ id, title, result: "PASS" });
    console.log("PASS", id, title);
  } catch (error) {
    results.push({ id, title, result: "FAIL", error: String(error.message) });
    console.error("FAIL", id, title, error.message);
  }
}

async function call(path, { method, input, cookie, status = 200, origin = base, client = "qa-core" } = {}) {
  const address = createHash("sha256").update(client).digest()[0];
  const headers = { Origin: origin, "x-aia-fixture-client": `192.0.2.${address}` };
  if (cookie) headers.Cookie = cookie;
  if (input !== undefined && !(input instanceof FormData)) headers["Content-Type"] = "application/json";
  const response = await fetch(base + path, {
    method: method ?? (input === undefined ? "GET" : "POST"),
    headers,
    body: input === undefined || input instanceof FormData ? input : JSON.stringify(input),
    redirect: "manual",
  });
  const data = await response.json();
  assert.equal(response.status, status, `${path} returned ${response.status} (${data?.error ?? "response received"})`);
  return { data, cookie: response.headers.getSetCookie().map((value) => value.split(";")[0]).join("; ") };
}

async function signIn(identifier, client) {
  return (await call("/api/auth/sign-in/email", { input: { email: identifier, password }, client })).cookie;
}

async function account(role, name, phone) {
  const user = await db.user.create({
    data: {
      email: email(name), emailVerified: true, displayName: `QA ${name}`, phone,
      isProtectedRoot: role === "SUPER_ADMIN",
      roles: { create: { role: { create: { name: `qa-${synthetic}-${name}`, kind: role } } } },
    },
  });
  await db.account.create({
    data: { userId: user.id, accountId: user.id, providerId: "credential", password: await hashPassword(password) },
  });
  return user;
}

const homeBody = { copy: {}, hiddenSections: [], homepage: { heroYoutubeUrl: `https://www.youtube.com/watch?v=${video}` } };
let admin, staff, customer, other, home, product, job;
const cookies = {};
async function publishHome(body) {
  const draft = { slug: "home", kind: "PAGE", revision: home?.revision ?? 0, title: localized("QA Home"), body: { en: body }, seo: { en: { title: "", description: "" } } };
  const saved = (await call("/api/admin/content", {
    method: home ? "PUT" : "POST", input: { ...draft, ...(home ? { id: home.id } : {}) }, cookie: cookies.admin,
  })).data;
  home = (await call(`/api/admin/content/${saved.id}/publish`, { input: { revision: saved.revision }, cookie: cookies.admin })).data;
}

function codeFromUri(uri) {
  const encoded = new URL(uri).searchParams.get("secret");
  assert(encoded);
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  const bits = [...encoded.toUpperCase().replace(/=+$/, "")].map((char) =>
    alphabet.indexOf(char).toString(2).padStart(5, "0"),
  ).join("");
  const secret = Buffer.from(bits.match(/.{8}/g).map((byte) => parseInt(byte, 2)));
  return () => authenticatorCode(secret);
}

const playerScript = `window.YT={Player:class {
  constructor(iframe,{events}){this.frame=iframe;queueMicrotask(()=>events.onReady({target:this}));}
  mute(){window.mockMuted=true;}
  playVideo(){window.mockPlayed=true;}
  getPlayerState(){return 1;}
  destroy(){this.frame.remove();}
}};`;

async function openContext({ width = 1440, height = 900, reducedMotion = "reduce", colorScheme = "light", cookie, player = "blocked", touch = false } = {}) {
  const context = await browser.newContext({ viewport: { width, height }, reducedMotion, colorScheme, hasTouch: touch });
  if (colorScheme === "dark") await context.addInitScript(() => localStorage.setItem("aia-theme", "dark"));
  if (cookie) {
    await context.addCookies(cookie.split("; ").map((part) => {
      const equals = part.indexOf("=");
      return { name: part.slice(0, equals), value: part.slice(equals + 1), url: base };
    }));
  }
  await context.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.origin === base) return route.continue();
    if (url.href === "https://www.youtube.com/iframe_api" && player === "ready") {
      return route.fulfill({ contentType: "text/javascript", body: playerScript });
    }
    if (url.origin === "https://www.youtube-nocookie.com" && player === "ready") {
      return route.fulfill({ contentType: "text/html", body: "<title>QA YouTube fixture</title>" });
    }
    return route.abort();
  });
  return context;
}

async function visit(page, path) {
  const response = await page.goto(base + path, { waitUntil: "domcontentloaded" });
  await page.locator("main:visible").first().waitFor();
  return response;
}

async function capture(page, filename, fullPage = false) {
  await page.locator(".aia-preloader").waitFor({ state: "hidden" });
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: join(output, filename + ".png"), fullPage, animations: "disabled", timeout: 12000 });
}

const quotePayload = (kind, items = []) => ({
  idempotencyKey: randomUUID(), kind, items, name: "QA synthetic guest", email: "", phone: "+12025550119",
  address: "", requirements: "Synthetic inquiry, do not contact", preferredCommunication: "phone", consent: true,
});

try {
  [admin, staff, customer, other] = await Promise.all([
    account("ADMIN", "admin", "+12025550110"), account("STAFF", "staff", "+12025550111"),
    account("CUSTOMER", "customer", "+12025550112"), account("CUSTOMER", "other", "+12025550113"),
  ]);
  for (const [name, user] of Object.entries({ admin, staff, customer, other })) cookies[name] = await signIn(user.email, `qa-${name}`);
  for (const [index, domain] of catalogTaxonomy.entries()) {
    const root = await db.category.create({
      data: { slug: domain.id, sortOrder: index, status: "PUBLISHED", translations: { create: { locale: "en", name: domain.name, description: "" } } },
    });
    if (domain.id !== "lighting") continue;
    const child = await db.category.create({
      data: { slug: "pendant-light", parentId: root.id, status: "PUBLISHED", translations: { create: { locale: "en", name: "Pendant Light", description: "" } } },
    });
    const editorial = {
      slug: productSlug, category: child.slug, name: localized(productName), description: localized("Synthetic catalogue item."),
      illustration: "halo", images: [{ src: poster, alt: localized("Fixture interior"), kind: "concept" }], specifications: [],
      status: "published", contentKind: "verified-product", availabilityStatus: "in-stock", collections: ["featured"],
    };
    product = await db.product.create({
      data: {
        slug: productSlug, sku: "QA-983", categoryId: child.id, status: "PUBLISHED", contentKind: "verified-product",
        publicData: editorial, draft: editorial, privatePrice: { create: { unitPrice: price } }, inventory: { create: { quantity: stock } },
        translations: { create: { locale: "en", name: productName, description: "Synthetic catalogue item.", specifications: [] } },
      },
    });
    const service = {
      slug: "qa-lighting-design", name: localized("QA lighting design"), description: localized("Synthetic service."),
      scope: [localized("Design consultation")], areas: ["lighting"], image: { src: poster, alt: localized("Fixture interior"), kind: "concept" }, status: "published",
    };
    await db.service.create({ data: { slug: service.slug, categoryId: root.id, status: "PUBLISHED", publicData: service, bookingConfiguration: {} } });
  }
  job = { slug: "qa-architect", title: localized("QA architect"), team: localized("QA team"), location: localized("QA location"),
    description: localized("Synthetic job listing."), responsibilities: [localized("Review mock plans")], requirements: [localized("Synthetic requirement")],
    status: "published", applicationsOpen: true };
  await db.contentEntry.create({
    data: { slug: job.slug, kind: "CAREER", status: "PUBLISHED", translations: { create: { locale: "en", title: job.title.en, body: { job }, seo: {} } } },
  });
  await publishHome(homeBody);

  await check("CAT-02", "Default public response and product HTML omit private price", async () => {
    const { data } = await call("/api/catalog");
    assert.equal(data.showPublicPrice, false);
    assert.equal(data.products.find(({ slug }) => slug === productSlug)?.publicPrice, undefined);
    const html = await (await fetch(base + "/products")).text();
    assert(html.includes(productName));
    assert(!html.includes(price));
    assert.equal((await db.privateProductPrice.findUnique({ where: { productId: product.id } })).unitPrice.toString(), price);
  });
  await check("CAT-03", "Availability is public without warehouse quantity", async () => {
    const { data } = await call("/api/catalog");
    assert.equal(data.products.find(({ slug }) => slug === productSlug)?.availabilityStatus, "in-stock");
    assert(!JSON.stringify(data).includes(stock));
    assert(!(await (await fetch(base + "/products")).text()).includes(`"${stock}"`));
  });
  await check("HOME-01", "Reduced motion retains poster; mocked YouTube autoplays muted, and Stop restores the poster", async () => {
    for (const reducedMotion of ["reduce", "no-preference"]) {
      const context = await openContext({ reducedMotion, player: "ready" });
      try {
        const page = await context.newPage();
        await visit(page, "/");
        const hero = page.locator(".storefront-hero");
        await hero.locator(".storefront-hero-backdrop img").waitFor();
        if (reducedMotion === "reduce") {
          await hero.getByRole("button", { name: "Play video" }).waitFor();
          assert.equal(await hero.locator("iframe").count(), 0);
        } else {
          const frame = hero.locator("iframe");
          await frame.waitFor();
          await page.waitForFunction(() => window.mockPlayed && window.mockMuted);
          const embed = new URL(await frame.getAttribute("src"));
          assert.equal(embed.pathname, `/embed/${video}`);
          for (const key of ["autoplay", "playsinline", "mute"]) assert.equal(embed.searchParams.get(key), "1");
          await hero.getByRole("button", { name: "Stop video" }).click();
          await frame.waitFor({ state: "detached" });
        }
      } finally { await context.close(); }
    }
    const blocked = await openContext({ reducedMotion: "no-preference" });
    try {
      const page = await blocked.newPage();
      await visit(page, "/");
      await page.getByRole("button", { name: "Play video" }).waitFor({ timeout: 16000 });
      assert.equal(await page.locator(".storefront-hero-player iframe").count(), 0);
      assert(await page.locator(".storefront-hero-backdrop img").isVisible());
    } finally { await blocked.close(); }
  });
  await check("HOME-02", "Homepage edit publishes and clears the old cache", async () => {
    const headline = "QA published homepage";
    await publishHome({ ...homeBody, homepage: { ...homeBody.homepage, headline } });
    assert((await (await fetch(base + "/")).text()).includes(headline));
    await publishHome(homeBody);
    const context = await openContext();
    try {
      const page = await context.newPage();
      await visit(page, "/");
      const ids = await page.locator("main > section[aria-labelledby]").evaluateAll((sections) => sections.map((section) => section.getAttribute("aria-labelledby")));
      const required = ["storefront-hero-title", "storefront-catalogs-title", "storefront-spaces-title", "storefront-warranty-title",
        "storefront-future-title", "storefront-certificates-title", "storefront-partners-title", "storefront-reviews-title"];
      assert.deepEqual(ids.filter((id) => required.includes(id)), required);
      assert.equal(await page.locator(".storefront-after-footer a").count(), catalogTaxonomy.length);
      await page.locator(".storefront-reviews").getByText("No verified customer reviews are currently published.", { exact: true }).waitFor();
    } finally { await context.close(); }
  });
  await check("NAV-02/NAV-03/A11Y-01", "Desktop and touch drawer disclose direct CMS children and restore focus", async () => {
    for (const width of [390, 1024, 1440]) {
      const context = await openContext({ width, touch: width === 390 });
      try {
        const page = await context.newPage();
        await visit(page, "/");
        const nav = page.getByRole("navigation", { name: width === 390 ? "Mobile navigation" : "Primary navigation", exact: true });
        const header = page.locator(".storefront-header");
        await header.locator(".brand-artwork img:visible").waitFor();
        assert.equal(await header.getByText(/login \/ register|smart home & lighting solutions/i).count(), 0);
        if (width === 390) {
          await header.getByRole("button", { name: "Open menu" }).click();
          if (!comparingBaseline) assert(await page.getByRole("button", { name: "Switch to dark mode" }).isVisible());
        }
        const productMenu = nav.getByRole("button", { name: comparingBaseline ? "Products" : "Product", exact: true });
        await productMenu.focus();
        await page.keyboard.press("Enter");
        assert.equal(await productMenu.getAttribute("aria-expanded"), "true");
        const lighting = nav.locator("summary").filter({ has: page.locator("svg") }).first();
        assert.equal(await lighting.getAttribute("aria-label"), "Subcategories for Lighting");
        await lighting.focus();
        await page.keyboard.press("Enter");
        assert(await nav.getByRole("link", { name: "Pendant Light", exact: true }).isVisible());
        await nav.getByRole("link", { name: "Pendant Light", exact: true }).focus();
        await page.keyboard.press("Escape");
        assert.equal(await productMenu.getAttribute("aria-expanded"), "false");
        assert(await productMenu.evaluate((element) => element === document.activeElement));
        if (width === 390) {
          await page.keyboard.press("Escape");
          await header.getByRole("dialog").waitFor({ state: "hidden" });
        }
        const search = header.getByRole("button", { name: "Search products", exact: true });
        await search.click();
        const input = header.getByRole("searchbox", { name: "Search products" });
        await input.fill("pendant");
        await input.press("Enter");
        await page.waitForURL((url) => url.pathname === "/products" && url.searchParams.get("q") === "pendant");
        await page.getByRole("heading", { name: productName, exact: true }).waitFor();
        await page.goBack();
        await page.waitForURL(base + "/");
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true);
      } finally { await context.close(); }
    }
  });
  await check("ROLE-01", "Anonymous, Staff and Customer permissions are enforced at the API", async () => {
    await call("/api/admin/products", { status: 401 });
    await call("/api/admin/products", { cookie: cookies.customer, status: 403 });
    for (const endpoint of ["products", "users", "content", "inventory"]) {
      await call(`/api/admin/${endpoint}`, { cookie: cookies.staff, status: 403 });
    }
    await call("/api/admin/requests", { cookie: cookies.staff });
    await call("/api/admin/requests", { cookie: cookies.staff, method: "PATCH", input: {}, status: 403 });
  });
  await check("ROLE-01", "Live TOTP and server-side protection for Admin and Super Admin", async () => {
    const root = await account("SUPER_ADMIN", "root", "+12025550115");
    const peer = await account("ADMIN", "peer", "+12025550116");
    async function enroll(cookie) {
      const enabled = await call("/api/auth/two-factor/enable", { input: { password }, cookie });
      const code = codeFromUri(enabled.data.totpURI);
      const verified = await call("/api/auth/two-factor/verify-totp", {
        input: { code: code() }, cookie: enabled.cookie || cookie,
      });
      return { cookie: verified.cookie || enabled.cookie || cookie, code };
    }
    const unauthenticatedRoot = await signIn(root.email, "qa-root");
    await call("/api/admin/me", { cookie: unauthenticatedRoot, status: 401 });
    const rootMfa = await enroll(unauthenticatedRoot);
    const adminMfa = await enroll(cookies.admin);
    cookies.admin = adminMfa.cookie;
    await call("/api/admin/me", { cookie: rootMfa.cookie });
    for (const [actor, subject] of [[rootMfa, root], [adminMfa, root], [adminMfa, peer]]) {
      const { data } = await call("/api/admin/users", {
        method: "PATCH", input: { userId: subject.id, role: "STAFF", active: false, mfaCode: actor.code() },
        cookie: actor.cookie, status: 403,
      });
      assert.equal(data.error, "USER_CHANGE_FORBIDDEN");
    }
    await call("/api/admin/users", {
      method: "PATCH", input: { userId: staff.id, status: "suspended", mfaCode: adminMfa.code() }, cookie: adminMfa.cookie,
    });
    await call("/api/admin/requests", { cookie: cookies.staff, status: 401 });
    // The remaining scenarios still use a working Staff session.
    await db.user.update({ where: { id: staff.id }, data: { disabledAt: null, suspendedAt: null } });
    cookies.staff = await signIn(staff.email, "qa-staff");
  });
  await check("QUOTE-01", "Guest direct, item and shortlist write once; phone and origin are required", async () => {
    const item = { slug: productSlug, quantity: 1 };
    for (const [kind, items] of [
      ["CONSULTATION", []], ["PRODUCT_QUOTATION", [item]], ["MULTI_PRODUCT_QUOTATION", [{ ...item, quantity: 2 }]],
    ]) {
      const input = quotePayload(kind, items);
      const first = await call("/api/requests", { input, status: 201 });
      const second = await call("/api/requests", { input, status: 201 });
      assert.deepEqual(first.data, second.data);
      const rows = await db.customerRequest.findMany({ where: { idempotencyKey: input.idempotencyKey }, include: { items: true } });
      assert.equal(rows.length, 1);
      assert.equal(rows[0].customerId, null);
      assert.equal(rows[0].items.length, items.length);
      requests.set(kind, rows[0].reference);
    }
    await call("/api/requests", { input: { ...quotePayload("PRODUCT_QUOTATION", [item]), phone: "" }, status: 422 });
    await call("/api/requests", { input: quotePayload("ENQUIRY"), origin: "http://example.invalid", status: 403 });
    const staffRequests = await call("/api/admin/requests", { cookie: cookies.staff });
    assert(JSON.stringify(staffRequests.data).includes(requests.get("PRODUCT_QUOTATION")));
  });
  await check("AUTH-01", "Phone is mandatory; register without email, login by phone, then logout", async () => {
    const input = { name: "QA registration", phone: "+12025550114", password };
    await call("/api/auth/register", { input: { ...input, phone: "" }, status: 422 });
    await call("/api/auth/register", { input, status: 201 });
    const cookie = await signIn(input.phone, "qa-registered");
    assert(cookie.includes("session_token"));
    await call("/api/portal", { cookie });
    await call("/api/auth/sign-out", { input: {}, cookie });
    await call("/api/portal", { cookie, status: 401 });
  });
  await check("AUTH-02", "Only the explicit recipient can read an issued quotation", async () => {
    const draft = { ...emptyQuotation(), date: "2026-12-15", client: "QA quotation client", email: email("customer"),
      items: [{ id: randomUUID(), code: "QA", description: "Fixture", unit: "pcs", quantity: "2", unitPrice: "12.35" }] };
    const { data: { id, versionId } } = await call("/api/admin/quotations", { input: { expectedRevision: 0, draft }, cookie: cookies.admin });
    const path = `/api/admin/quotations/${versionId}`;
    await call(path + "/portal-grant", { input: { confirm: true }, cookie: cookies.admin, status: 422 });
    for (const action of ["submit", "approve"]) {
      await call(path + "/" + action, { input: { confirm: true }, cookie: cookies.admin });
    }
    const [numbering] = await db.$queryRaw`SELECT to_regprocedure('aia_next_number(text,text)') IS NOT NULL AS available`;
    if (!numbering.available) {
      await call(path + "/issue", { input: { confirm: true }, cookie: cookies.admin, status: 503 });
      const note = "Scratch schema has no migration-created numbering function. Existing-number branch exercised with a synthetic pre-numbered quotation.";
      console.log("BLOCKED DOC-01", note);
      results.push({ id: "DOC-01", title: "New commercial number allocation", result: "BLOCKED", note });
      await db.quotation.update({ where: { id }, data: { number: "QUO-2026-999984" } });
    }
    for (const action of ["issue", "portal-grant"]) {
      await call(path + "/" + action, { input: { confirm: true }, cookie: cookies.admin });
    }
    await call(`/api/portal?version=${versionId}`, { status: 401 });
    await call(`/api/portal?version=${versionId}`, { cookie: cookies.other, status: 404 });
    const { data } = await call(`/api/portal?version=${versionId}&lang=en`, { cookie: cookies.customer });
    assert(data.html.includes("24.70"));
    assert.equal((await call("/api/portal", { cookie: cookies.other })).data.length, 0);
    await call(`/api/admin/archive/quotations/${versionId}`, { input: { confirm: true }, status: 401 });
    const archivePath = `/api/admin/archive/quotations/${versionId}`;
    const archive = await call(archivePath, { input: { confirm: true }, cookie: cookies.admin, status: 201 });
    assert.equal((await call(archivePath, { input: { confirm: true }, cookie: cookies.admin })).data.id, archive.data.id);
    const denied = await fetch(base + archive.data.url);
    assert.notEqual(denied.status, 200);
    const pdf = await fetch(base + archive.data.url, { headers: { Cookie: cookies.admin } });
    assert.equal(pdf.status, 200);
    await writeFile(join(output, "issued-quotation-archive.pdf"), Buffer.from(await pdf.arrayBuffer()));
  });
  await check("CMS-01", "Info media upload, publish, and public cache update", async () => {
    const upload = new FormData();
    upload.set("altEn", "Synthetic reference image");
    upload.set("visibility", "PUBLIC");
    upload.set("file", new Blob([await readFile("public" + poster)], { type: "image/webp" }), "fixture.webp");
    await call("/api/admin/media/upload", { input: upload, cookie: cookies.staff, status: 403 });
    const { data: asset } = await call("/api/admin/media/upload", { input: upload, cookie: cookies.admin, status: 201 });
    const image = await fetch(base + asset.url);
    assert.equal(image.status, 200);
    assert.match(image.headers.get("content-type"), /image\/webp/);
    const body = {
      infoPage: { menuLabel: "About Us", intro: "Synthetic content updated in the CMS", sections: [],
        image: { src: asset.url, alt: "Synthetic reference image" } },
    };
    const { data: saved } = await call("/api/admin/content", { input: {
      slug: "about", kind: "PAGE", revision: 0, title: localized("QA published About Us"),
      body: { en: body }, seo: { en: { title: "QA published About Us", description: "" } },
    }, cookie: cookies.admin });
    await call(`/api/admin/content/${saved.id}/publish`, { input: { revision: saved.revision }, cookie: cookies.admin });
    const html = await (await fetch(base + "/info/about")).text();
    assert(html.includes("QA published About Us") && html.includes(asset.url));
  });
  await check("PUB-02", "Career submission stores a PDF in quarantine and restricts CV access", async () => {
    const input = { jobSlug: job.slug, name: "Synthetic Applicant", email: email("cv"), phone: "+12025550117",
      consent: true, idempotencyKey: randomUUID(), resumeUpload: true };
    const { data } = await call("/api/careers", { input });
    const page = await browser.newPage();
    let pdf;
    try {
      await page.setContent("<h1>Synthetic QA résumé</h1>");
      pdf = await page.pdf();
    } finally { await page.close(); }
    async function upload(bytes) {
      const input = new FormData();
      input.append("file", new Blob([bytes], { type: "application/pdf" }), "fixture.pdf");
      return fetch(base + "/api/careers/resume", { method: "POST", body: input,
        headers: { Origin: base, Authorization: `Bearer ${data.uploadToken}` } });
    }
    assert.equal((await upload("invalid PDF")).status, 422);
    assert.equal((await upload(pdf)).status, 201);
    const record = await db.careerApplication.findUnique({ where: { idempotencyKey: input.idempotencyKey }, include: { resumeAsset: true } });
    assert.equal(record.resumeAsset.status, "QUARANTINED");
    const cv = `/api/admin/applications/${record.id}/cv`;
    await call(cv, { status: 401 });
    await call(cv, { cookie: cookies.staff, status: 403 });
    await call(cv, { cookie: cookies.admin, status: 409 });
    await call("/api/careers", { input: { ...input, idempotencyKey: randomUUID(), jobSlug: "missing-job" }, status: 422 });
  });
  await check("PUB-03", "Contact creates a real inquiry and rejects invalid phone", async () => {
    const input = quotePayload("ENQUIRY");
    await call("/api/requests", { input: { ...input, phone: "bad" }, status: 422 });
    const { data } = await call("/api/requests", { input, status: 201 });
    assert.equal((await db.customerRequest.findUnique({ where: { reference: data.reference } })).kind, "ENQUIRY");
  });
  await check("SEO-01", "Canonical and legacy query remain valid; private routes exclude crawlers", async () => {
    const response = await fetch(base + "/bn/products?q=pendant", { redirect: "manual" });
    assert.equal(response.status, 308);
    assert(response.headers.get("location").endsWith("/products?q=pendant"));
    assert.match(await (await fetch(base + "/products")).text(), /rel="canonical" href="\/products"/);
    assert.match((await fetch(base + "/account", { redirect: "manual" })).headers.get("x-robots-tag"), /noindex/);
  });

  await check("CAT-01", "Product filters and quick view retain URL, keyboard focus and guest quote link", async () => {
    const context = await openContext({ width: 390, touch: true });
    try {
      const page = await context.newPage();
      await visit(page, "/products?category=pendant-light&q=pendant");
      const card = page.locator(`[data-product-id="${productSlug}"]`);
      const action = card.getByRole("button", { name: "View details", exact: true });
      await action.focus();
      await page.keyboard.press("Enter");
      const dialog = page.getByRole("dialog", { name: productName });
      await dialog.waitFor();
      assert.equal(new URL(page.url()).searchParams.get("product"), productSlug);
      assert(await dialog.locator('a[href*="entry=product"][href*="type=quotation"]').count() > 0);
      await page.keyboard.press("Escape");
      await dialog.waitFor({ state: "hidden" });
      assert(await action.evaluate((element) => element === document.activeElement));
      assert.equal(new URL(page.url()).searchParams.get("category"), "pendant-light");
      await page.goto(base + "/products/" + productSlug);
      await page.waitForURL((url) => url.searchParams.get("product") === productSlug);
      await dialog.waitFor();
    } finally { await context.close(); }
  });

  await check("CART-01", "Admin enables public price; cart remains price-free in UI, HTML and responses", async () => {
    await call("/api/admin/products/settings/price-visibility", {
      input: { expected: false, showPublicPrice: true }, cookie: cookies.admin,
    });
    const { data } = await call("/api/catalog");
    assert.equal(data.products.find(({ slug }) => slug === productSlug)?.publicPrice.amount, price);
    assert((await (await fetch(base + "/products")).text()).includes(price));
    const context = await openContext();
    try {
      const page = await context.newPage();
      await visit(page, "/products?q=pendant");
      await page.getByText(/98,371\.67/).first().waitFor();
      await page.getByRole("button", { name: /add to cart/i }).first().click({ timeout: 12000 });
      const cartResponse = page.waitForResponse((response) => response.url().startsWith(base + "/api/catalog"));
      await visit(page, "/cart");
      const catalog = await (await cartResponse).json();
      const html = await (await fetch(base + "/cart")).text();
      await page.locator(".cart-item-card").waitFor();
      await capture(page, "cart-populated");
      assert(!html.includes(price), "Public price must not be serialized into the cart HTML");
      assert(!JSON.stringify(catalog).includes(price), "Cart must request price-free inventory availability");
      const cart = page.locator(".cart-section");
      await cart.getByRole("heading", { name: productName, exact: true }).waitFor();
      assert.doesNotMatch(await cart.innerText(), /98,371\.67|98371\.67|subtotal/i);
      await cart.getByRole("button", { name: /increase quantity/i }).click();
      await page.reload();
      await cart.getByRole("heading", { name: productName, exact: true }).waitFor();
      assert.equal(await cart.getByRole("spinbutton").inputValue(), "2");
      await cart.getByRole("button", { name: /remove/i }).click();
      await cart.getByRole("heading", { name: /cart is empty/i }).waitFor();
    } finally { await context.close(); }
  });

  await check("QUOTE-01", "Hero and cart CTAs reach the real guest form and persist their selections", async () => {
    const context = await openContext({ width: 390, touch: true });
    try {
      const page = await context.newPage();
      await page.setExtraHTTPHeaders({ "x-aia-fixture-client": "192.0.2.201" });
      async function send(browserName) {
        const form = page.locator(".request-form");
        await form.locator('[name="name"]').fill(browserName);
        await form.locator('[name="phone"]').fill("+12025550119");
        const date = form.locator('[name="date"]');
        if (await date.isVisible()) {
          const minimum = await date.getAttribute("min");
          const tomorrow = new Date(minimum + "T12:00:00Z");
          tomorrow.setUTCDate(tomorrow.getUTCDate() + 1);
          await date.fill(tomorrow.toISOString().slice(0, 10));
        }
        await form.locator('[name="consent"]').check();
        const response = page.waitForResponse((entry) => entry.url() === base + "/api/requests" && entry.request().method() === "POST");
        await form.getByRole("button", { name: "Submit request" }).click();
        const result = await response;
        assert.equal(result.status(), 201);
        const { reference } = await result.json();
        await form.getByText(new RegExp(reference)).first().waitFor();
        const row = await db.customerRequest.findUnique({ where: { reference }, include: { items: true } });
        assert.equal(row.customerId, null);
        assert.equal(row.items[0].productId, product.id);
        return reference;
      }
      await visit(page, "/");
      await page.locator(".storefront-hero-actions a").last().click();
      await page.waitForURL((url) => url.pathname === "/request" && url.searchParams.get("entry") === "direct");
      await page.locator("summary").filter({ hasText: "Optional products" }).click();
      await page.locator('input[name="optionalProducts"]').first().check();
      const directReference = await send("Synthetic Direct Request");
      await visit(page, "/products?q=pendant");
      await page.getByRole("button", { name: /add to cart/i }).first().click();
      await visit(page, "/cart");
      await page.locator('.cart-summary-actions a[href*="entry=cart"][href*="type=quotation"]').click();
      await page.waitForURL((url) => url.pathname === "/request" && url.searchParams.get("entry") === "cart");
      assert.notEqual(await send("Synthetic Cart Request"), directReference);
    } finally { await context.close(); }
  });

  await check("UI-02", "Public shells fit responsive widths; Chromium captures representative pages and network/JS evidence", async () => {
    const paths = ["/", "/products?category=pendant-light", `/products/${productSlug}`, "/services?q=lighting", "/services/qa-lighting-design",
      "/our-works?view=clients#clients", "/our-works?view=projects#projects", "/projects", "/career", `/careers/${job.slug}`,
      "/contact", "/info", ...["about", "our-team", "certificate", "terms", "privacy", "return-policy"].map((slug) => "/info/" + slug),
      "/cart", "/request?entry=direct&type=quotation", "/login", "/onboarding"];
    const measurements = [];
    const failures = [];
    for (const width of [320, 360, 390, 768, 1024, 1280, 1440, 1774, 1920]) {
      const context = await openContext({ width, touch: width < 768 });
      try {
        const page = await context.newPage();
        page.on("pageerror", (error) => failures.push(`${page.url()} ${error.message}`));
        for (const path of ([390, 1440].includes(width) ? paths : ["/", "/products", "/contact", "/login"])) {
          const response = await visit(page, path);
          const values = await page.evaluate(() => {
            const navigation = performance.getEntriesByType("navigation")[0];
            const resources = performance.getEntriesByType("resource");
            return {
              overflow: document.documentElement.scrollWidth - innerWidth,
              heading: document.querySelector("main h1")?.textContent,
              inputCount: document.querySelectorAll("main input").length,
              navMs: navigation.domContentLoadedEventEnd,
              jsBytes: resources.filter(({ name }) => /\.js(\?|$)/.test(name)).reduce((sum, item) => sum + item.encodedBodySize, 0),
              imageBytes: resources.filter(({ initiatorType }) => initiatorType === "img").reduce((sum, item) => sum + item.encodedBodySize, 0),
            };
          });
          const name = path.replace(/^\//, "").replace(/[^a-z0-9]+/gi, "-") || "home";
          measurements.push({ path, width, status: response.status(), ...values });
          if (response.status() !== 200 || values.overflow > 1) failures.push(`${width} ${path}: ${response.status()}, overflow ${values.overflow}`);
          if ([390, 1440, 1774, 1920].includes(width)) await capture(page, `${width}-${name}`, width === 1440 && path === "/");
        }
      } finally { await context.close(); }
    }
    for (const width of [390, 1440]) {
      const dark = await openContext({ width, colorScheme: "dark" });
      try {
        const page = await dark.newPage();
        for (const path of ["/", "/products", "/login", "/contact"]) {
          await visit(page, path);
          assert.equal(await page.locator("html").getAttribute("data-theme"), "dark");
          await capture(page, `dark-${width}-${path.slice(1) || "home"}`);
        }
      } finally { await dark.close(); }
    }
    await writeFile(join(output, "public-browser.json"), JSON.stringify({ measurements, failures }, null, 2));
    assert.deepEqual(failures, []);
  });

  await check("NAV-01", "Loads every admin module for Admin or applies the existing access policy", async () => {
    const context = await openContext({ cookie: cookies.admin });
    const results = [];
    try {
      const page = await context.newPage();
      for (const { id } of workspaceModules) {
        const response = await visit(page, "/admin/" + id);
        await page.waitForURL((url) => url.pathname === "/admin/" + id || url.pathname === "/admin/dashboard");
        assert.equal(response.status(), 200);
        results.push({ id, path: new URL(page.url()).pathname });
        if (["dashboard", "homepage", "products", "quotations", "memo-studio"].includes(id)) {
          await page.locator(".a-workspace:visible").waitFor();
          await capture(page, "admin-" + id);
          await page.setViewportSize({ width: 390, height: 844 });
          assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true, id);
          await capture(page, "admin-mobile-" + id);
          await page.setViewportSize({ width: 1440, height: 900 });
        }
      }
      await writeFile(join(output, "admin-browser.json"), JSON.stringify(results, null, 2));
    } finally { await context.close(); }
    const portal = await openContext({ cookie: cookies.customer, width: 390 });
    try {
      const page = await portal.newPage();
      await visit(page, "/account");
      await page.getByRole("navigation", { name: "Customer portal" }).waitFor();
      await capture(page, "customer-account");
    } finally { await portal.close(); }
  });

  await check("DOC-01/DOC-02", "One-page and multi-page output from existing renderer", async () => {
    const browserPage = await browser.newPage();
    try {
      const logo = "/branding/aia-logo-black.ce7cab53f524.webp";
      const logoBytes = await readFile("public" + logo);
      await browserPage.route("**/*", (route) => route.fulfill({ contentType: "image/webp", body: logoBytes }));
      const company = { name: "AIA Home Solutions BD", address: "", phone: "", email: "", logo, documentFooter: "" };
      const stamp = documentStamp(new Date("2026-12-15T04:06:07Z"));
      const summary = [];
      for (const count of [1, 72]) {
        const draft = { ...emptyQuotation(), client: "QA print fixture", date: "2026-12-15",
          items: Array.from({ length: count }, (_, i) => ({ id: "item-" + i, code: "QA-" + i, unit: "pcs", quantity: "2",
            unitPrice: "12.35", description: `Synthetic lighting item ${i + 1}${count > 1 ? " with fixture notes ".repeat(5) : ""}` })) };
        for (const kind of ["quotation", "memo"]) {
          const html = kind === "quotation" ? renderQuotation(draft, company, "", { mode: "draft", stamp })
            : renderSalesDocument({ ...emptyMemo(), ...draft }, company, "", { mode: "draft", stamp });
          await browserPage.setContent(html.replace("<head>", `<head><base href="${base}/">`), { waitUntil: "load" });
          assert(await browserPage.locator(".watermark").evaluate((image) => image.complete && image.naturalWidth > 0));
          const file = join(output, `${kind}-${count}.pdf`);
          await browserPage.pdf({ path: file, preferCSSPageSize: true, printBackground: true });
          const text = execFileSync("pdftotext", ["-layout", file, "-"], { encoding: "utf8" });
          const pages = text.split("\f").filter((page) => page.trim());
          assert.equal(pages.length === 1, count === 1);
          assert.match(text, /Grand total/i);
          assert.equal(/Paid amount/i.test(text), kind === "memo");
          assert.equal(/Balance due/i.test(text), kind === "memo");
          assert.doesNotMatch(text, /Prepared by|Payment terms/i);
          for (const [index, page] of pages.entries()) {
            assert.match(page, /AI-generated document/i);
            assert.match(page, new RegExp(`Page\\s+${index + 1}\\s+(?:of|/)\\s+${pages.length}`, "i"));
          }
          summary.push({ kind, count, pages: pages.length });
        }
      }
      await writeFile(join(output, "pdf-results.json"), JSON.stringify(summary, null, 2));
    } finally { await browserPage.close(); }
  });
} finally {
  await writeFile(join(output, "workflow-results.json"), JSON.stringify(results, null, 2));
  await browser.close();
  await db.$disconnect();
}
if (results.some(({ result }) => result === "FAIL")) process.exitCode = 1;
