import { evaluateArticleQuality, BANNED_AI_PHRASES } from "./quality-gate.mjs";
import { applyAffiliateLinks } from "./affiliate-linker.mjs";
import { escapeHtml } from "../utils/slug.mjs";

const MODEL_NAME = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
const GEMINI_ENDPOINT = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL_NAME}:generateContent`;

async function callGeminiWithRetry(apiKey, prompt, { jsonMode = false, retries = 5 } = {}) {
  let lastError = null;
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      const res = await fetch(`${GEMINI_ENDPOINT}?key=${encodeURIComponent(apiKey)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ role: "user", parts: [{ text: prompt }] }],
          generationConfig: {
            temperature: jsonMode ? 0.4 : 0.65,
            maxOutputTokens: 8192,
            ...(jsonMode ? { responseMimeType: "application/json" } : {})
          }
        })
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(`Gemini API HTTP ${res.status}: ${data?.error?.message || JSON.stringify(data)}`);
      }
      const text = data?.candidates?.[0]?.content?.parts
        ?.map((p) => p.text || "")
        .join("")
        .trim();
      if (!text) throw new Error("Empty response from Gemini API");
      return text;
    } catch (err) {
      lastError = err;
      const waitMs = attempt * 4000;
      console.warn(`[Gemini] Attempt ${attempt}/${retries} failed: ${err.message}. Retrying in ${waitMs / 1000}s...`);
      await new Promise((r) => setTimeout(r, waitMs));
    }
  }
  throw lastError;
}

function stripCodeFences(raw) {
  return String(raw || "")
    .replace(/^```(?:html|json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
}

/**
 * Stage 1 — Architect (jobs-to-be-done + viral-hooks + geo-optimizer)
 * Picks the highest-value topic, scores 5 headline hooks, and produces a structured JSON blueprint.
 */
async function generateBlueprint(ai, { blogConfig, pillar, candidateTopics, existingPosts }) {
  const existingList = existingPosts
    .slice(0, 15)
    .map((p) => `- "${p.title}" -> ${p.url}`)
    .join("\n");

  const prompt = `You are a senior US technical SEO architect & conversion strategist for "${blogConfig.brandName}" (${blogConfig.targetMarket}).
Pillar: "${pillar.label}" (${pillar.badgeText}).

Candidate topics discovered from real US search queries:
${candidateTopics.map((t, i) => `${i + 1}. ${t}`).join("\n")}

Existing published articles on this blog (for internal linking & avoiding duplicates):
${existingList || "(None yet — this is one of the first pillar articles)"}

TASK (apply jobs-to-be-done + viral-hooks + geo-optimizer):
1. Select the single best candidate topic with the highest commercial CPC/RPM potential and clear problem-solving search intent.
2. Write the reader's Job-to-be-Done statement ("When [situation], I want to [action], so I can [outcome]").
3. Generate 5 headline candidates (50-65 chars, high CTR, zero clickbait) scored 1-15 on Clarity+Specificity+Urgency, and pick the winning title.
4. Write a crisp 45-55 word BLUF (Bottom Line Up Front) direct answer suitable for Google AI Overviews / Perplexity citations.
5. Design a rich outline (5-6 H2 sections), concrete comparison table columns + 4-5 rows of real factual data, 4 specific reader FAQs, and pick up to 3 relevant existing articles to link internally (if any exist).

Return ONLY valid JSON matching this exact schema:
{
  "selectedTopic": "string",
  "primaryKeyword": "string",
  "jtbdStatement": "string",
  "headlineCandidates": [{"title": "string", "score": 14}],
  "winningTitle": "string",
  "metaDescription": "string (140-155 chars)",
  "blufAnswer": "string (45-60 words direct answer)",
  "keyTakeaways": ["string", "string", "string", "string"],
  "h2Outline": ["string", "string", "string", "string", "string"],
  "comparisonTable": {
    "caption": "string",
    "headers": ["string", "string", "string", "string"],
    "rows": [["string", "string", "string", "string"]]
  },
  "faqs": [{"question": "string", "answer": "string"}],
  "internalLinksToInclude": [{"title": "string", "url": "string", "anchorHint": "string"}],
  "extraLabels": ["string", "string"]
}`;

  const raw = await callGeminiWithRetry(ai, prompt, { jsonMode: true });
  return JSON.parse(stripCodeFences(raw));
}

/**
 * Stage 2 — Writer (storytelling + dumbify + anti-ai-writing + copywriting + claude-seo)
 */
async function draftArticleHtml(ai, { blogConfig, pillar, blueprint, coverImageUrl }) {
  const todayIso = new Date().toISOString().slice(0, 10);
  const bannedList = BANNED_AI_PHRASES.join(", ");
  const isShortTerm = blogConfig.track === "short-term";
  const lengthRule = isShortTerm
    ? "Write 1,000 to 1,350 words (roughly 200-240 words per H2 section) — punchy, high-CTR, fast-scanning guide packed with concrete free tools, limits, direct steps, and practical trade-offs."
    : "Write 1,750 to 2,200 words (roughly 300-350 words per H2 section) of genuinely useful, concrete technical guidance: exact menus, commands, real pricing tiers, hidden limits, worked examples, and specific trade-offs. Do NOT write a short summary.";

  const prompt = `You are ${blogConfig.editorialPersona.leadEditor}, lead technical writer at ${blogConfig.brandName}.
Write a complete, publish-ready HTML article body for Blogger (NO <html>, <head>, <body>, or <h1> tags — start with the featured image and intro, and use <h2> / <h3> for headings).

BLUEPRINT JSON:
${JSON.stringify(blueprint, null, 2)}

COVER IMAGE URL: ${coverImageUrl || "(omit image tag if empty)"}
PUBLISH DATE: ${todayIso}
PILLAR LABEL: ${pillar.label}

STRICT WRITING & SEO RULES:
1. LENGTH: ${lengthRule}
2. DUMBIFY READABILITY: Short sentences (8-18 words), active voice, everyday plain English, and EVERY <p> paragraph MUST be 2 to 4 lines max (under 65 words). Never write walls of text.
3. STORYTELLING (ABT): Open with a crisp 2-sentence real-world scenario (And -> But -> Therefore) showing the exact frustration and immediate payoff.
4. ANTI-AI-WRITING (HARD BAN): NEVER use any of these banned phrases: ${bannedList}. NEVER use "It's not just X — it's Y". Use AT MOST 2 em-dashes (—) in the entire article.
5. REQUIRED HTML BLOCKS (use these exact CSS classes so our Blogger XML theme styles them cleanly):
   - Featured Cover: ${coverImageUrl ? `Include <figure class="tr-cover"><img src="${coverImageUrl}" alt="${escapeHtml(blueprint.winningTitle)}" width="1200" height="675" loading="eager" /></figure>` : "Do NOT include any <img> or <figure> tag and NEVER invent external Unsplash/stock URLs; our publisher injects the verified cover image automatically."}
   - Direct Answer Box (GEO BLUF) right after intro: <div class="tr-bluf"><strong>Quick Answer:</strong> ...</div>
   - Key Takeaways Box: <div class="tr-takeaways"><h3>Key Takeaways</h3><ul>...</ul></div>
   - Responsive Comparison Table: <div class="tr-table-wrap"><table class="tr-table"><thead>...</thead><tbody>...</tbody></table></div>
   - At least one actionable Tip/Warning callout: <div class="tr-callout">...</div>
   - Step-by-step code/command or checklist blocks (<pre><code>...</code></pre> or <ol>) where relevant.
   - Internal Links: naturally weave in the URLs from "internalLinksToInclude" using descriptive anchor text.
   - FAQ Section (<h2>Frequently Asked Questions</h2> with <h3> per question and crisp answers).
   - Valid JSON-LD at the very end inside <script type="application/ld+json"> with "@graph" containing BOTH a "TechArticle" object AND a "FAQPage" object matching the exact FAQs in the text.

Return ONLY the clean HTML body (no markdown code fences, no commentary).`;

  const raw = await callGeminiWithRetry(ai, prompt, { jsonMode: false });
  return stripCodeFences(raw);
}

/**
 * Stage 3 — Auto-Correction Editor (Triggered automatically if Quality Gate < 85/100)
 */
async function reviseArticleHtml(ai, { html, report, blueprint, minWords }) {
  const issueLines = report.issues.map((i) => `- [${i.rule} (${i.penalty} pts)]: ${i.detail}`).join("\n");

  const prompt = `You are a strict senior technical editor fixing a draft that scored ${report.score}/100 (minimum required: ${report.minScore}/100).

EXACT QUALITY GATE VIOLATIONS TO FIX:
${issueLines}

RULES:
- Fix EVERY violation listed above while preserving all valid HTML structure, CSS classes (tr-cover, tr-bluf, tr-takeaways, tr-table-wrap, tr-callout), and accurate technical details.
- If word count is below ${minWords}, EXPAND each H2 section with concrete worked examples, pricing/limit breakdowns, common mistakes to avoid, and an extra practical H3 sub-section until total length clearly exceeds ${minWords + 300} words.
- Break any paragraph over 65 words into 2 short paragraphs.
- Remove every banned AI cliché (${BANNED_AI_PHRASES.slice(0, 12).join(", ")}) and keep em-dashes <= 2.
- Ensure valid <script type="application/ld+json"> with FAQPage + TechArticle is intact at the end.
- Keep internal links intact: ${JSON.stringify(blueprint.internalLinksToInclude || [])}

Return ONLY the corrected complete HTML body (no markdown fences, no commentary).

DRAFT HTML TO FIX:
${html}`;

  const raw = await callGeminiWithRetry(ai, prompt, { jsonMode: false });
  return stripCodeFences(raw);
}

/**
 * Full 3-Stage Article Pipeline with Quality Gate 85+ & Affiliate Injection.
 */
export async function generateVerifiedArticle({
  apiKey,
  blogConfig,
  pillar,
  candidateTopics,
  existingPosts = [],
  coverImageUrl = "",
  affiliatesConfig = null
}) {
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is missing. Get your free key at https://aistudio.google.com/apikey");
  }

  const minScore = blogConfig.qualityGate?.minScore ?? 85;
  const minWords = blogConfig.qualityGate?.minWords ?? 1400;
  const maxRevisions = blogConfig.qualityGate?.maxRevisionAttempts ?? 2;
  const siteHost = blogConfig.siteUrl ? new URL(blogConfig.siteUrl).hostname : "";
  const requireInternalLinks = existingPosts.length > 0;

  console.log(`[Stage 1/3] Generating SEO/GEO blueprint for pillar "${pillar.label}"...`);
  const blueprint = await generateBlueprint(apiKey, {
    blogConfig,
    pillar,
    candidateTopics,
    existingPosts
  });

  console.log(`[Stage 2/3] Drafting full article: "${blueprint.winningTitle}"...`);
  let html = await draftArticleHtml(apiKey, {
    blogConfig,
    pillar,
    blueprint,
    coverImageUrl
  });

  let report = evaluateArticleQuality(html, {
    minScore,
    minWords,
    siteHost,
    requireInternalLinks
  });
  console.log(`[Quality Gate] Initial score: ${report.score}/100 (${report.wordCount} words)`);

  let revision = 0;
  while (!report.passed && revision < maxRevisions) {
    revision += 1;
    console.log(
      `[Stage 3/3] Score ${report.score} < ${minScore}. Running Auto-Correction Editor (attempt ${revision}/${maxRevisions})...`
    );
    html = await reviseArticleHtml(apiKey, { html, report, blueprint, minWords });
    report = evaluateArticleQuality(html, {
      minScore,
      minWords,
      siteHost,
      requireInternalLinks
    });
    console.log(`[Quality Gate] Revised score: ${report.score}/100 (${report.wordCount} words)`);
  }

  if (!report.passed) {
    throw new Error(
      `Article failed Quality Gate after ${maxRevisions} revisions (score ${report.score}/${minScore}): ${JSON.stringify(report.issues)}`
    );
  }

  const affiliateResult = applyAffiliateLinks(html, affiliatesConfig);
  const labels = Array.from(
    new Set([pillar.label, ...(blueprint.extraLabels || []).slice(0, 2)])
  ).filter(Boolean);

  return {
    title: blueprint.winningTitle,
    metaDescription: blueprint.metaDescription,
    primaryKeyword: blueprint.primaryKeyword,
    selectedTopic: blueprint.selectedTopic,
    labels,
    html: affiliateResult.html,
    qualityReport: report,
    affiliatePartners: affiliateResult.linkedPartners
  };
}
