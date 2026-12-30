import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

test("Blogger XML theme has valid structure, AdSense slots, and mandatory legal links", () => {
  const xmlPath = path.join(process.cwd(), "themes", "blogger-adsense-pro.xml");
  const xml = fs.readFileSync(xmlPath, "utf8");

  assert.ok(xml.startsWith('<?xml version="1.0" encoding="UTF-8" ?>'), "Must start with XML declaration");
  assert.ok(xml.includes("<b:skin><![CDATA[") && xml.includes("]]></b:skin>"), "Must contain valid b:skin CDATA");
  assert.ok(xml.includes("id='ad-header-top'"), "Must contain header AdSense slot");
  assert.ok(xml.includes("id='ad-below-post'"), "Must contain below-post AdSense slot");
  assert.ok(xml.includes("id='ad-sidebar-top'"), "Must contain sidebar AdSense slot");

  // Check balanced <b:if> / </b:if> and <b:loop> / </b:loop> tags
  const openIf = (xml.match(/<b:if\b/g) || []).length;
  const closeIf = (xml.match(/<\/b:if>/g) || []).length;
  assert.equal(openIf, closeIf, "Balanced <b:if> tags");

  const openLoop = (xml.match(/<b:loop\b/g) || []).length;
  const closeLoop = (xml.match(/<\/b:loop>/g) || []).length;
  assert.equal(openLoop, closeLoop, "Balanced <b:loop> tags");

  // Verify mandatory AdSense legal footer links
  for (const slug of [
    "p/about-us.html",
    "p/contact-us.html",
    "p/privacy-policy.html",
    "p/terms-of-service.html",
    "p/editorial-policy.html"
  ]) {
    assert.ok(xml.includes(slug), `Footer must link to ${slug}`);
  }
});
