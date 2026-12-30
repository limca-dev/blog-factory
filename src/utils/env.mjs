import fs from "node:fs";
import path from "node:path";

/**
 * Loads key=value pairs from .env into process.env without overriding
 * existing environment variables (so GitHub Actions Secrets always win).
 */
export function loadEnv(cwd = process.cwd()) {
  const envPath = path.join(cwd, ".env");
  if (!fs.existsSync(envPath)) return;

  const raw = fs.readFileSync(envPath, "utf8");
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eqIndex = trimmed.indexOf("=");
    if (eqIndex === -1) continue;
    const key = trimmed.slice(0, eqIndex).trim();
    let value = trimmed.slice(eqIndex + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (process.env[key] === undefined || process.env[key] === "") {
      process.env[key] = value;
    }
  }
}

/**
 * Updates or appends keys in local .env file safely.
 */
export function upsertEnvFile(updates, cwd = process.cwd()) {
  const envPath = path.join(cwd, ".env");
  const examplePath = path.join(cwd, ".env.example");

  let content = "";
  if (fs.existsSync(envPath)) {
    content = fs.readFileSync(envPath, "utf8");
  } else if (fs.existsSync(examplePath)) {
    content = fs.readFileSync(examplePath, "utf8");
  }

  for (const [key, value] of Object.entries(updates)) {
    const escaped = String(value ?? "").replace(/\r?\n/g, "");
    const regex = new RegExp(`^${key}=.*$`, "m");
    if (regex.test(content)) {
      content = content.replace(regex, `${key}=${escaped}`);
    } else {
      content = `${content.trimEnd()}\n${key}=${escaped}\n`;
    }
  }

  fs.writeFileSync(envPath, content, "utf8");
}

export function resolveBlogId(blogConfig) {
  const fromEnv = blogConfig.blogIdEnvVar ? String(process.env[blogConfig.blogIdEnvVar] || "").trim() : "";
  if (/^\d{10,}$/.test(fromEnv)) {
    return fromEnv;
  }
  const extracted = fromEnv.match(/\b(\d{10,})\b/)?.[1];
  if (extracted) {
    return extracted;
  }
  return String(blogConfig.blogId || "").trim();
}
