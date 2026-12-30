import fs from "node:fs";
import path from "node:path";
import { loadEnv, resolveBlogId } from "../src/utils/env.mjs";
import { toSlug } from "../src/utils/slug.mjs";
import { BloggerClient } from "../src/publishers/blogger-client.mjs";
import { generateVerifiedArticle } from "../src/generator/article-writer.mjs";
import { generateCoverImage, buildCoverCdnUrl } from "../src/generator/cover-generator.mjs";
import { loadAffiliatesConfig } from "../src/generator/affiliate-linker.mjs";
import { buildMandatoryAdSensePages } from "../src/templates/adsense-pages.mjs";
import { notifySearchEngines } from "../src/publishers/indexnow-pinger.mjs";

loadEnv();

const HISTORY_PATH = path.join(process.cwd(), "data", "published-history.json");

function loadHistory() {
  if (!fs.existsSync(HISTORY_PATH)) return { blogs: {} };
  return JSON.parse(fs.readFileSync(HISTORY_PATH, "utf8"));
}

function saveHistory(history) {
  fs.mkdirSync(path.dirname(HISTORY_PATH), { recursive: true });
  fs.writeFileSync(HISTORY_PATH, JSON.stringify(history, null, 2), "utf8");
}

async function main() {
  const blogFile = process.argv[2] || "config/blogs/tech-resolve-hq.json";
  const blogConfig = JSON.parse(fs.readFileSync(path.resolve(blogFile), "utf8"));
  const blogId = resolveBlogId(blogConfig);

  if (!blogId) {
    throw new Error(
      `Blog ID missing! Set ${blogConfig.blogIdEnvVar} in .env (or run 'npm run auth' first).`
    );
  }

  const blogger = new BloggerClient({
    clientId: process.env.GOOGLE_CLIENT_ID,
    clientSecret: process.env.GOOGLE_CLIENT_SECRET,
    refreshToken: process.env.BLOGGER_REFRESH_TOKEN
  });

  // 1. Create the 5 mandatory AdSense pages if not already present
  console.log(`\n=== 1) VERIFICANDO PÁGINAS OBRIGATÓRIAS DO ADSENSE (${blogConfig.brandName}) ===`);
  const existingPages = await blogger.listPages(blogId);
  const existingPageTitles = new Set(existingPages.map((p) => p.title.toLowerCase()));
  const requiredPages = buildMandatoryAdSensePages(blogConfig);

  for (const page of requiredPages) {
    if (existingPageTitles.has(page.title.toLowerCase())) {
      console.log(`  [OK] Página já existe: ${page.title}`);
      continue;
    }
    const created = await blogger.createPage(blogId, page);
    console.log(`  [+] Página criada: ${page.title} -> ${created.url}`);
  }

  // 2. Publish initial batch of 5 pillar articles (internally linked as they publish!)
  console.log(`\n=== 2) PUBLICANDO LOTE INICIAL DE 5 ARTIGOS PILARES ===`);
  const history = loadHistory();
  history.blogs[blogConfig.id] = history.blogs[blogConfig.id] || [];
  const affiliatesConfig = loadAffiliatesConfig();
  const livePosts = await blogger.listPosts(blogId, 50);

  for (const seed of blogConfig.bootstrapTopics || []) {
    const pillar = blogConfig.pillars.find((p) => p.id === seed.pillarId) || blogConfig.pillars[0];
    const seedWords = seed.topic.toLowerCase().replace(/[^a-z0-9\s]/g, " ").split(/\s+/).filter((w) => w.length > 4);
    const alreadyExists =
      history.blogs[blogConfig.id].some((h) => h.topic === seed.topic) ||
      livePosts.some((p) => {
        const lowerTitle = p.title.toLowerCase();
        const overlap = seedWords.filter((w) => lowerTitle.includes(w)).length;
        return overlap >= Math.min(3, seedWords.length);
      });
    if (alreadyExists) {
      console.log(`  [SKIP] Já publicado: ${seed.topic}`);
      continue;
    }

    const slug = toSlug(seed.topic);
    const provisionalFileName = `${slug}.png`;
    const coverPath = path.join(process.cwd(), "public", "covers", blogConfig.id, provisionalFileName);

    const coverResult = await generateCoverImage({
      title: seed.topic,
      brandName: blogConfig.brandName,
      badgeText: pillar.badgeText,
      accentColor: pillar.accentColor,
      outputPath: coverPath
    });

    const coverImageUrl = buildCoverCdnUrl({
      repoSlug: process.env.GITHUB_REPO_SLUG,
      blogId: blogConfig.id,
      fileName: coverResult.fileName
    });

    const article = await generateVerifiedArticle({
      apiKey: process.env.GEMINI_API_KEY,
      blogConfig,
      pillar,
      candidateTopics: [seed.topic],
      existingPosts: livePosts,
      coverImageUrl,
      affiliatesConfig
    });

    const published = await blogger.createPost(blogId, {
      title: article.title,
      content: article.html,
      labels: article.labels
    });

    const record = {
      id: published.id,
      title: published.title,
      url: published.url,
      pillarId: pillar.id,
      labels: article.labels,
      topic: article.selectedTopic,
      score: article.qualityReport.score,
      publishedAt: new Date().toISOString()
    };

    livePosts.unshift(record);
    history.blogs[blogConfig.id].unshift(record);
    saveHistory(history);

    await notifySearchEngines({
      postUrl: published.url,
      siteUrl: blogConfig.siteUrl,
      indexNowKey: process.env.INDEXNOW_KEY
    });

    console.log(
      `  [PUBLICADO] Score ${article.qualityReport.score}/100 | ${published.title} -> ${published.url}`
    );

    // Respect Blogger & Gemini free tier per-minute write limits politely
    await new Promise((r) => setTimeout(r, 20000));
  }

  console.log("\n✅ Bootstrap concluído! Seu blog já tem as 5 páginas do AdSense + 5 artigos pilares.");
}

main().catch((err) => {
  console.error("Erro no bootstrap:", err.message);
  process.exit(1);
});
