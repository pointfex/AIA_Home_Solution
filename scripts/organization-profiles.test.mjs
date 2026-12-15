import test from "node:test";
import assert from "node:assert/strict";
import { contentInput } from "../lib/business/validation.ts";
import { organizationProfileType } from "../lib/business/organization-profiles.ts";

function profileDraft(type, profile = {}, overrides = {}) {
  const slug = `${type}-northstar-residences`;
  return {
    slug,
    kind: "PAGE",
    revision: 0,
    title: { en: "Northstar Residences", bn: "" },
    body: {
      en: { copy: {}, hiddenSections: [], organizationProfile: { type, ...profile } },
      bn: {},
    },
    seo: { en: { title: "Northstar Residences", description: "A sample relationship." }, bn: { title: "", description: "" } },
    ...overrides,
  };
}

test("client and partner profiles validate with optional, removable local photos", () => {
  for (const type of ["client", "partner"]) {
    const withoutPhoto=contentInput.safeParse(profileDraft(type));
    assert.equal(withoutPhoto.success, true, JSON.stringify(withoutPhoto.error?.issues));
    const withPhoto = contentInput.parse(profileDraft(type, { photoUrl: "/api/media/media_123" }));
    assert.equal(withPhoto.body.en.organizationProfile.photoUrl, "/api/media/media_123");
    for (const photoUrl of ["", null]) {
      const cleared = contentInput.parse(profileDraft(type, { photoUrl }));
      assert.equal(cleared.body.en.organizationProfile.photoUrl, undefined);
    }
  }
});

test("organization profiles require a name and reject unsafe photos, websites, and entry kinds", () => {
  assert.equal(contentInput.safeParse(profileDraft("client", {}, { title: { en: "", bn: "" } })).success, false);
  assert.equal(contentInput.safeParse(profileDraft("partner", { photoUrl: "https://example.com/logo.webp" })).success, false);
  assert.equal(contentInput.safeParse(profileDraft("partner", { website: "http://example.com" })).success, false);
  assert.equal(contentInput.safeParse(profileDraft("partner", {}, { kind: "PROJECT" })).success, false);
  const legacyClient = profileDraft("client");
  delete legacyClient.body.en.organizationProfile;
  legacyClient.slug = "partner-existing-client";
  const legacyResult=contentInput.safeParse(legacyClient);
  assert.equal(legacyResult.success, true, JSON.stringify(legacyResult.error?.issues));
});

test("legacy partner-prefixed pages stay Clients while explicitly typed pages stay distinct", () => {
  assert.equal(organizationProfileType("partner-existing-client"), "client");
  assert.equal(organizationProfileType("client-new", "client"), "client");
  assert.equal(organizationProfileType("partner-new", "partner"), "partner");
  assert.equal(organizationProfileType("about"), null);
});
