import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import {
  buildContactInquiryPayload,
  contactErrorMessage,
  parseContactRequirements,
  parseGoogleMapsCoordinates,
  phoneHref,
  validateContactInquiryFields,
} from "../lib/business/contact-inquiry.ts";
import { hasAccess } from "../lib/business/access.ts";
import { canOpenModule } from "../lib/business/workspace-access.ts";
import { inquiryInput, officeLocationSchema } from "../lib/business/validation.ts";

test("Contact inquiry validation, payload shaping, and server schema compatibility", () => {
  const invalid = validateContactInquiryFields(
    {
      name: "A",
      phone: "123",
      email: "a..b@example.com",
      topic: "general",
      preferredCommunication: "email",
      message: "Short",
      consent: false,
    },
  );
  assert.ok(invalid.name);
  assert.ok(invalid.phone);
  assert.ok(invalid.email);
  assert.ok(invalid.message);
  assert.ok(invalid.consent);

  const validFields = {
    name: "Tariq Mahmud",
    phone: "+880 1711-000000",
    email: "tariq@example.com",
    topic: "project",
    preferredCommunication: "whatsapp",
    message: "Looking for smart lighting consultation for a 2400 sqft apartment.",
    consent: true,
  };
  assert.deepEqual(validateContactInquiryFields(validFields), {});

  const payload = buildContactInquiryPayload(validFields, randomUUID());
  const parsed = inquiryInput.safeParse(payload);
  assert.equal(parsed.success, true);
  assert.equal(payload.kind, "ENQUIRY");

  const extracted = parseContactRequirements(payload.requirements);
  assert.equal(extracted.topic, "Lighting or smart-home project");
  assert.equal(extracted.message, validFields.message);

  assert.match(contactErrorMessage("REQUEST_LIMIT_REACHED"), /Too many messages/i);
  assert.match(contactErrorMessage("REQUEST_SUBMISSION_NOT_CONFIGURED"), /phone, WhatsApp, or email/);
});

test("Google Maps URL coordinate extraction and phone href formatting", () => {
  assert.deepEqual(
    parseGoogleMapsCoordinates("https://www.google.com/maps/place/Dhaka/@23.8103,90.4125,17z"),
    { latitude: 23.8103, longitude: 90.4125 },
  );
  assert.deepEqual(
    parseGoogleMapsCoordinates("https://maps.google.com/?q=23.7925,90.4078"),
    { latitude: 23.7925, longitude: 90.4078 },
  );
  assert.deepEqual(
    parseGoogleMapsCoordinates("https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d3650!2d90.4125!3d23.8103!2m3"),
    { latitude: 23.8103, longitude: 90.4125 },
  );
  assert.equal(parseGoogleMapsCoordinates("https://www.google.com/maps/%E0%A4%A"), null);
  assert.equal(parseGoogleMapsCoordinates("https://www.google.evil.com/@23.81,90.41"), null);
  assert.equal(parseGoogleMapsCoordinates("https://evil.example/@23.81,90.41"), null);
  assert.equal(parseGoogleMapsCoordinates("https://www.google.com/maps/@99.0,200.0,15z"), null);

  assert.equal(phoneHref("+880 1711-000000"), "tel:+8801711000000");
  assert.equal(phoneHref("123+45678"), "tel:12345678");
  assert.equal(phoneHref("12"), null);

  assert.equal(
    officeLocationSchema.safeParse({
      address: "Banani, Dhaka",
      phone: "+8801711000000",
      whatsapp: "+8801711000000",
      email: "hello@aiahomesolution.com",
      coordinates: { latitude: 23.7925, longitude: 90.4078 },
    }).success,
    true,
  );
});

test("Admin and Staff can both view the requests inbox", () => {
  const admin = {
    id: "admin-1",
    active: true,
    root: false,
    customerOnly: false,
    kind: "ADMIN",
    roles: ["Admin"],
    allowed: [],
    denied: [],
  };
  const staff = {
    id: "staff-1",
    active: true,
    root: false,
    customerOnly: false,
    kind: "STAFF",
    roles: ["Staff"],
    allowed: ["requests.view"],
    denied: [],
  };
  assert.equal(hasAccess(admin, "requests.view"), true);
  assert.equal(canOpenModule(admin, "requests"), true);
  assert.equal(hasAccess(staff, "requests.view"), true);
  assert.equal(canOpenModule(staff, "requests"), true);
  assert.equal(hasAccess(staff, "requests.update"), false);
});


test("Request date filters include complete Dhaka days and reject invalid ranges", async () => {
  const { requestDateRange } = await import('../lib/business/request-inbox.ts');
  const range = requestDateRange('2026-12-12','2026-12-12');
  assert.equal(range.gte.toISOString(),'2026-12-11T18:00:00.000Z');
  assert.equal(range.lt.toISOString(),'2026-12-12T18:00:00.000Z');
  assert.deepEqual(requestDateRange('',''),{});
  assert.equal(requestDateRange('','2026-12-12').gte,undefined);
  for (const [from,to] of [['2026-02-30',''],['bad',''],['2026-12-13','2026-12-12']]) assert.throws(()=>requestDateRange(from,to),RangeError);
});

test("Request details separate the generated preferences without losing customer prose", async () => {
  const { parseRequestRequirements } = await import('../lib/business/request-inbox.ts');
  const suffix = 'Purpose: quotation\nMeeting: contact\nTime: flexible\nAlternative: \nServices: ';
  assert.equal(parseRequestRequirements('\n\n'+suffix).message,'');
  const parsed = parseRequestRequirements('Please quote.\nKeep this line.\n'+suffix);
  assert.equal(parsed.message,'Please quote.\nKeep this line.');
  assert.deepEqual(parsed.preferences,[{label:'Purpose',value:'quotation'},{label:'Contact preference',value:'contact'}]);
  const raw = 'Purpose: I need a lamp\nMeeting: discuss later';
  assert.equal(parseRequestRequirements(raw).message,raw);
});


test("request linking uses submitted contacts and replaces previous customer items", async()=>{
 const {requestToQuotation}=await import('../lib/business/request-inbox.ts');
 const {emptyQuotation}=await import('../lib/business/documents.ts');
 const base={...emptyQuotation(),client:'Previous client',attention:'Old contact',phone:'old',address:'Old address',terms:'Keep terms'};
 const source={reference:'REQ-OLD',requirements:'Install pendants',contactSnapshot:{name:'Submitted client',phone:'01700123456',email:'[protected identity]client@example.test',address:'Site address'},guest:{name:'Changed guest',phone:'old',email:'old@example.test'},items:[{id:'item-1',quantity:'3',descriptionSnapshot:{name:{en:'Pendant',bn:'পেন্ডেন্ট'}}}]};
 const result=requestToQuotation(base,source,'bn');
 assert.equal(result.client,'Submitted client');assert.equal(result.phone,'01700123456');assert.equal(result.email,'client@example.test');assert.equal(result.address,'Site address');assert.equal(result.attention,'');assert.equal(result.terms,'Keep terms');
 assert.deepEqual(result.items,[{id:'item-1',code:'',description:'পেন্ডেন্ট',quantity:'3',unit:'pcs',unitPrice:'0'}]);
 assert.match(result.notes,/REQ-OLD/);
 const message=requestToQuotation(base,{...source,contactSnapshot:{},guest:null,items:[]},'en');
 assert.equal(message.client,'');assert.equal(message.phone,'');assert.equal(message.address,'');assert.equal(message.items[0].description,'Install pendants');assert.equal(message.items[0].unitPrice,'0');
 assert.equal(source.contactSnapshot.name,'Submitted client');
});

test("Request status filtering and sorting prioritize active/recent items and reject invalid options", async () => {
  const { requestOrderBy, requestStatusFilter } = await import("../lib/business/request-inbox.ts");
  assert.equal(requestStatusFilter("", ""), undefined);
  assert.deepEqual(requestStatusFilter("", "true"), { notIn: ["COMPLETED", "CANCELLED"] });
  assert.deepEqual(requestStatusFilter("ACTIVE", ""), { notIn: ["COMPLETED", "CANCELLED"] });
  assert.equal(requestStatusFilter("PENDING_REVIEW", ""), "PENDING_REVIEW");
  assert.equal(requestStatusFilter("COMPLETED", ""), "COMPLETED");
  assert.throws(() => requestStatusFilter("UNKNOWN", ""), RangeError);

  assert.deepEqual(requestOrderBy(""), [{ status: "asc" }, { createdAt: "desc" }, { id: "asc" }]);
  assert.deepEqual(requestOrderBy("status"), [{ status: "asc" }, { createdAt: "desc" }, { id: "asc" }]);
  assert.deepEqual(requestOrderBy("recent"), [{ createdAt: "desc" }, { id: "asc" }]);
  assert.deepEqual(requestOrderBy("updated"), [{ updatedAt: "desc" }, { id: "asc" }]);
  assert.deepEqual(requestOrderBy("oldest"), [{ createdAt: "asc" }, { id: "asc" }]);
  assert.throws(() => requestOrderBy("bad-sort"), RangeError);
});
