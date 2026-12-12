import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  inquiryInput,
  jobPublicSchema,
  projectPublicSchema,
  serviceInput,
  servicePublicSchema,
} from "../lib/business/validation.ts";
import { hasAccess } from "../lib/business/access.ts";

const dummyImage = {
  src: "/images/home.jpg",
  alt: { en: "Dummy architectural visual", bn: "" },
  kind: "verified",
};

test("WBS 6.1: servicePublicSchema, serviceInput, and SERVICE_BOOKING inquiryInput", () => {
  const editorial = {
    slug: "smart-lighting-audit",
    name: { en: "Smart Lighting Audit", bn: "" },
    description: { en: "On-site architectural lighting review.", bn: "" },
    scope: [{ en: "Room-by-room lux check", bn: "" }],
    areas: ["lighting"],
    image: dummyImage,
    status: "published",
  };
  assert.equal(servicePublicSchema.safeParse(editorial).success, true);
  assert.equal(
    serviceInput.safeParse({
      revision: 0,
      categoryId: "cat-lighting",
      editorial,
      relatedProductIds: ["prod-1"],
    }).success,
    true,
  );

  const validBooking = inquiryInput.safeParse({
    idempotencyKey: "11111111-1111-4111-8111-111111111111",
    kind: "SERVICE_BOOKING",
    name: "Test Visitor",
    email: "visitor@example.test",
    phone: "+8801711000000",
    address: "Dhaka",
    requirements: "Need lighting audit for 2400 sqft apartment.",
    preferredCommunication: "phone",
    items: [],
    serviceSlugs: ["smart-lighting-audit"],
    website: "",
    consent: true,
  });
  assert.equal(validBooking.success, true);

  const rejectedHoneypot = inquiryInput.safeParse({
    idempotencyKey: "11111111-1111-4111-8111-111111111111",
    kind: "SERVICE_BOOKING",
    name: "Bot",
    email: "",
    phone: "+8801711000000",
    address: "",
    requirements: "Spam",
    preferredCommunication: "phone",
    items: [],
    serviceSlugs: ["smart-lighting-audit"],
    website: "https://spam.invalid",
    consent: true,
  });
  assert.equal(rejectedHoneypot.success, false);
});

test("WBS 6.2: projectPublicSchema supports client, scope, deliverables and stays backwards-compatible", () => {
  const baseProject = {
    slug: "gulshan-residence",
    name: { en: "Gulshan Residence", bn: "" },
    category: { en: "Residential", bn: "" },
    location: { en: "Gulshan, Dhaka", bn: "" },
    cover: dummyImage,
    gallery: [dummyImage],
    description: { en: "Completed lighting and automation setup.", bn: "" },
    areas: ["lighting", "automation"],
    status: "published",
    contentKind: "completed-project",
  };

  assert.equal(projectPublicSchema.safeParse(baseProject).success, true);

  const detailedProject = {
    ...baseProject,
    client: { en: "Dummy Client Ltd", bn: "" },
    scope: [{ en: "Architectural dimming & scenes", bn: "" }],
    deliverables: [{ en: "As-built wiring schedule", bn: "" }],
  };
  assert.equal(projectPublicSchema.safeParse(detailedProject).success, true);

  assert.equal(
    projectPublicSchema.safeParse({ ...baseProject, extraField: "nope" }).success,
    false,
  );
});

test("WBS 6.3 & 7.5: jobPublicSchema, CV upload rules, private storage, and RBAC", () => {
  const openJob = {
    slug: "lighting-engineer",
    title: { en: "Lighting Engineer", bn: "" },
    team: { en: "Engineering", bn: "" },
    location: { en: "Dhaka", bn: "" },
    description: { en: "Design architectural lighting layouts.", bn: "" },
    responsibilities: [{ en: "Prepare CAD lighting plans", bn: "" }],
    requirements: [{ en: "2+ years experience", bn: "" }],
    status: "published",
    applicationsOpen: true,
  };
  assert.equal(jobPublicSchema.safeParse(openJob).success, true);

  const customer = {
    id: "u1",
    active: true,
    kind: "CUSTOMER",
    root: false,
    customerOnly: true,
    roles: ["CUSTOMER"],
    allowed: [],
    denied: [],
  };
  const staff = {
    id: "u2",
    active: true,
    kind: "STAFF",
    root: false,
    customerOnly: false,
    roles: ["STAFF"],
    allowed: ["applications.view", "applications.export"],
    denied: [],
  };
  const admin = {
    id: "u3",
    active: true,
    kind: "ADMIN",
    root: false,
    customerOnly: false,
    roles: ["ADMIN"],
    allowed: [],
    denied: [],
  };
  assert.equal(hasAccess(customer, "applications.view"), false);
  assert.equal(hasAccess(customer, "applications.export"), false);
  assert.equal(hasAccess(staff, "applications.view"), false);
  assert.equal(hasAccess(staff, "applications.export"), false);
  assert.equal(hasAccess(admin, "applications.view"), true);
  assert.equal(hasAccess(admin, "applications.export"), true);

  const resumeUploadSrc = readFileSync(
    resolve("lib/server/resume-upload.ts"),
    "utf8",
  );
  assert.match(resumeUploadSrc, /2\*1024\*1024/);
  assert.match(resumeUploadSrc, /file\.name\.toLowerCase\(\)\.endsWith\('\.pdf'\)/);
  assert.match(resumeUploadSrc, /file\.type!=='application\/pdf'/);
  assert.match(resumeUploadSrc, /PDF_RESUME_REQUIRED/);
  assert.match(resumeUploadSrc, /%PDF-/);
  assert.match(resumeUploadSrc, /%%EOF/);
  assert.match(resumeUploadSrc, /status='QUARANTINED'/);
  assert.match(resumeUploadSrc, /'resumes\/'\+randomUUID\(\)\+'\.'\+extension/);
  assert.match(resumeUploadSrc, /visibility:'PRIVATE'/);

  const mediaRouteSrc = readFileSync(
    resolve("app/api/media/[id]/route.ts"),
    "utf8",
  );
  assert.match(mediaRouteSrc, /authorize\('applications\.view'/);
  assert.match(mediaRouteSrc, /authorize\('applications\.export'/);
  assert.match(mediaRouteSrc, /default-src 'none'; sandbox/);
});
