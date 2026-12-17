import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  createDemoDataset,
  demoSaleDraft,
  daysBefore,
  demoToday,
} from "./fixtures/workspace-data.ts";
import {
  quotationToMemo,
  emptyMemo,
  paymentSummary,
  commercialFieldErrors,
  memoFieldErrors,
  paymentFormErrors,
  validateMemo,
  aggregateSales,
} from "../lib/business/sales.ts";
import { calculateQuote, amount, decimal } from "../lib/business/finance.ts";
import {
  emptyQuotation,
  renderQuotation,
  renderSalesDocument,
  renderLetter,
  dateText,
} from "../lib/business/documents.ts";
import { assertRoleChange } from "../lib/business/role-matrix.ts";
import { initialDemoRoles } from "./fixtures/role-matrix.ts";
import {
  demoSeedPlan,
  seedApprovedDemoTarget,
} from "./fixtures/workspace-seed.ts";
const data = createDemoDataset(),
  company = {
    name: "TEST COMPANY",
    address: "TEST ADDRESS",
    phone: "DEMO",
    email: "test@example.com",
    logo: "/branding/aia-logo-light.webp",
    documentFooter: "",
  };
const posted = (value, id = "DEMO-PAY-TEST") => ({
  id,
  amount: value,
  method: "CASH",
  state: "POSTED",
  date: demoToday,
  reference: "DEMO",
  demo: true,
});
test("conversion copies approved financial and customer details without modifying its source", () => {
  const source = structuredClone(data.quotations[0]),
    before = JSON.stringify(source),
    memo = quotationToMemo(source);
  assert.equal(memo.sourceQuotation, source.id);
  assert.equal(memo.client, source.draft.client);
  assert.equal(calculateQuote(memo).total, calculateQuote(source.draft).total);
  assert.deepEqual(memo.payments, []);
  assert.equal(memo.kind, "MEMO");
  memo.items[0].unitPrice = "1";
  memo.client = "Changed";
  assert.equal(JSON.stringify(source), before);
  assert.notEqual(memo.items[0].id, source.draft.items[0].id);
});
test("draft and unrecognized source statuses cannot acquire approval through conversion", () => {
  for (const status of ["DRAFT", "PENDING_APPROVAL", "REJECTED"])
    assert.throws(() => quotationToMemo({ ...data.quotations[0], status }));
});
test("custom memos require no quotation and calculate exact partial payments", () => {
  const memo = {
    ...emptyMemo(),
    client: "External demo client",
    phone: "01711000000",
    date: demoToday,
    items: [
      {
        id: "1",
        description: "Test",
        code: "",
        unit: "pcs",
        quantity: "2",
        unitPrice: "100.25",
      },
    ],
    discount: "10.50",
    taxPercent: "7.50",
    charges: "25",
    payments: [posted("100.01")],
  };
  assert.equal(memo.sourceQuotation, null);
  assert.deepEqual(validateMemo(memo), {
    subtotal: "200.50",
    discount: "10.50",
    tax: "14.25",
    charges: "25.00",
    total: "229.25",
    paid: "100.01",
    balance: "129.24",
    status: "PARTIAL",
  });
});
test("memo validation identifies invalid fields and blocks zero or negative quantities", () => {
  const memo = {
    ...emptyMemo(), client: "Customer", phone: "01711000000", date: demoToday,
    items: [{ id: "line-1", code: "", description: "Product", unit: "pcs", quantity: "1", unitPrice: "100" }],
  };
  assert.deepEqual(memoFieldErrors(memo), {});
  memo.phone = "";
  assert.ok(memoFieldErrors(memo).phone);
  memo.phone = "+919876543210";
  assert.ok(memoFieldErrors(memo).phone);
  memo.phone = "invalid-phone";
  assert.ok(memoFieldErrors(memo).phone);
  memo.phone = "01711000000";
  for (const quantity of ["0", "-2", "", "1.00001"]) {
    memo.items[0].quantity = quantity;
    assert.ok(memoFieldErrors(memo)["items.line-1.quantity"]);
    assert.throws(() => validateMemo(memo));
  }
  memo.items[0].quantity = "1";
  memo.items[0].unitPrice = "-5";
  memo.discount = "-1";
  memo.taxPercent = "101";
  assert.ok(memoFieldErrors(memo)["items.line-1.unitPrice"]);
  assert.ok(memoFieldErrors(memo).discount);
  assert.match(memoFieldErrors(memo).taxPercent, /100%/);
  memo.items[0].unitPrice = "100";
  memo.discount = "101";
  memo.taxPercent = "0";
  assert.match(memoFieldErrors(memo).discount, /subtotal/);
  memo.discount = "0";
  memo.date = "2026-02-31";
  assert.ok(memoFieldErrors(memo).date);
  memo.date = demoToday;
  memo.client = " ";
  memo.email = "invalid-email";
  memo.items[0].description = "";
  assert.ok(memoFieldErrors(memo).client);
  assert.ok(memoFieldErrors(memo).email);
  assert.ok(memoFieldErrors(memo)["items.line-1.description"]);
});
test("quotation validation identifies invalid validity and line amounts", () => {
  const quote = {
    ...emptyMemo(), client: "Customer", phone: "01711000000", date: "2026-12-17", validUntil: "2026-12-20",
    items: [{ id: "line-1", code: "", description: "Product", unit: "pcs", quantity: "1", unitPrice: "100" }],
  };
  assert.deepEqual(commercialFieldErrors(quote, true), {});
  quote.phone = "invalid-phone";
  assert.ok(commercialFieldErrors(quote, true).phone);
  quote.phone = "01711000000";
  quote.validUntil = "2026-02-31";
  quote.items[0].quantity = "0";
  assert.ok(commercialFieldErrors(quote, true).validUntil);
  assert.ok(commercialFieldErrors(quote, true)["items.line-1.quantity"]);
});
test("commercial save schema rejects invalid fields and requires a valid client phone on new saves", async () => {
  const {commercialDraftSchema, quotationSchema} = await import('../lib/business/validation.ts');
  const draft = {
    ...emptyQuotation(), client: 'Customer', phone: '01712345678', date: '2026-12-17',
    items: [{id: 'item', code: '', description: 'Product', unit: 'pcs', quantity: '1', unitPrice: '100'}],
  };
  assert.equal(commercialDraftSchema.safeParse(draft).success, true);
  for (const phone of ['01712-345678', '+880 1712-345678', '8801712345678', '008801712345678'])
    assert.equal(commercialDraftSchema.parse({...draft, phone}).phone, '+8801712345678', phone);
  for (const change of [
    {client: ' '}, {phone: ''}, {phone: 'invalid-phone'}, {phone: '+44 7700 900123'}, {email: 'invalid-email'},
    {date: '2026-02-31'}, {validUntil: '2026-02-31'}, {validUntil: '2026-12-16'},
    {attention: 'x'.repeat(161)}, {terms: 'x'.repeat(4001)}, {items: []}, {approval: true},
    ...['0', '-1', '', '1.00001', '100000000'].map(quantity => ({items: [{...draft.items[0], quantity}]})),
    {items: [{...draft.items[0], unit: ' '}]}, {items: [{...draft.items[0], description: 'x'.repeat(4001)}]},
    {items: [{...draft.items[0], unitPrice: '1.001'}]},
  ]) assert.equal(commercialDraftSchema.safeParse({...draft, ...change}).success, false, JSON.stringify(change).slice(0,100));
  // Read contracts for old snapshots are unchanged; stricter checks apply to new saves.
  assert.equal(quotationSchema.safeParse({...draft, phone: 'Legacy contact'}).success, true);
  assert.ok(commercialFieldErrors({...draft, items:[{...draft.items[0], description: 'x'.repeat(4001)}]}, true)['items.item.description']);
});
test("Bangladesh mobile validation accepts allocated prefixes and rejects malformed or foreign numbers", async () => {
  const {bangladeshMobileNumber} = await import('../lib/business/phone.ts');
  for (let prefix = 3; prefix <= 9; prefix++) {
    const national = `01${prefix}12345678`, canonical = `+8801${prefix}12345678`;
    for (const value of [national, canonical, canonical.slice(1), '00'+canonical.slice(1), `  ${national}  `])
      assert.equal(bangladeshMobileNumber(value), canonical, value);
  }
  assert.equal(bangladeshMobileNumber('+880 (1712) 345-678'), '+8801712345678');
  for (const value of [undefined, null, '', ' ', '01012345678', '01112345678', '01212345678',
    '0171234567', '017123456789', '1712345678', '+88001712345678', '+880171234567',
    '+88017123456789', '+919876543210', '+447700900123', '880212345678',
    '01712ABC678', '01712345678 ext 2', '01712/345678', '++8801712345678',
    '01712+345678', '01712\n345678', '01712\t345678', '0'.repeat(41)])
    assert.equal(bangladeshMobileNumber(value), null, String(value));
});
test("manual payment form requires a sale, method, positive amount, and evidence reference", () => {
  const valid = { saleId: "sale-1", methodId: "cash-1", amount: "125.50", externalRef: "bank-slip-42" };
  assert.ok(Object.values(paymentFormErrors(valid)).every(error => !error));
  const invalid = paymentFormErrors({ saleId: " ", methodId: "", amount: "-2", externalRef: " " });
  assert.ok(invalid.saleId && invalid.methodId && invalid.amount && invalid.externalRef);
  assert.ok(paymentFormErrors({ ...valid, amount: "0" }).amount);
  assert.ok(paymentFormErrors({ ...valid, amount: "1.001" }).amount);
});
test("zero, negative, duplicate, excessive and malformed payments are rejected", () => {
  for (const value of ["0", "-1", "1.001", "NaN", "1e2", "101"])
    assert.throws(() => paymentSummary("100", [posted(value)]));
  assert.throws(() => paymentSummary("100", [posted("10"), posted("10")]));
  assert.deepEqual(
    paymentSummary("100", [{ ...posted("20"), state: "VOIDED" }]),
    { paid: "0.00", balance: "100.00", status: "UNPAID" },
  );
  assert.equal(paymentSummary("100", [posted("100")]).status, "PAID");
});
test("sale reports exclude voids and quotation offers, and reject shared payment identifiers", () => {
  const start = daysBefore(29),
    expected = data.sales.filter(
      (s) => s.status === "COMMITTED" && s.date >= start,
    );
  const stats = aggregateSales(data.sales, start, demoToday);
  assert.equal(stats.count, expected.length);
  assert.equal(
    stats.total,
    decimal(
      expected.reduce((sum, s) => sum + amount(calculateQuote(s).total), 0n),
    ),
  );
  const withPayment = data.sales.find((s) => s.payments.length);
  assert.throws(() =>
    aggregateSales(
      [withPayment, { ...withPayment, id: "OTHER" }],
      daysBefore(90),
      demoToday,
    ),
  );
  assert.equal(aggregateSales([], start, demoToday).total, "0.00");
});
test("demo fixtures are reproducible, isolated objects with synthetic contacts and separate documents", () => {
  assert.deepEqual(createDemoDataset(), createDemoDataset());
  const copy = createDemoDataset();
  copy.products[0].stock = 999;
  assert.notEqual(data.products[0].stock, 999);
  assert(
    data.customers.every(
      (c) =>
        c.demo &&
        c.email.endsWith("@example.com") &&
        c.phone.startsWith("DEMO-"),
    ),
  );
  assert(
    data.requests.every((r) => r.latitude === null && r.longitude === null),
  );
  assert(
    data.commercialDocuments.every(
      (d) =>
        d.id.startsWith("DEMO-") && data.sales.some((s) => s.id === d.saleId),
    ),
  );
  assert.equal(demoSeedPlan().scope, "AIA_PHASE_A1_DEMO_V1");
});
test("demo seed requires explicit approval of the matching isolated Dev/Test target", async () => {
  let writes = 0;
  const target = {
    id: "isolated-test",
    environment: "TEST",
    isolatedDemoDatabase: true,
    reviewedSchemaReady: true,
  };
  const adapter = {
    inspectTarget: async () => target,
    transaction: async (fn) =>
      fn({
        upsertDemoDataset: async () => {
          writes++;
        },
      }),
  };
  for (const change of [
    { environment: "PRODUCTION" },
    { environment: "STAGING" },
    { isolatedDemoDatabase: false },
    { reviewedSchemaReady: false },
    { id: "other" },
  ]) {
    const original = { ...target };
    Object.assign(target, change);
    await assert.rejects(() =>
      seedApprovedDemoTarget(adapter, {
        explicitSeedApproval: true,
        approvedTargetId: "isolated-test",
      }),
    );
    Object.assign(target, original);
  }
  await assert.rejects(() =>
    seedApprovedDemoTarget(adapter, {
      explicitSeedApproval: false,
      approvedTargetId: "isolated-test",
    }),
  );
  assert.equal(writes, 0);
  await seedApprovedDemoTarget(adapter, {
    explicitSeedApproval: true,
    approvedTargetId: "isolated-test",
  });
  assert.equal(writes, 1);
});
test("Root Admin matrix denies non-root changes, root elevation and unknown scopes", () => {
  const roles = initialDemoRoles(),
    [root, admin, staff] = roles;
  assert.throws(() => assertRoleChange(null, staff, staff));
  assert.throws(() => assertRoleChange(admin, staff, staff));
  assert.throws(() => assertRoleChange(root, root, root));
  assert.throws(() =>
    assertRoleChange(root, staff, { ...staff, kind: "SUPER_ADMIN" }),
  );
  assert.throws(() =>
    assertRoleChange(root, staff, { ...staff, scopes: ["system.anything"] }),
  );
  assert.doesNotThrow(() =>
    assertRoleChange(root, staff, {
      ...staff,
      scopes: [...staff.scopes, "documents.create"],
    }),
  );
  assert(!admin.scopes.includes("roles.manage"));
  assert(!staff.scopes.includes("company.edit"));
});
test("issued-layout specimens retain their sample number without draft/demo badges", () => {
  const html = renderQuotation(data.quotations[0].draft, company, "", {
    mode: "demo-issued",
    number: "DEMO-QUO-2026-001",
  });
  assert(html.includes("background:#fff!important"));
  assert.equal((html.match(/class="document-badge">DEMO/g) || []).length, 0);
  assert(!html.includes("DRAFT"));
  assert(!html.includes("Approval Pending"));
  assert(html.includes("DEMO-QUO-2026-001"));
  assert.throws(() =>
    renderQuotation(data.quotations[0].draft, company, "", {
      mode: "demo-issued",
      number: "QUO-REAL-1",
    }),
  );
});
test("receipts require a payment and challans contain quantities without pricing", () => {
  const memo = quotationToMemo(data.quotations[0]);
  assert.throws(() =>
    renderSalesDocument({ ...memo, kind: "RECEIPT" }, company),
  );
  const receipt = renderSalesDocument(
    { ...memo, kind: "RECEIPT", payments: [posted("500")] },
    company,
  );
  assert(receipt.includes("500.00"));
  assert(receipt.includes("Amount received"));
  assert(!receipt.includes("Grand total"));
  const challan = renderSalesDocument({ ...memo, kind: "CHALLAN" }, company);
  assert(challan.includes("Delivery challan"));
  assert(!challan.includes("Unit price"));
  assert(!challan.includes("Grand total"));
});
test("sales and Bengali correspondence escape hostile text and retain independent snapshots", () => {
  const memo = demoSaleDraft(data.sales[3]);
  memo.client = "<script>alert(1)</script>";
  const html = renderSalesDocument(memo, company, "", {
    mode: "demo-issued",
    number: "DEMO-MEM-2026-001",
  });
  assert(html.includes('lang="en"'));
  assert(!html.includes("<script>"));
  assert(html.includes("&lt;script&gt;"));
  const letter = renderLetter(
    {
      recipient: "Demo",
      designation: "",
      organization: "",
      address: "",
      subject: "বাংলা পরীক্ষা",
      body: "যুক্তাক্ষর ও পৃষ্ঠার পরীক্ষা।",
      date: demoToday,
      sender: "Demo",
      senderDesignation: "",
    },
    company,
    "",
    { mode: "demo-issued", number: "DEMO-LTR-2026-001" },
  );
  assert(letter.includes('lang="en"'));
  assert(letter.includes("যুক্তাক্ষর"));
  assert(!letter.includes("DRAFT"));
});
test("invalid calendar dates and reversed quotation validity block rendering", () => {
  for (const date of ["2026-02-30", "2026-13-01", "bad"])
    assert.throws(() => dateText(date));
  assert.throws(() =>
    renderQuotation(
      { ...data.quotations[0].draft, validUntil: "2026-01-01" },
      company,
    ),
  );
});
test("schema extension remains a review proposal with independent financial records and no health-table changes", () => {
  const sql = readFileSync("prisma/proposals/phase-a1-extension.sql", "utf8");
  for (const name of [
    "Sale",
    "SaleItem",
    "PaymentRecord",
    "PaymentAllocation",
    "RefundRecord",
    "DeliveryRecord",
    "StockMovement",
    "CommercialDocument",
  ])
    assert(sql.includes(`CREATE TABLE "${name}"`));
  assert(!/\b(DROP|TRUNCATE)\b/i.test(sql));
  assert(!/ALTER TABLE "DatabaseHealthCheck"/.test(sql));
  assert(sql.includes("ENABLE ROW LEVEL SECURITY"));
  assert(sql.includes("idempotencyKey"));
  assert.equal(
    (readFileSync("prisma/proposals/phase-b-from.prisma", "utf8").match(/^model /gm) || [])
      .length,
    1,
  );
});

test('commercial draft PDFs omit draft/demo badges and share branded print headers',()=>{
 const quotation=renderQuotation(data.quotations[0].draft,company);
 const memo=renderSalesDocument(quotationToMemo(data.quotations[0]),company);
 for(const html of [quotation,memo]){
  assert(!html.includes('class="document-badge">DRAFT'));
  assert(!html.includes('class="document-badge">DEMO'));
  assert(html.includes('class="watermark"'));
  assert(html.includes('.paper>.letterhead{position:fixed'));
  assert(html.includes('counter(page) " / " counter(pages)'));
 }
});

test('Customer contact requires name and a valid Bangladesh mobile; email stays optional',async()=>{const {customerContactSchema}=await import('../lib/business/validation.ts');const contact={name:'Customer',email:'',phone:'01711000000'};assert.equal(customerContactSchema.parse(contact).phone,'+8801711000000');for(const phone of ['', '01211000000','0171100000','+919876543210'])assert(!customerContactSchema.safeParse({...contact,phone}).success);assert(!customerContactSchema.safeParse({...contact,email:'invalid'}).success);assert(!customerContactSchema.safeParse({...contact,name:' '}).success);assert(!customerContactSchema.safeParse({...contact,archive:true}).success);});

test('Customer self profile normalizes identity and rejects injected ownership and invalid contact fields',async()=>{
 const {customerProfileSchema}=await import('../lib/business/customer-profile.ts');
 const profile={name:'  Customer   Name ',email:'  CUSTOMER@example.com ',phone:'01712-345678',address:'  Dhaka  ',revision:'version'};
 const parsed=customerProfileSchema.parse(profile);
 assert.equal(parsed.name,'Customer Name');assert.equal(parsed.email,'customer@example.com');assert.equal(parsed.phone,'+8801712345678');assert.equal(parsed.address,'Dhaka');
 for(const change of [{name:' '},{name:'<script>'},{email:'bad'},{email:'private@phone.aia.invalid'},{phone:''},{phone:'01212345678'},{address:'x'.repeat(2001)},{userId:'someone-else'},{role:'ADMIN'},{revision:''}])assert(!customerProfileSchema.safeParse({...profile,...change}).success,JSON.stringify(change));
 assert(customerProfileSchema.safeParse({...profile,email:'',address:''}).success);
});


test('Order fulfilment status uses exact quantities and separates voided, partial and full delivery',async()=>{
 const {orderStatus}=await import('../lib/business/order-status.ts');
 assert.equal(orderStatus('COMMITTED',[]),'Awaiting delivery');
 const item={quantity:'999999999999.9999',deliveries:[{quantity:'999999999999.9998'}]};assert.equal(orderStatus('COMMITTED',[item]),'Partially delivered');
 assert.equal(orderStatus('COMMITTED',[{quantity:'0.0001',deliveries:[]}]),'Awaiting delivery');
 assert.equal(orderStatus('COMMITTED',[{...item,deliveries:[...item.deliveries,{quantity:'0.0001'}]}]),'Delivered');
 assert.equal(orderStatus('COMMITTED',[{quantity:'2',deliveries:[{quantity:'2'}]},{quantity:'1',deliveries:[]}]),'Partially delivered');
 assert.equal(orderStatus('VOIDED',[item]),'Voided');
});

test('Customer activity pagination handles mixed lists, last pages, filters and shrinking results',async()=>{
 const {activityPage}=await import('../lib/business/customer-activity.ts');
 const entries=Array.from({length:27},(_,i)=>i);
 assert.deepEqual(activityPage(entries,1).rows,[0,1,2,3,4,5,6,7,8,9]);
 assert.deepEqual(activityPage(entries,3).rows,[20,21,22,23,24,25,26]);
 assert.equal(activityPage(entries,100).page,3);assert.equal(activityPage(entries,-1).page,1);
 assert.equal(activityPage(entries.slice(0,2),3).page,1);assert.deepEqual(activityPage([],2).rows,[]);
});

test('Customer identity changes are rejected while ordinary profile changes keep the same contacts',async()=>{
 const {customerIdentityMatches}=await import('../lib/business/customer-profile.ts');
 const identity={email:'owner@example.test',phone:'+8801712345678'};
 assert(customerIdentityMatches(identity,{...identity,name:'New name'}));
 assert(!customerIdentityMatches(identity,{...identity,email:'other@example.test'}));
 assert(!customerIdentityMatches(identity,{...identity,phone:'+8801712345679'}));
 assert(!customerIdentityMatches(identity,{...identity,email:''}));
});

test('Guest recovery verifies browser receipts and verified-contact reference proofs without granting by contact alone',async()=>{
 const {issueGuestReceipt,readGuestReceipt,canRecoverGuestRequest}=await import('../lib/business/guest-receipts.ts');
 const secret='isolated-secret-for-receipt-tests-only',now=Date.now(),reference='REQ-2026-ABCDEF123456';
 const receipt=issueGuestReceipt(undefined,secret,now);
 assert.equal(readGuestReceipt(receipt.value,secret,now),receipt.hash);
 assert.equal(readGuestReceipt(receipt.value+'x',secret,now),null);assert.equal(readGuestReceipt(receipt.value,'other-secret',now),null);
 assert.equal(readGuestReceipt(receipt.value,secret,now+91*24*60*60*1000),null);
 assert.equal(issueGuestReceipt(receipt.value,secret,now+1000).value,receipt.value);
 assert.notEqual(issueGuestReceipt(receipt.value,secret,now+91*24*60*60*1000).hash,receipt.hash);
 assert(receipt.value.length<500);assert(!receipt.value.includes(reference));
 const user={id:'owner',email:'owner@example.test',emailVerified:false,phone:'+8801712345678',contacts:[]};
 const request={reference,contactSnapshot:{email:'OWNER@example.test',phone:'01712-345678',guestReceiptHash:receipt.hash},customer:null};
 assert(canRecoverGuestRequest(user,request,receipt.hash));
 assert(!canRecoverGuestRequest(user,request,null));assert(!canRecoverGuestRequest(user,request,null,reference));
 assert(!canRecoverGuestRequest(user,request,'forged-hash'));
 assert(canRecoverGuestRequest({...user,emailVerified:true},request,null,reference));
 assert(!canRecoverGuestRequest({...user,emailVerified:true},request,null));
 assert(canRecoverGuestRequest({...user,contacts:[{kind:'PHONE',normalized:'+8801712345678'}]},request,null,reference));
 assert(!canRecoverGuestRequest(user,{...request,customer:{userId:'someone-else',archivedAt:null}},receipt.hash));
 assert(!canRecoverGuestRequest(user,{...request,customer:{userId:null,archivedAt:new Date()}},receipt.hash));
 assert(!canRecoverGuestRequest(user,{...request,contactSnapshot:{email:'other@example.test',phone:'+8801712345679',guestReceiptHash:receipt.hash}},receipt.hash));
 assert(!canRecoverGuestRequest({...user,phone:null,contacts:[{kind:'PHONE',normalized:'bad'}]},{...request,contactSnapshot:{email:'owner@example.test'}},null,reference));
});
