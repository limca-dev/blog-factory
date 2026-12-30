/**
 * Quality Gate (Score 0 - 100, Minimum 85/100)
 * Enforces anti-ai-writing, dumbify, geo-optimizer, claude-seo, and ai-seo rules
 * before any article is allowed to publish on Blogger.
 */

export const BANNED_AI_PHRASES = [
  "delve",
  "delving",
  "tapestry",
  "testament to",
  "ever-evolving",
  "fast-paced digital landscape",
  "in today's digital landscape",
  "in today's digital world",
  "game-changer",
  "game changer",
  "revolutionize",
  "unleash",
  "unlock the power",
  "elevate your",
  "navigate the complexities",
  "comprehensive guide",
  "realm of",
  "embark on a journey",
  "it's worth noting",
  "it is important to note",
  "in conclusion,"
];

const NEGATIVE_PARALLELISM_RE = /\bit'?s not just\b[^.!?]{2,80}\b(?:it'?s|but)\b/gi;

function stripHtmlToText(html) {
  return String(html || "")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function extractParagraphTexts(html) {
  const matches = String(html || "").matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/gi);
  const paragraphs = [];
  for (const m of matches) {
    const text = stripHtmlToText(m[1]);
    if (text) paragraphs.push(text);
  }
  return paragraphs;
}

function hasValidFaqSchema(html) {
  const scripts = String(html || "").matchAll(
    /<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi
  );
  for (const m of scripts) {
    try {
      const parsed = JSON.parse(m[1].trim());
      const items = Array.isArray(parsed)
        ? parsed
        : Array.isArray(parsed?.["@graph"])
          ? parsed["@graph"]
          : [parsed];
      const hasFaq = items.some((node) => node?.["@type"] === "FAQPage" && Array.isArray(node.mainEntity) && node.mainEntity.length >= 2);
      if (hasFaq) return true;
    } catch {
      // Invalid JSON-LD block
    }
  }
  return false;
}

export function evaluateArticleQuality(html, options = {}) {
  const {
    minScore = 85,
    minWords = 1400,
    siteHost = "",
    requireInternalLinks = false
  } = options;

  let score = 100;
  const issues = [];
  const plainText = stripHtmlToText(html);
  const lowerText = plainText.toLowerCase();
  const words = plainText ? plainText.split(/\s+/).length : 0;

  // 1. Anti-AI-Writing Check (-25 pts)
  const foundCliches = BANNED_AI_PHRASES.filter((phrase) => lowerText.includes(phrase));
  const negativeParallelMatches = plainText.match(NEGATIVE_PARALLELISM_RE) || [];
  const emDashCount = (plainText.match(/—/g) || []).length;
  const aiViolations = [];

  if (foundCliches.length > 0) {
    aiViolations.push(`Banned AI phrases detected: ${foundCliches.slice(0, 6).join(", ")}`);
  }
  if (negativeParallelMatches.length > 0) {
    aiViolations.push(`Negative parallelism cliché ("It's not just X — it's Y") found ${negativeParallelMatches.length}x`);
  }
  if (emDashCount > 3) {
    aiViolations.push(`Too many em-dashes (${emDashCount}; maximum allowed is 3)`);
  }
  if (aiViolations.length > 0) {
    score -= 25;
    issues.push({
      rule: "anti-ai-writing",
      penalty: -25,
      detail: aiViolations.join("; ")
    });
  }

  // 2. GEO + SEO Rich Structure Check (-20 pts)
  const hasTable = /<table\b[\s\S]*?<\/table>/i.test(html);
  const hasKeyTakeaways = /key takeaways|tr-takeaways/i.test(html);
  const hasBluf = /tr-bluf|quick answer|short answer/i.test(html);
  const hasFaqLd = hasValidFaqSchema(html);
  const missingBlocks = [];

  if (!hasTable) missingBlocks.push("HTML comparison <table>");
  if (!hasKeyTakeaways) missingBlocks.push("Key Takeaways box");
  if (!hasBluf) missingBlocks.push("BLUF direct answer box");
  if (!hasFaqLd) missingBlocks.push("valid FAQPage JSON-LD schema");

  if (missingBlocks.length > 0) {
    score -= 20;
    issues.push({
      rule: "geo-seo-structure",
      penalty: -20,
      detail: `Missing required rich blocks: ${missingBlocks.join(", ")}`
    });
  }

  // 3. Depth & Dumbify Readability Check (-20 pts)
  const paragraphs = extractParagraphTexts(html);
  const giantParagraphs = paragraphs.filter((p) => p.split(/\s+/).length > 85);
  const readabilityIssues = [];

  if (words < minWords) {
    readabilityIssues.push(`Word count too low (${words} words; minimum required is ${minWords})`);
  }
  if (giantParagraphs.length > 1) {
    readabilityIssues.push(`${giantParagraphs.length} giant paragraphs exceed 85 words (violates dumbify scannability)`);
  }
  if (readabilityIssues.length > 0) {
    score -= 20;
    issues.push({
      rule: "dumbify-depth",
      penalty: -20,
      detail: readabilityIssues.join("; ")
    });
  }

  // 4. Internal Linking Check (-15 pts when blog already has published posts)
  if (requireInternalLinks) {
    const hrefMatches = [...String(html || "").matchAll(/<a\b[^>]*href=["']([^"']+)["']/gi)].map(
      (m) => m[1]
    );
    const internalLinks = hrefMatches.filter((href) => {
      if (href.startsWith("/")) return true;
      if (siteHost && href.includes(siteHost)) return true;
      return false;
    });
    if (internalLinks.length === 0) {
      score -= 15;
      issues.push({
        rule: "internal-linking",
        penalty: -15,
        detail: "No internal links to previously published articles on this blog"
      });
    }
  }

  // 5. Hygiene Check (-10 pts if duplicate H1 inside post body or broken unclosed code/table tags)
  const hygieneIssues = [];
  if (/<h1\b/i.test(html)) {
    hygieneIssues.push("Post body contains an <h1> tag (Blogger already renders the post title as <h1>; use <h2>/<h3>)");
  }
  const openTables = (String(html || "").match(/<table\b/gi) || []).length;
  const closeTables = (String(html || "").match(/<\/table>/gi) || []).length;
  if (openTables !== closeTables) {
    hygieneIssues.push(`Mismatched <table> tags (${openTables} open vs ${closeTables} closed)`);
  }
  if (hygieneIssues.length > 0) {
    score -= 10;
    issues.push({
      rule: "html-hygiene",
      penalty: -10,
      detail: hygieneIssues.join("; ")
    });
  }

  score = Math.max(0, score);

  return {
    score,
    minScore,
    passed: score >= minScore,
    wordCount: words,
    paragraphCount: paragraphs.length,
    issues
  };
}
