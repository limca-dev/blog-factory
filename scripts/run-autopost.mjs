import fs from "node:fs";
import path from "node:path";
import { loadEnv, resolveBlogId } from "../src/utils/env.mjs";
import { toSlug } from "../src/utils/slug.mjs";
import { BloggerClient } from "../src/publishers/blogger-client.mjs";
import { selectNextPillar, discoverCandidateTopics } from "../src/discovery/topic-finder.mjs";
import { generateVerifiedArticle } from "../src/generator/article-writer.mjs";
import { generateCoverImage, buildCoverCdnUrl } from "../src/generator/cover-generator.mjs";
import { loadAffiliatesConfig } from "../src/generator/affiliate-linker.mjs";
import { notifySearchEngines } from "../src/publishers/indexnow-pinger.mjs";

loadEnv();

const DRY_RUN = process.argv.includes("--dry-run");
const BLOGS_DIR = path.join(process.cwd(), "config", "blogs");
const HISTORY_PATH = path.join(process.cwd(), "data", "published-history.json");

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

async function processBlog(blogConfig, history, affiliatesConfig) {
  console.log(`\n=== PROCESSANDO BLOG: ${blogConfig.brandName} (${DRY_RUN ? "DRY-RUN" : "LIVE"}) ===`);
  history.blogs[blogConfig.id] = history.blogs[blogConfig.id] || [];
  let existingPosts = [...history.blogs[blogConfig.id]];
  let blogger = null;
  const blogId = resolveBlogId(blogConfig);

  if (!DRY_RUN) {
    if (!blogId) {
      throw new Error(`Missing blog ID env var "${blogConfig.blogIdEnvVar}" for ${blogConfig.id}.`);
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
        pillarId:
          history.blogs[blogConfig.id].find((h) => h.id === p.id)?.pillarId || ""
      }));
    }
  }

  const pillar = selectNextPillar(blogConfig, existingPosts);
  console.log(`[Pillar] Selected "${pillar.label}" (weight ${pillar.weight}%)`);

  const candidates = await discoverCandidateTopics(blogConfig, pillar, existingPosts);
  console.log(`[Discovery] Found ${candidates.length} fresh candidate topics.`);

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
    console.log(`[DRY-RUN] Exemplo de pautas encontradas:\n  - ${candidates.slice(0, 5).join("\n  - ")}`);
    return;
  }

  const finalCoverOut = DRY_RUN
    ? path.join(process.cwd(), "preview", fileName)
    : coverPath;

  const cover = await generateCoverImage({
    title: candidates[0] || pillar.label,
    brandName: blogConfig.brandName,
    badgeText: pillar.badgeText,
    accentColor: pillar.accentColor,
    outputPath: finalCoverOut
  });

  const coverImageUrl = DRY_RUN
    ? ""
    : buildCoverCdnUrl({
        repoSlug: process.env.GITHUB_REPO_SLUG,
        blogId: blogConfig.id,
        fileName: cover.fileName
      });

  const article = await generateVerifiedArticle({
    apiKey: process.env.GEMINI_API_KEY,
    blogConfig,
    pillar,
    candidateTopics: candidates,
    existingPosts,
    coverImageUrl,
    affiliatesConfig
  });

  // Re-render cover with the final winning viral-hooks headline
  await generateCoverImage({
    title: article.title,
    brandName: blogConfig.brandName,
    badgeText: pillar.badgeText,
    accentColor: pillar.accentColor,
    outputPath: cover.outputPath
  });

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
    return;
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
    coverFile: fileName,
    publishedAt: new Date().toISOString()
  });
  saveHistory(history);

  const pings = await notifySearchEngines({
    postUrl: published.url,
    siteUrl: blogConfig.siteUrl,
    indexNowKey: process.env.INDEXNOW_KEY
  });

  console.log(
    `✅ PUBLICADO! Score ${article.qualityReport.score}/100 | ${published.title}\n   URL: ${published.url}\n   Pings: ${JSON.stringify(pings)}`
  );
}

async function main() {
  const blogs = loadEnabledBlogs();
  const history = loadHistory();
  const affiliatesConfig = loadAffiliatesConfig();

  for (const blogConfig of blogs) {
    await processBlog(blogConfig, history, affiliatesConfig);
  }
}

main().catch((err) => {
  console.error("Erro fatal no autopost:", err);
  process.exit(1);
});
