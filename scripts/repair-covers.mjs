import { loadEnv } from "../src/utils/env.mjs";
import { BloggerClient } from "../src/publishers/blogger-client.mjs";
import { escapeHtml } from "../src/utils/slug.mjs";

loadEnv();

const b = new BloggerClient({
  clientId: process.env.GOOGLE_CLIENT_ID,
  clientSecret: process.env.GOOGLE_CLIENT_SECRET,
  refreshToken: process.env.BLOGGER_REFRESH_TOKEN
});

const fixes = [
  {
    blogId: "1199405719988992160",
    postId: "4044074686458448081",
    alt: "Best Free Notion Alternatives for SOPs & Small Biz",
    url: "https://cdn.jsdelivr.net/gh/limca-dev/blog-factory@main/public/covers/tech-resolve-hq/best-free-notion-alternatives-for-small-business-documentation-sops.svg"
  },
  {
    blogId: "1199405719988992160",
    postId: "2342033960289950427",
    alt: "Zapier vs Make vs n8n: Real Pricing & Free Tiers Compared",
    url: "https://cdn.jsdelivr.net/gh/limca-dev/blog-factory@main/public/covers/tech-resolve-hq/zapier-vs-make-vs-n8n-real-pricing-free-tier-comparison-for-small-teams.svg"
  },
  {
    blogId: "1199405719988992160",
    postId: "7958439923645807109",
    alt: "Fix DNS_PROBE_FINISHED_NXDOMAIN on Windows 11",
    url: "https://cdn.jsdelivr.net/gh/limca-dev/blog-factory@main/public/covers/tech-resolve-hq/how-to-fix-dns-probe-finished-nxdomain-on-windows-11-and-chrome-step-by.svg"
  }
];

for (const item of fixes) {
  const head = await fetch(item.url, { method: "HEAD" });
  if (!head.ok) {
    console.log("SKIP NOT 200:", head.status, item.url);
    continue;
  }
  const post = await b.request(`/blogs/${item.blogId}/posts/${item.postId}`);
  if ((post.content || "").includes("<img")) {
    console.log("ALREADY HAS IMG:", item.postId);
    continue;
  }
  const fig = `<figure class="tr-cover"><img src="${item.url}" alt="${escapeHtml(item.alt)}" width="1200" height="675" loading="eager" /></figure>\n`;
  await b.patchPost(item.blogId, item.postId, { content: fig + post.content });
  console.log("FIXED HEADSTEK POST:", item.postId, "HTTP", head.status);
}
