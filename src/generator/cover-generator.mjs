import fs from "node:fs";
import path from "node:path";
import { escapeHtml } from "../utils/slug.mjs";

function wrapTitle(title, maxCharsPerLine = 27, maxLines = 3) {
  const words = String(title || "").trim().split(/\s+/);
  const lines = [];
  let current = "";

  for (const word of words) {
    const next = current ? `${current} ${word}` : word;
    if (next.length <= maxCharsPerLine) {
      current = next;
    } else {
      if (current) lines.push(current);
      current = word;
      if (lines.length === maxLines - 1) break;
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current);
  }
  if (lines.length === maxLines && words.join(" ").length > lines.join(" ").length) {
    lines[maxLines - 1] = `${lines[maxLines - 1].slice(0, maxCharsPerLine - 3)}...`;
  }
  return lines;
}

export function buildCoverSvg({
  title,
  brandName = "TechResolveHQ",
  badgeText = "TECH GUIDE",
  accentColor = "#2563EB"
}) {
  const lines = wrapTitle(title, 26, 3);
  const lineHeight = 76;
  const startY = lines.length === 2 ? 290 : lines.length === 1 ? 330 : 250;

  const titleSvg = lines
    .map(
      (line, idx) =>
        `<text x="88" y="${startY + idx * lineHeight}" fill="#F8FAFC" font-family="DejaVu Sans, Arial, Helvetica, sans-serif" font-size="60" font-weight="700" letter-spacing="-1">${escapeHtml(line)}</text>`
    )
    .join("\n    ");

  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="675" viewBox="0 0 1200 675">
  <defs>
    <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#0B1120"/>
      <stop offset="100%" stop-color="#1E293B"/>
    </linearGradient>
    <linearGradient id="accentGlow" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="${accentColor}" stop-opacity="0.95"/>
      <stop offset="100%" stop-color="${accentColor}" stop-opacity="0.25"/>
    </linearGradient>
  </defs>

  <rect width="1200" height="675" fill="url(#bg)"/>
  <circle cx="1060" cy="110" r="240" fill="${accentColor}" fill-opacity="0.14"/>
  <circle cx="1120" cy="590" r="190" fill="${accentColor}" fill-opacity="0.10"/>

  <!-- Subtle editorial grid frame -->
  <rect x="44" y="44" width="1112" height="587" rx="20" fill="none" stroke="#334155" stroke-width="1.5"/>
  <rect x="44" y="44" width="1112" height="8" rx="4" fill="url(#accentGlow)"/>

  <!-- Pillar Badge -->
  <rect x="88" y="108" width="210" height="44" rx="8" fill="${accentColor}"/>
  <text x="193" y="137" text-anchor="middle" fill="#FFFFFF" font-family="DejaVu Sans, Arial, Helvetica, sans-serif" font-size="20" font-weight="700" letter-spacing="1.5">${escapeHtml(badgeText)}</text>

  <!-- Main Title -->
  ${titleSvg}

  <!-- Bottom Editorial Footer -->
  <line x1="88" y1="538" x2="1112" y2="538" stroke="#334155" stroke-width="1.5"/>
  <circle cx="104" cy="580" r="10" fill="${accentColor}"/>
  <text x="128" y="588" fill="#E2E8F0" font-family="DejaVu Sans, Arial, Helvetica, sans-serif" font-size="26" font-weight="700">${escapeHtml(brandName)}</text>
  <text x="1112" y="588" text-anchor="end" fill="#94A3B8" font-family="DejaVu Sans, Arial, Helvetica, sans-serif" font-size="22">Verified Guide  •  Step-by-Step</text>
</svg>`;
}

/**
 * Generates an original 1200x675 (16:9) editorial cover image.
 * Outputs PNG when optional @resvg/resvg-js is installed (e.g. GitHub Actions),
 * or falls back seamlessly to crisp zero-dependency SVG locally.
 */
export async function generateCoverImage({
  title,
  brandName = "TechResolveHQ",
  badgeText = "TECH GUIDE",
  accentColor = "#2563EB",
  outputPath
}) {
  const svg = buildCoverSvg({ title, brandName, badgeText, accentColor });
  fs.mkdirSync(path.dirname(outputPath), { recursive: true });

  try {
    const { Resvg } = await import("@resvg/resvg-js");
    const resvg = new Resvg(svg, {
      fitTo: { mode: "width", value: 1200 },
      font: { loadSystemFonts: true }
    });
    const pngBuffer = resvg.render().asPng();
    const pngPath = outputPath.replace(/\.(svg|png)$/i, ".png");
    fs.writeFileSync(pngPath, pngBuffer);
    return {
      outputPath: pngPath,
      fileName: path.basename(pngPath),
      format: "png",
      bytes: pngBuffer.length,
      width: 1200,
      height: 675
    };
  } catch {
    const svgPath = outputPath.replace(/\.(svg|png)$/i, ".svg");
    fs.writeFileSync(svgPath, svg, "utf8");
    return {
      outputPath: svgPath,
      fileName: path.basename(svgPath),
      format: "svg",
      bytes: Buffer.byteLength(svg, "utf8"),
      width: 1200,
      height: 675
    };
  }
}

export function buildCoverCdnUrl({ repoSlug, blogId, fileName, branch = "main" }) {
  if (!repoSlug || !fileName) return "";
  return `https://cdn.jsdelivr.net/gh/${repoSlug}@${branch}/public/covers/${blogId}/${fileName}`;
}

/**
 * Uploads a generated cover file directly to GitHub BEFORE publishing to Blogger,
 * returning the immutable commit-pinned jsDelivr URL (zero 404 cache race!).
 */
export async function uploadCoverToGitHubAndVerify({
  repoSlug,
  githubToken,
  blogId,
  fileName,
  localPath
}) {
  if (!repoSlug || !githubToken || !fs.existsSync(localPath)) {
    return "";
  }
  const [owner, repo] = repoSlug.split("/");
  const relPath = `public/covers/${blogId}/${fileName}`;
  const apiUrl = `https://api.github.com/repos/${owner}/${repo}/contents/${relPath
    .split("/")
    .map(encodeURIComponent)
    .join("/")}`;
  const headers = {
    Authorization: `Bearer ${githubToken}`,
    Accept: "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28",
    "User-Agent": "blog-factory-cover-uploader",
    "Content-Type": "application/json"
  };

  let existingSha = null;
  const check = await fetch(apiUrl, { headers });
  if (check.ok) {
    existingSha = (await check.json()).sha || null;
  }

  const contentBase64 = fs.readFileSync(localPath).toString("base64");
  const putRes = await fetch(apiUrl, {
    method: "PUT",
    headers,
    body: JSON.stringify({
      message: `chore(cover): upload ${relPath} [skip ci]`,
      content: contentBase64,
      ...(existingSha ? { sha: existingSha } : {})
    })
  });
  if (!putRes.ok) {
    console.warn(`[Cover] GitHub upload failed (${putRes.status}); skipping unverified cover URL.`);
    return "";
  }
  const putJson = await putRes.json();
  const commitSha = putJson?.commit?.sha || "main";
  const cdnUrl = buildCoverCdnUrl({ repoSlug, blogId, fileName, branch: commitSha });

  // Verify HTTP 200 on jsDelivr before embedding in Blogger HTML
  for (let attempt = 1; attempt <= 4; attempt++) {
    try {
      const head = await fetch(cdnUrl, { method: "HEAD" });
      if (head.ok) return cdnUrl;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 2500 * attempt));
  }
  console.warn(`[Cover] CDN did not return HTTP 200 in time for ${cdnUrl}; omitting broken img.`);
  return "";
}
