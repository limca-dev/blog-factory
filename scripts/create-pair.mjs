import fs from "node:fs";
import path from "node:path";
import { toSlug } from "../src/utils/slug.mjs";

/**
 * Generates a matched Dual-Track pair (1 Long-Term AdSense + 1 Short-Term Fast-Cash)
 * AFTER the user has explicitly approved the theme and both blog names.
 *
 * Usage:
 *   node scripts/create-pair.mjs --pair week-02-smart-home --theme "Smart Home & Energy Savings" --long "VoltWiseHome" --short "QuickHomeFix"
 */
function parseArgs(argv) {
  const args = {};
  for (let i = 2; i < argv.length; i++) {
    if (argv[i].startsWith("--") && argv[i + 1]) {
      args[argv[i].slice(2)] = argv[i + 1];
      i += 1;
    }
  }
  return args;
}

export function buildPairConfigs({ pairId, theme, longName, shortName }) {
  const longSlug = toSlug(longName);
  const shortSlug = toSlug(shortName);
  const longEnv = `BLOG_ID_${longSlug.toUpperCase().replace(/-/g, "_")}`;
  const shortEnv = `BLOG_ID_${shortSlug.toUpperCase().replace(/-/g, "_")}`;

  const longConfig = {
    id: `${longSlug}-long`,
    enabled: false,
    track: "long-term",
    pairId,
    dailyTarget: 3,
    brandName: longName,
    tagline: `In-Depth ${theme} Guides, Fixes & Cost Comparisons`,
    blogIdEnvVar: longEnv,
    blogId: "",
    siteUrl: `https://${longSlug}.blogspot.com`,
    language: "en-US",
    targetMarket: "United States, United Kingdom, Canada, Australia",
    editorialPersona: {
      teamName: `${longName} Editorial Lab`,
      leadEditor: "Editorial Research Team",
      bio: `Independent analysts researching ${theme} solutions, real pricing tiers, and step-by-step troubleshooting for US households and small teams.`,
      contactEmail: `editorial@${longSlug}.example.com`
    },
    qualityGate: { minScore: 85, minWords: 1400, maxRevisionAttempts: 2 },
    pillars: [
      {
        id: "deep-fixes",
        label: "Troubleshooting & Fixes",
        weight: 40,
        accentColor: "#2563EB",
        badgeText: "FIX GUIDE",
        seedQueries: [`how to fix ${theme.toLowerCase()} error`, `${theme.toLowerCase()} troubleshooting guide`]
      },
      {
        id: "cost-comparisons",
        label: "Comparisons & Pricing",
        weight: 35,
        accentColor: "#0F766E",
        badgeText: "COMPARE",
        seedQueries: [`best ${theme.toLowerCase()} comparison pricing`, `${theme.toLowerCase()} cost calculator us`]
      },
      {
        id: "howto-guides",
        label: "How-To Guides",
        weight: 25,
        accentColor: "#7C3AED",
        badgeText: "HOW-TO",
        seedQueries: [`how to set up ${theme.toLowerCase()} step by step`]
      }
    ],
    bootstrapTopics: []
  };

  const shortConfig = {
    id: `${shortSlug}-fast`,
    enabled: false,
    track: "short-term",
    pairId,
    dailyTarget: 5,
    monetizationStack: ["Adsterra", "Monetag", "Adcash", "Direct CPA & Affiliates"],
    brandName: shortName,
    tagline: `Quick ${theme} Hacks, Free Tools & Money-Saving Lists`,
    blogIdEnvVar: shortEnv,
    blogId: "",
    siteUrl: `https://${shortSlug}.blogspot.com`,
    language: "en-US",
    targetMarket: "United States, United Kingdom, Canada, Australia",
    editorialPersona: {
      teamName: `${shortName} Research Desk`,
      leadEditor: "Curated Tools Desk",
      bio: `Curating fast tips, zero-cost tools, and practical shortcuts in ${theme}.`,
      contactEmail: `desk@${shortSlug}.example.com`
    },
    qualityGate: { minScore: 85, minWords: 900, maxRevisionAttempts: 2 },
    pillars: [
      {
        id: "free-tools",
        label: "Free Tools & Lists",
        weight: 40,
        accentColor: "#059669",
        badgeText: "FREE TOOLS",
        seedQueries: [`best free ${theme.toLowerCase()} tools`, `free ${theme.toLowerCase()} checklist`]
      },
      {
        id: "quick-hacks",
        label: "Quick Hacks",
        weight: 35,
        accentColor: "#D97706",
        badgeText: "QUICK HACK",
        seedQueries: [`quick ${theme.toLowerCase()} tips save money`]
      },
      {
        id: "free-alternatives",
        label: "Free Alternatives",
        weight: 25,
        accentColor: "#0284C7",
        badgeText: "FREE ALT",
        seedQueries: [`best free alternative ${theme.toLowerCase()}`]
      }
    ],
    bootstrapTopics: []
  };

  return { longSlug, shortSlug, longConfig, shortConfig };
}

const isDirectRun =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1"));

if (isDirectRun) {
  const { pair, theme, long, short } = parseArgs(process.argv);
  if (!pair || !theme || !long || !short) {
    console.error('Uso: node scripts/create-pair.mjs --pair week-02-slug --theme "Tema" --long "NomeLongoPrazo" --short "NomeCurtoPrazo"');
    process.exit(1);
  }

  const { longSlug, shortSlug, longConfig, shortConfig } = buildPairConfigs({
    pairId: pair,
    theme,
    longName: long,
    shortName: short
  });

  const blogsDir = path.join(process.cwd(), "config", "blogs");
  const longPath = path.join(blogsDir, `${longSlug}-long.json`);
  const shortPath = path.join(blogsDir, `${shortSlug}-fast.json`);

  fs.writeFileSync(longPath, JSON.stringify(longConfig, null, 2), "utf8");
  fs.writeFileSync(shortPath, JSON.stringify(shortConfig, null, 2), "utf8");

  console.log(`✅ Par semanal criado (enabled: false até preencher blogId e temas):`);
  console.log(`  - Longo Prazo (AdSense): ${longPath}`);
  console.log(`  - Curto Prazo (Híbrido): ${shortPath}`);
}
