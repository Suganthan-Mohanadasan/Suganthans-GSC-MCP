// Platform properties: listing them, naming them, and keeping the website only tools off them.
import test from "node:test";
import assert from "node:assert/strict";
import { withSiteUrl } from "../dist/auth.js";
import { assertNotPlatformProperty, explainPropertyError, isPlatformProperty, pickerRank, platformName, propertyType } from "../dist/platform.js";
import { describeProperty, listProperties } from "../dist/tools/list-properties.js";
import { inspectUrl } from "../dist/inspection.js";
import { listSitemaps, submitSitemap } from "../dist/tools/submit-sitemap.js";

// What sites.list returned on 15 Dec 2026 for an account with three claimed profiles.
const LISTED = [
  { siteUrl: "sc-creator-profile:youtube.com/channel/abc123", permissionLevel: "siteOwner", platformProperty: { platform: "youtube", handle: "examplechannel" } },
  { siteUrl: "https://www.example.com/", permissionLevel: "siteFullUser" },
  { siteUrl: "sc-creator-profile:twitter.com/example", permissionLevel: "siteOwner", platformProperty: { platform: "x", handle: "example" } },
  { siteUrl: "sc-domain:example.com", permissionLevel: "siteOwner" },
  { siteUrl: "sc-creator-profile:instagram.com/example", permissionLevel: "siteUnverifiedUser", platformProperty: { platform: "instagram", handle: "example" } },
  { siteUrl: "sc-creator-profile:tiktok.com/@nohandle", permissionLevel: "siteOwner", platformProperty: { platform: "TIKTOK" } },
  { permissionLevel: "siteOwner" },
];

test("property types and platform names", () => {
  assert.equal(isPlatformProperty("sc-creator-profile:twitter.com/example"), true);
  assert.equal(isPlatformProperty("sc-domain:example.com"), false);
  assert.equal(isPlatformProperty(undefined), false);
  assert.deepEqual(["sc-domain:example.com", "https://www.example.com/", "sc-creator-profile:youtube.com/channel/abc"].map(propertyType), ["domain", "url_prefix", "platform"]);
  assert.deepEqual(["youtube", "INSTAGRAM", "TikTok", "x", "threads", undefined].map(platformName), ["YouTube", "Instagram", "TikTok", "X", "threads", undefined]);
});

test("setup offers a verified website first, whatever order Google lists properties in", () => {
  const sorted = LISTED.filter((s) => s.siteUrl)
    .sort((a, b) => pickerRank(a.siteUrl, a.permissionLevel) - pickerRank(b.siteUrl, b.permissionLevel))
    .map((s) => s.siteUrl);
  assert.deepEqual(sorted, [
    "https://www.example.com/",
    "sc-domain:example.com",
    "sc-creator-profile:youtube.com/channel/abc123",
    "sc-creator-profile:twitter.com/example",
    "sc-creator-profile:tiktok.com/@nohandle",
    "sc-creator-profile:instagram.com/example",
  ]);
  assert.equal(pickerRank("https://unverified.example/", "siteUnverifiedUser"), 2);
});

test("a 403 on a platform property is explained, and every other error is left alone", () => {
  const forbidden = Object.assign(new Error("User does not have sufficient permission for site 'sc-creator-profile:instagram.com/example'."), { code: 403 });
  const explained = explainPropertyError(forbidden, "sc-creator-profile:instagram.com/example");
  assert.notEqual(explained, forbidden);
  assert.match(explained.message, /^Google refused access to sc-creator-profile:instagram\.com\/example\. /);
  assert.match(explained.message, /not verified|before the account is verified/);
  assert.match(explained.message, /Run list_properties/);
  assert.match(explained.message, /Google's message: User does not have sufficient permission/);
  // googleapis sometimes reports the status as a string, or only on the response.
  assert.match(explainPropertyError(Object.assign(new Error("Forbidden"), { code: "403" }), "sc-creator-profile:twitter.com/example").message, /^Google refused access/);
  assert.match(explainPropertyError(Object.assign(new Error("Forbidden"), { response: { status: 403 } }), "sc-creator-profile:twitter.com/example").message, /^Google refused access/);
  // A website property keeps Google's own message, and so does any other failure on a platform property.
  assert.equal(explainPropertyError(forbidden, "sc-domain:example.com"), forbidden);
  assert.equal(explainPropertyError(forbidden, undefined), forbidden);
  const bad = Object.assign(new Error("Request contains an invalid argument."), { code: 400 });
  assert.equal(explainPropertyError(bad, "sc-creator-profile:twitter.com/example"), bad);
  const odd = "a string, not an error";
  assert.equal(explainPropertyError(odd, "sc-creator-profile:twitter.com/example"), odd);
});

test("list_properties puts websites first and says which accounts cannot be queried", async () => {
  const r = await listProperties(async () => LISTED);
  assert.equal(r.total, 6, "the entry with no siteUrl is dropped");
  assert.deepEqual(r.properties.map((p) => p.type), ["domain", "url_prefix", "platform", "platform", "platform", "platform"]);
  assert.deepEqual(r.properties.map((p) => p.label), ["example.com", "https://www.example.com/", "Instagram @example", "TikTok", "X @example", "YouTube @examplechannel"]);
  assert.deepEqual(r.properties.filter((p) => !p.can_query).map((p) => p.site_url), ["sc-creator-profile:instagram.com/example"]);
  assert.equal(
    r.summary,
    "6 properties: 2 websites and 4 platform properties (Instagram @example, TikTok, X @example, YouTube @examplechannel). 1 listed but not verified, so Google returns no data for it: Instagram @example."
  );
  assert.deepEqual(describeProperty(LISTED[2]), {
    site_url: "sc-creator-profile:twitter.com/example",
    type: "platform",
    platform: "X",
    handle: "example",
    permission: "siteOwner",
    can_query: true,
    label: "X @example",
  });
  const one = await listProperties(async () => [LISTED[3]]);
  assert.equal(one.summary, "1 property: 1 website and 0 platform properties.");
});

test("website only tools stop at a platform property before calling Google", async () => {
  // The guard reads the property for the call, so it needs a configured server to exist.
  process.env.GSC_SITE_URL = "sc-domain:example.com";
  process.env.GSC_AUTH_MODE = "oauth";
  const onX = (fn) => withSiteUrl("sc-creator-profile:twitter.com/example", fn);
  await assert.rejects(onX(() => inspectUrl("https://x.com/example")), /URL Inspection is not available for platform properties/);
  await assert.rejects(onX(() => listSitemaps()), /The sitemaps list is not available for platform properties/);
  assert.throws(() => onX(() => assertNotPlatformProperty("This")), /sc-creator-profile:twitter\.com\/example supports the search performance tools only/);
  assert.doesNotThrow(() => assertNotPlatformProperty("This"), "a website property passes");
});
