import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  shouldSkipForDailyTarget,
  collectSiblingHistory
} from "../scripts/run-autopost.mjs";
import { buildPairConfigs } from "../scripts/create-pair.mjs";
import { evaluateArticleQuality } from "../src/generator/quality-gate.mjs";
import { discoverCandidateTopics } from "../src/discovery/topic-finder.mjs";

test("Daily target stops Long-Term blog at 3/day while allowing Short-Term up to 5/day", () => {
  const now = new Date("2026-12-30T18:00:00.000Z");
  const threeToday = [
    { publishedAt: "2026-12-30T14:20:00.000Z" },
    { publishedAt: "2026-12-30T16:50:00.000Z" },
    { publishedAt: "2026-12-30T17:10:00.000Z" },
    { publishedAt: "2026-12-29T19:00:00.000Z" }
  ];

  const longCheck = shouldSkipForDailyTarget({ dailyTarget: 3 }, threeToday, now);
  assert.equal(longCheck.skip, true);
  assert.equal(longCheck.publishedToday, 3);

  const shortCheck = shouldSkipForDailyTarget({ dailyTarget: 5 }, threeToday, now);
  assert.equal(shortCheck.skip, false);
  assert.equal(shortCheck.publishedToday, 3);
});

test("Cross-blog deduplication blocks topics already published by sibling in same pairId", async () => {
  const allBlogs = [
    { id: "tech-resolve-hq", pairId: "week-01-tech-ai" },
    { id: "viewstack-fast", pairId: "week-01-tech-ai" },
    { id: "other-niche", pairId: "week-02-smart-home" }
  ];
  const history = {
    blogs: {
      "tech-resolve-hq": [
        { title: "Best Free AI PDF Summarizers Without Page Limits", topic: "free ai pdf summarizer no limit" }
      ],
      "other-niche": [{ title: "Solar panel cost calculator", topic: "solar panel cost calculator" }]
    }
  };

  const siblings = collectSiblingHistory(allBlogs[1], allBlogs, history);
  assert.equal(siblings.length, 1);

  const pillar = {
    id: "free-ai-tools",
    seedQueries: ["free ai pdf summarizer no limit", "best free ai voice generator realistic"]
  };
  const candidates = await discoverCandidateTopics(allBlogs[1], pillar, [], siblings);
  assert.equal(
    candidates.some((c) => c.toLowerCase() === "free ai pdf summarizer no limit"),
    false,
    "Sibling topic must be filtered out"
  );
});

test("Fast-Cash XML theme includes all 4 hybrid ad zones (Adsterra, Monetag, Adcash, CPA) and balanced tags", () => {
  const xmlPath = path.join(process.cwd(), "themes", "blogger-fastcash-pro.xml");
  const xml = fs.readFileSync(xmlPath, "utf8");

  assert.ok(xml.startsWith('<?xml version="1.0" encoding="UTF-8" ?>'));
  assert.ok(xml.includes("xmlns:expr='http://www.google.com/2005/gml/expr'"));
  for (const zone of [
    "id='ad-adsterra-top'",
    "id='ad-monetag-below-post'",
    "id='ad-adcash-sidebar'",
    "id='ad-cpa-featured'"
  ]) {
    assert.ok(xml.includes(zone), `Missing hybrid ad zone: ${zone}`);
  }

  const openIf = (xml.match(/<b:if\b/g) || []).length;
  const closeIf = (xml.match(/<\/b:if>/g) || []).length;
  assert.equal(openIf, closeIf);
});

test("Short-Term Quality Gate approves compliant 1,000-word article at 100/100 and create-pair builds valid twin configs", () => {
  const filler = Array.from({ length: 42 }, (_, i) =>
    `<p>Tool ${i + 1} runs directly inside Chrome without sign-up walls, exports clean PDF files in seconds, and works reliably on Windows 11 and macOS laptops.</p>`
  ).join("\n");
  const html = `
<div class="tr-bluf"><strong>Quick Answer:</strong> Use Tool A for unlimited PDFs and Tool B for instant summaries.</div>
<div class="tr-takeaways"><h3>Key Takeaways</h3><ul><li>Zero watermark exports.</li></ul></div>
<div class="tr-table-wrap"><table class="tr-table"><thead><tr><th>Tool</th><th>Free Limit</th></tr></thead><tbody><tr><td>Tool A</td><td>Unlimited</td></tr></tbody></table></div>
${filler}
<script type="application/ld+json">{"@context":"https://schema.org","@type":"FAQPage","mainEntity":[{"@type":"Question","name":"Is it free?","acceptedAnswer":{"@type":"Answer","text":"Yes."}},{"@type":"Question","name":"Need account?","acceptedAnswer":{"@type":"Answer","text":"No."}}]}</script>`;

  const report = evaluateArticleQuality(html, { minScore: 85, minWords: 900 });
  assert.equal(report.passed, true);
  assert.equal(report.score, 100);

  const pair = buildPairConfigs({
    pairId: "week-02-smart-home",
    theme: "Smart Home Energy",
    longName: "VoltWiseHome",
    shortName: "QuickHomeFix"
  });
  assert.equal(pair.longConfig.track, "long-term");
  assert.equal(pair.longConfig.dailyTarget, 3);
  assert.equal(pair.shortConfig.track, "short-term");
  assert.equal(pair.shortConfig.dailyTarget, 5);
  assert.equal(pair.longConfig.pairId, pair.shortConfig.pairId);
});
