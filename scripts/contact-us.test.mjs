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
    "en",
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
  assert.deepEqual(validateContactInquiryFields(validFields, "en"), {});

  const payload = buildContactInquiryPayload(validFields, randomUUID());
  const parsed = inquiryInput.safeParse(payload);
  assert.equal(parsed.success, true);
  assert.equal(payload.kind, "ENQUIRY");

  const extracted = parseContactRequirements(payload.requirements);
  assert.equal(extracted.topic, "Lighting or smart-home project");
  assert.equal(extracted.message, validFields.message);

  assert.match(contactErrorMessage("REQUEST_LIMIT_REACHED", "en"), /Too many messages/i);
  assert.match(contactErrorMessage("REQUEST_SUBMISSION_NOT_CONFIGURED", "en"), /phone, WhatsApp, or email/);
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

