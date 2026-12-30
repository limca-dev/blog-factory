import fs from "node:fs";
import path from "node:path";
import { loadEnv } from "../src/utils/env.mjs";

loadEnv();

const EXCLUDED_DIRS = new Set(["node_modules", "preview", "tmp", ".git"]);
const EXCLUDED_FILES = new Set([".env", "Thumbs.db", ".DS_Store"]);

function collectFiles(rootDir, currentDir = rootDir) {
  const results = [];
  for (const entry of fs.readdirSync(currentDir, { withFileTypes: true })) {
    const fullPath = path.join(currentDir, entry.name);
    const relPath = path.relative(rootDir, fullPath).replace(/\\/g, "/");

    if (entry.isDirectory()) {
      if (EXCLUDED_DIRS.has(entry.name)) continue;
      results.push(...collectFiles(rootDir, fullPath));
    } else {
      if (EXCLUDED_FILES.has(entry.name) || entry.name.startsWith(".env.")) {
        if (entry.name !== ".env.example") continue;
      }
      results.push({ fullPath, relPath });
    }
  }
  return results;
}

async function uploadFile({ owner, repo, token, relPath, fullPath }) {
  const url = `https://api.github.com/repos/${owner}/${repo}/contents/${relPath.split("/").map(encodeURIComponent).join("/")}`;
  const headers = {
    Authorization: `Bearer ${token}`,
    Accept: "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28",
    "User-Agent": "blog-factory-uploader"
  };

  let existingSha = null;
  const checkRes = await fetch(url, { headers });
  if (checkRes.ok) {
    const existing = await checkRes.json();
    existingSha = existing.sha || null;
  }

  const contentBase64 = fs.readFileSync(fullPath).toString("base64");
  const putRes = await fetch(url, {
    method: "PUT",
    headers: { ...headers, "Content-Type": "application/json" },
    body: JSON.stringify({
      message: `chore: sync ${relPath}`,
      content: contentBase64,
      ...(existingSha ? { sha: existingSha } : {})
    })
  });

  if (!putRes.ok) {
    const errText = await putRes.text();
    throw new Error(`Failed uploading ${relPath} (${putRes.status}): ${errText}`);
  }
}

async function main() {
  const token = process.env.GITHUB_TOKEN || process.argv[2] || "";
  const repoSlug = process.env.GITHUB_REPO_SLUG || "";
  if (!token) {
    console.error("Uso: node --use-system-ca scripts/push-to-github.mjs <SEU_GITHUB_TOKEN>");
    process.exit(1);
  }
  if (!repoSlug.includes("/")) {
    console.error("Erro: GITHUB_REPO_SLUG ausente no .env (ex: usuario/blog-factory).");
    process.exit(1);
  }

  const [owner, repo] = repoSlug.split("/");
  const files = collectFiles(process.cwd());
  console.log(`Enviando ${files.length} arquivos para https://github.com/${owner}/${repo} (ignorando .env e preview/)...`);

  for (const file of files) {
    await uploadFile({ owner, repo, token, ...file });
    console.log(`  [OK] ${file.relPath}`);
  }

  console.log(`\n✅ Todos os ${files.length} arquivos foram enviados com sucesso para https://github.com/${owner}/${repo}!`);
}

main().catch((err) => {
  console.error("Erro no upload:", err.message);
  process.exit(1);
});
