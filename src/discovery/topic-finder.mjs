import { normalizeTopicKey } from "../utils/slug.mjs";

const GOOGLE_SUGGEST_URL = "https://suggestqueries.google.com/complete/search";
const HN_SEARCH_URL = "https://hn.algolia.com/api/v1/search_by_date";

/**
 * Selects the next pillar based on configured weights and recent post distribution,
 * keeping pillar balance close to target weights in config/blogs/<blog>.json.
 */
export function selectNextPillar(blogConfig, publishedItems = []) {
  const pillars = blogConfig.pillars || [];
  if (pillars.length === 0) {
    throw new Error(`Blog ${blogConfig.id} has no pillars configured.`);
  }

  const totalWeight = pillars.reduce((sum, p) => sum + (Number(p.weight) || 1), 0);
  const totalPublished = Math.max(publishedItems.length, 1);

  let bestPillar = pillars[0];
  let largestDeficit = -Infinity;

  for (const pillar of pillars) {
    const targetShare = (Number(pillar.weight) || 1) / totalWeight;
    const count = publishedItems.filter(
      (item) => item.pillarId === pillar.id || (item.labels || []).includes(pillar.label)
    ).length;
    const currentShare = count / totalPublished;
    const deficit = targetShare - currentShare;

    if (deficit > largestDeficit) {
      largestDeficit = deficit;
      bestPillar = pillar;
    }
  }

  return bestPillar;
}

async function fetchGoogleSuggestions(seedQuery) {
  try {
    const url = `${GOOGLE_SUGGEST_URL}?client=firefox&hl=en&gl=us&q=${encodeURIComponent(seedQuery)}`;
    const res = await fetch(url, {
      headers: { "User-Agent": "Mozilla/5.0 (compatible; TechResolveBot/1.0)" }
    });
    if (!res.ok) return [];
    const data = await res.json();
    return Array.isArray(data?.[1]) ? data[1] : [];
  } catch {
    return [];
  }
}

async function fetchRecentHnTechSignals(seedQuery) {
  try {
    const thirtyDaysAgoSec = Math.floor(Date.now() / 1000) - 30 * 24 * 3600;
    const keyword = seedQuery.split(" ").slice(0, 3).join(" ");
    const url = `${HN_SEARCH_URL}?tags=story&numericFilters=created_at_i>${thirtyDaysAgoSec}&hitsPerPage=5&query=${encodeURIComponent(keyword)}`;
    const res = await fetch(url);
    if (!res.ok) return [];
    const data = await res.json();
    return (data?.hits || [])
      .map((h) => h.title)
      .filter((t) => typeof t === "string" && t.length > 20 && t.length < 110);
  } catch {
    return [];
  }
}

/**
 * Discovers fresh, deduplicated long-tail US queries using free public sources
 * (open-seo + last30days). Also deduplicates against siblingItems from the same
 * pairId so Long-Term and Short-Term twin blogs never cannibalize each other.
 */
export async function discoverCandidateTopics(
  blogConfig,
  pillar,
  existingItems = [],
  siblingItems = []
) {
  const existingKeys = new Set(
    [...existingItems, ...siblingItems]
      .flatMap((item) => [
        normalizeTopicKey(item.title),
        normalizeTopicKey(item.topic || "")
      ])
      .filter(Boolean)
  );

  const seeds = [...(pillar.seedQueries || [])];
  // Rotate randomly across 3 seeds per run to keep discovery varied
  const shuffled = seeds.sort(() => Math.random() - 0.5).slice(0, 3);

  const collected = new Set();
  for (const seed of shuffled) {
    const [suggestions, hnSignals] = await Promise.all([
      fetchGoogleSuggestions(seed),
      fetchRecentHnTechSignals(seed)
    ]);

    for (const s of [...suggestions, ...hnSignals, seed]) {
      const cleaned = String(s || "").trim();
      const words = cleaned.split(/\s+/).length;
      if (words < 4 || words > 16) continue;
      const key = normalizeTopicKey(cleaned);
      if (!key || existingKeys.has(key)) continue;
      collected.add(cleaned);
    }
  }

  // Always guarantee at least fallback seeds if network is restricted
  if (collected.size === 0) {
    for (const seed of seeds) {
      const key = normalizeTopicKey(seed);
      if (!existingKeys.has(key)) collected.add(seed);
    }
  }

  return Array.from(collected).slice(0, 15);
}
