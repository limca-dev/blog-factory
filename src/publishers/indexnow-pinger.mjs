/**
 * Notifies search engines about newly published URLs.
 * - IndexNow (Bing, Yahoo, DuckDuckGo, Yandex, Seznam) when INDEXNOW_KEY is set.
 * - Verifies Blogger sitemap/RSS feed health for fast Google & Bing discovery.
 */
export async function notifySearchEngines({ postUrl, siteUrl, indexNowKey }) {
  const results = [];

  if (indexNowKey && postUrl && siteUrl) {
    try {
      const host = new URL(siteUrl).hostname;
      const res = await fetch("https://api.indexnow.org/indexnow", {
        method: "POST",
        headers: { "Content-Type": "application/json; charset=utf-8" },
        body: JSON.stringify({
          host,
          key: indexNowKey,
          urlList: [postUrl]
        })
      });
      results.push({ engine: "indexnow", status: res.status, ok: res.ok });
    } catch (err) {
      results.push({ engine: "indexnow", ok: false, error: err.message });
    }
  }

  if (siteUrl) {
    try {
      const sitemapUrl = `${siteUrl.replace(/\/$/, "")}/sitemap.xml`;
      const res = await fetch(sitemapUrl, { method: "HEAD" });
      results.push({ engine: "sitemap-check", url: sitemapUrl, status: res.status, ok: res.ok });
    } catch (err) {
      results.push({ engine: "sitemap-check", ok: false, error: err.message });
    }
  }

  return results;
}
