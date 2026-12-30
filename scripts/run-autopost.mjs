import fs from "node:fs";
import path from "node:path";
import { loadEnv, resolveBlogId } from "../src/utils/env.mjs";
import { toSlug } from "../src/utils/slug.mjs";
import { BloggerClient } from "../src/publishers/blogger-client.mjs";
import { selectNextPillar, discoverCandidateTopics } from "../src/discovery/topic-finder.mjs";
import { generateVerifiedArticle } from "../src/generator/article-writer.mjs";
import { generateCoverImage, uploadCoverToGitHubAndVerify } from "../src/generator/cover-generator.mjs";
import { loadAffiliatesConfig } from "../src/generator/affiliate-linker.mjs";
import { notifySearchEngines } from "../src/publishers/indexnow-pinger.mjs";

loadEnv();

const DRY_RUN = process.argv.includes("--dry-run");
const BLOGS_DIR = path.join(process.cwd(), "config", "blogs");
const HISTORY_PATH = path.join(process.cwd(), "data", "published-history.json");

export function countPublishedToday(items = [], now = new Date()) {
  const todayUtc = now.toISOString().slice(0, 10);
  return items.filter((item) => String(item.publishedAt || "").startsWith(todayUtc)).length;
}

export function shouldSkipForDailyTarget(blogConfig, blogHistory = [], now = new Date()) {
  const dailyTarget = Number(blogConfig.dailyTarget) || 3;
  const publishedToday = countPublishedToday(blogHistory, now);
  return {
    skip: publishedToday >= dailyTarget,
    publishedToday,
    dailyTarget
  };
}

export function collectSiblingHistory(blogConfig, allBlogs, history) {
  if (!blogConfig.pairId) return [];
  const siblings = allBlogs.filter(
    (other) => other.id !== blogConfig.id && other.pairId === blogConfig.pairId
  );
  return siblings.flatMap((sib) => history.blogs?.[sib.id] || []);
}

function loadEnabledBlogs() {
  const files = fs.readdirSync(BLOGS_DIR).filter((f) => f.endsWith(".json"));
  return files
    .map((f) => JSON.parse(fs.readFileSync(path.join(BLOGS_DIR, f), "utf8")))
    .filter((cfg) => cfg.enabled !== false);
}

function loadHistory() {
  if (!fs.existsSync(HISTORY_PATH)) return { blogs: {} };
  return JSON.parse(fs.readFileSync(HISTORY_PATH, "utf8"));
}

function saveHistory(history) {
  fs.mkdirSync(path.dirname(HISTORY_PATH), { recursive: true });
  fs.writeFileSync(HISTORY_PATH, JSON.stringify(history, null, 2), "utf8");
}

async function processBlog(blogConfig, allBlogs, history, affiliatesConfig) {
  console.log(
    `\n=== PROCESSANDO BLOG: ${blogConfig.brandName} [${blogConfig.track || "long-term"}] (${DRY_RUN ? "DRY-RUN" : "LIVE"}) ===`
  );
  history.blogs[blogConfig.id] = history.blogs[blogConfig.id] || [];

  if (!DRY_RUN) {
    const quota = shouldSkipForDailyTarget(blogConfig, history.blogs[blogConfig.id]);
    if (quota.skip) {
      console.log(
        `[Quota] ${blogConfig.brandName} já atingiu a meta diária (${quota.publishedToday}/${quota.dailyTarget} posts hoje). Pulando este turno.`
      );
      return false;
    }
  }

  let existingPosts = [...history.blogs[blogConfig.id]];
  const siblingPosts = collectSiblingHistory(blogConfig, allBlogs, history);
  let blogger = null;
  const blogId = resolveBlogId(blogConfig);

  if (!DRY_RUN) {
    if (!blogId) {
      console.warn(
        `[SKIP] ${blogConfig.brandName} ainda não possui blogId configurado (${blogConfig.blogIdEnvVar}). Pulando até concluir setup.`
      );
      return false;
    }
    blogger = new BloggerClient({
      clientId: process.env.GOOGLE_CLIENT_ID,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET,
      refreshToken: process.env.BLOGGER_REFRESH_TOKEN
    });
    const remotePosts = await blogger.listPosts(blogId, 50);
    if (remotePosts.length > 0) {
      existingPosts = remotePosts.map((p) => ({
        ...p,
        pillarId: history.blogs[blogConfig.id].find((h) => h.id === p.id)?.pillarId || ""
      }));
    }
  }

  const pillar = selectNextPillar(blogConfig, existingPosts);
  console.log(`[Pillar] Selected "${pillar.label}" (weight ${pillar.weight}%)`);

  const candidates = await discoverCandidateTopics(blogConfig, pillar, existingPosts, siblingPosts);
  console.log(
    `[Discovery] Found ${candidates.length} fresh candidate topics (cross-deduped against ${siblingPosts.length} sibling posts).`
  );

  const provisionalSlug = toSlug(candidates[0] || pillar.label);
  const fileName = `${provisionalSlug}-${Date.now().toString().slice(-4)}.png`;
  const coverPath = path.join(process.cwd(), "public", "covers", blogConfig.id, fileName);

  if (DRY_RUN && !process.env.GEMINI_API_KEY) {
    const cover = await generateCoverImage({
      title: candidates[0] || "Sample Dry-Run Tech Guide",
      brandName: blogConfig.brandName,
      badgeText: pillar.badgeText,
      accentColor: pillar.accentColor,
      outputPath: path.join(process.cwd(), "preview", fileName)
    });
    console.log(
      `[DRY-RUN OK - Sem GEMINI_API_KEY] Descoberta de pautas e capa (${cover.format.toUpperCase()} ${cover.width}x${cover.height}, ${cover.bytes} bytes) validadas com sucesso!`
    );
    return true;
  }

  const article = await generateVerifiedArticle({
    apiKey: process.env.GEMINI_API_KEY,
    blogConfig,
    pillar,
    candidateTopics: candidates,
    existingPosts,
    coverImageUrl: "",
    affiliatesConfig
  });

  // Render cover with the FINAL winning headline, then upload & verify HTTP 200 BEFORE publishing!
  const finalCoverOut = DRY_RUN ? path.join(process.cwd(), "preview", fileName) : coverPath;
  const cover = await generateCoverImage({
    title: article.title,
    brandName: blogConfig.brandName,
    badgeText: pillar.badgeText,
    accentColor: pillar.accentColor,
    outputPath: finalCoverOut
  });

  let verifiedCoverUrl = "";
  if (!DRY_RUN) {
    verifiedCoverUrl = await uploadCoverToGitHubAndVerify({
      repoSlug: process.env.GITHUB_REPO_SLUG,
      githubToken: process.env.GITHUB_TOKEN,
      blogId: blogConfig.id,
      fileName: cover.fileName,
      localPath: cover.outputPath
    });
    if (verifiedCoverUrl) {
      const coverFigure = `<figure class="tr-cover"><img src="${verifiedCoverUrl}" alt="${article.title.replace(/"/g, "&quot;")}" width="1200" height="675" loading="eager" /></figure>\n`;
      if (!article.html.includes("tr-cover")) {
        article.html = `${coverFigure}${article.html}`;
      }
    }
  }

  if (DRY_RUN) {
    const previewHtmlPath = path.join(process.cwd(), "preview", `${toSlug(article.title)}.html`);
    fs.mkdirSync(path.dirname(previewHtmlPath), { recursive: true });
    fs.writeFileSync(
      previewHtmlPath,
      `<!doctype html><meta charset="utf-8"><title>${article.title}</title><h1>${article.title}</h1>${article.html}`,
      "utf8"
    );
    console.log(
      `[DRY-RUN OK] Score ${article.qualityReport.score}/100 | Prévia salva em: ${previewHtmlPath}`
    );
    return true;
  }

  const published = await blogger.createPost(blogId, {
    title: article.title,
    content: article.html,
    labels: article.labels
  });

  history.blogs[blogConfig.id].unshift({
    id: published.id,
    title: published.title,
    url: published.url,
    pillarId: pillar.id,
    labels: article.labels,
    topic: article.selectedTopic,
    score: article.qualityReport.score,
    coverFile: cover.fileName,
    publishedAt: new Date().toISOString()
  });
  saveHistory(history);

  const pings = await notifySearchEngines({
    postUrl: published.url,
    siteUrl: blogConfig.siteUrl,
    indexNowKey: process.env.INDEXNOW_KEY
  });

  console.log(
    `✅ PUBLICADO (${blogConfig.brandName})! Score ${article.qualityReport.score}/100 | ${published.title}\n   URL: ${published.url}\n   Pings: ${JSON.stringify(pings)}`
  );
  return true;
}

async function main() {
  const blogs = loadEnabledBlogs();
  const history = loadHistory();
  const affiliatesConfig = loadAffiliatesConfig();

  for (let i = 0; i < blogs.length; i++) {
    const published = await processBlog(blogs[i], blogs, history, affiliatesConfig);
    if (published && i < blogs.length - 1 && !DRY_RUN) {
      console.log("[Pausa] Aguardando 15s entre blogs para respeitar limites de API...");
      await new Promise((r) => setTimeout(r, 15000));
    }
  }
}

const isDirectRun =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1"));

if (isDirectRun) {
  main().catch((err) => {
    console.error("Erro fatal no autopost:", err);
    process.exit(1);
  });
}
