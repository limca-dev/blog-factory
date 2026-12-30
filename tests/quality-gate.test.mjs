import test from "node:test";
import assert from "node:assert/strict";
import { evaluateArticleQuality } from "../src/generator/quality-gate.mjs";
import { applyAffiliateLinks } from "../src/generator/affiliate-linker.mjs";

function makeCompliantArticleHtml({ extraParagraphs = 46, includeInternalLink = true } = {}) {
  const filler = Array.from({ length: extraParagraphs }, (_, i) =>
    `<p>Step ${i + 1} verifies the local network adapter settings in Windows 11 using PowerShell commands and checks whether the cached resolver entry returns the expected IPv4 address without timing out on port 53.</p>`
  ).join("\n");

  const internalLink = includeInternalLink
    ? `<p>If your browser still fails to connect, read our <a href="https://techresolvehq.blogspot.com/2026/12/windows-update-fix.html">Windows Update Error 0x80070005 guide</a> next.</p>`
    : "";

  return `
<figure class="tr-cover"><img src="https://cdn.jsdelivr.net/gh/user/repo@main/public/covers/test.png" alt="Fix DNS Error" width="1200" height="675" /></figure>
<p>You open Chrome before a client call, and every tab crashes with DNS_PROBE_FINISHED_NXDOMAIN. Flushing the local resolver cache and switching to Cloudflare 1.1.1.1 fixes it in under two minutes.</p>
<div class="tr-bluf"><strong>Quick Answer:</strong> Run ipconfig /flushdns in an elevated Command Prompt, restart the DNS Client service, and set your IPv4 DNS servers to 1.1.1.1 and 8.8.8.8.</div>
<div class="tr-takeaways"><h3>Key Takeaways</h3><ul><li>Flush stale cache entries first.</li><li>Switch away from ISP DNS resolvers.</li></ul></div>
<h2>Compare Public DNS Resolvers</h2>
<div class="tr-table-wrap"><table class="tr-table"><thead><tr><th>Provider</th><th>Primary IP</th><th>Privacy</th></tr></thead><tbody><tr><td>Cloudflare</td><td>1.1.1.1</td><td>No-log policy</td></tr><tr><td>Google DNS</td><td>8.8.8.8</td><td>Global Anycast</td></tr></tbody></table></div>
${internalLink}
${filler}
<p>Teams comparing cloud automation often evaluate Make.com alongside self-hosted tools to cut monthly SaaS bills.</p>
<h2>Frequently Asked Questions</h2>
<h3>Does flushing DNS delete browser bookmarks?</h3>
<p>No. Flushing DNS only clears temporary domain-to-IP lookups stored by Windows.</p>
<h3>Is 1.1.1.1 free for commercial offices?</h3>
<p>Yes. Cloudflare public resolver is free for both personal and business networks.</p>
<script type="application/ld+json">
{
  "@context": "https://schema.org",
  "@graph": [
    { "@type": "TechArticle", "headline": "Fix DNS_PROBE_FINISHED_NXDOMAIN" },
    {
      "@type": "FAQPage",
      "mainEntity": [
        { "@type": "Question", "name": "Does flushing DNS delete browser bookmarks?", "acceptedAnswer": { "@type": "Answer", "text": "No." } },
        { "@type": "Question", "name": "Is 1.1.1.1 free for commercial offices?", "acceptedAnswer": { "@type": "Answer", "text": "Yes." } }
      ]
    }
  ]
}
</script>`;
}

test("Quality Gate approves a compliant 1,400+ word article with score 100/100", () => {
  const html = makeCompliantArticleHtml();
  const report = evaluateArticleQuality(html, {
    minScore: 85,
    minWords: 1400,
    siteHost: "techresolvehq.blogspot.com",
    requireInternalLinks: true
  });

  assert.equal(report.passed, true);
  assert.equal(report.score, 100);
  assert.equal(report.issues.length, 0);
});

test("Quality Gate deducts -25 pts and rejects banned AI clichés", () => {
  const html =
    makeCompliantArticleHtml() +
    `<p>In today's digital landscape, we delve into this game-changer. It's not just a fix — it's a revolution.</p>`;
  const report = evaluateArticleQuality(html, {
    minScore: 85,
    minWords: 1400,
    siteHost: "techresolvehq.blogspot.com",
    requireInternalLinks: true
  });

  assert.equal(report.passed, false);
  assert.equal(report.score, 75);
  assert.ok(report.issues.some((i) => i.rule === "anti-ai-writing" && i.penalty === -25));
});

test("Quality Gate deducts -20 for missing rich blocks and -15 for missing internal links", () => {
  const html = makeCompliantArticleHtml({ includeInternalLink: false })
    .replace(/<table[\s\S]*?<\/table>/i, "")
    .replace(/<script[\s\S]*?<\/script>/i, "");

  const report = evaluateArticleQuality(html, {
    minScore: 85,
    minWords: 1400,
    siteHost: "techresolvehq.blogspot.com",
    requireInternalLinks: true
  });

  assert.equal(report.passed, false);
  assert.equal(report.score, 65);
  assert.ok(report.issues.some((i) => i.rule === "geo-seo-structure" && i.penalty === -20));
  assert.ok(report.issues.some((i) => i.rule === "internal-linking" && i.penalty === -15));
});

test("Affiliate linker injects sponsored link and FTC disclosure only when active", () => {
  const html = makeCompliantArticleHtml();
  const inactiveResult = applyAffiliateLinks(html, {
    disclosureHtml: `<aside class="tr-disclosure">Disclosure</aside>`,
    partners: [{ name: "Make", keywords: ["Make.com"], affiliateUrl: "", active: false }]
  });
  assert.equal(inactiveResult.affiliateCount, 0);
  assert.equal(inactiveResult.html.includes("tr-disclosure"), false);

  const activeResult = applyAffiliateLinks(html, {
    disclosureHtml: `<aside class="tr-disclosure">Disclosure</aside>`,
    partners: [
      {
        name: "Make",
        keywords: ["Make.com"],
        affiliateUrl: "https://www.make.com/en/register?pc=example",
        active: true
      }
    ]
  });
  assert.equal(activeResult.affiliateCount, 1);
  assert.ok(activeResult.html.includes('rel="sponsored noopener noreferrer"'));
  assert.ok(activeResult.html.includes("tr-disclosure"));
});
