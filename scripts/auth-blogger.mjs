import http from "node:http";
import readline from "node:readline/promises";
import { stdin as input, stdout as output } from "node:process";
import { exec } from "node:child_process";
import { loadEnv, upsertEnvFile } from "../src/utils/env.mjs";
import { BloggerClient } from "../src/publishers/blogger-client.mjs";

loadEnv();

const PORT = 3456;
const REDIRECT_URI = `http://localhost:${PORT}/oauth2callback`;
const SCOPE = "https://www.googleapis.com/auth/blogger";

function openInBrowser(url) {
  const cmd =
    process.platform === "win32"
      ? `start "" "${url}"`
      : process.platform === "darwin"
        ? `open "${url}"`
        : `xdg-open "${url}"`;
  exec(cmd);
}

async function main() {
  const rl = readline.createInterface({ input, output });
  console.log("\n=== ASSISTENTE DE AUTENTICAÇÃO BLOGGER API v3 (OAuth2) ===\n");

  let clientId = process.env.GOOGLE_CLIENT_ID || "";
  let clientSecret = process.env.GOOGLE_CLIENT_SECRET || "";

  if (!clientId) {
    clientId = (await rl.question("Cole seu GOOGLE_CLIENT_ID: ")).trim();
  }
  if (!clientSecret) {
    clientSecret = (await rl.question("Cole seu GOOGLE_CLIENT_SECRET: ")).trim();
  }
  rl.close();

  if (!clientId || !clientSecret) {
    console.error("Erro: GOOGLE_CLIENT_ID e GOOGLE_CLIENT_SECRET são obrigatórios.");
    process.exit(1);
  }

  const authUrl = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  authUrl.searchParams.set("client_id", clientId);
  authUrl.searchParams.set("redirect_uri", REDIRECT_URI);
  authUrl.searchParams.set("response_type", "code");
  authUrl.searchParams.set("scope", SCOPE);
  authUrl.searchParams.set("access_type", "offline");
  authUrl.searchParams.set("prompt", "consent");

  console.log("\n1) Abrindo a tela de autorização do Google no seu navegador...");
  console.log(`   Se não abrir automaticamente, acesse:\n   ${authUrl.toString()}\n`);

  const code = await new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const reqUrl = new URL(req.url, `http://localhost:${PORT}`);
      if (reqUrl.pathname !== "/oauth2callback") {
        res.writeHead(404);
        res.end("Not Found");
        return;
      }
      const err = reqUrl.searchParams.get("error");
      const authCode = reqUrl.searchParams.get("code");
      if (err || !authCode) {
        res.writeHead(400, { "Content-Type": "text/html; charset=utf-8" });
        res.end(`<h2>Erro na autorização: ${err || "código ausente"}</h2>`);
        server.close();
        reject(new Error(err || "Missing OAuth code"));
        return;
      }
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      res.end("<h2>Autorizado com sucesso! Pode fechar esta aba e voltar ao terminal.</h2>");
      server.close();
      resolve(authCode);
    });

    server.listen(PORT, "127.0.0.1", () => {
      openInBrowser(authUrl.toString());
    });
  });

  console.log("2) Trocando código pelo Refresh Token permanente...");
  const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: REDIRECT_URI,
      grant_type: "authorization_code"
    })
  });

  const tokenData = await tokenRes.json();
  if (!tokenRes.ok || !tokenData.refresh_token) {
    console.error("Falha ao obter refresh_token:", tokenData);
    process.exit(1);
  }

  const refreshToken = tokenData.refresh_token;
  const blogger = new BloggerClient({ clientId, clientSecret, refreshToken });
  const blogs = await blogger.listUserBlogs();

  console.log("\n3) Blogs encontrados na sua conta Google:");
  if (blogs.length === 0) {
    console.log("   (Nenhum blog encontrado ainda — crie seu blog em https://www.blogger.com e rode novamente)");
  } else {
    for (const b of blogs) {
      console.log(`   - ${b.name} | ID: ${b.id} | URL: ${b.url}`);
    }
  }

  const envUpdates = {
    GOOGLE_CLIENT_ID: clientId,
    GOOGLE_CLIENT_SECRET: clientSecret,
    BLOGGER_REFRESH_TOKEN: refreshToken
  };
  if (blogs.length > 0 && !process.env.BLOG_ID_TECH_RESOLVE) {
    envUpdates.BLOG_ID_TECH_RESOLVE = blogs[0].id;
  }

  upsertEnvFile(envUpdates);

  console.log("\n✅ Tudo salvo no arquivo local '.env'!");
  console.log("\n=== SECRETS PARA CADASTRAR NO GITHUB ACTIONS ===");
  console.log("GEMINI_API_KEY        =", process.env.GEMINI_API_KEY || "(sua chave do Google AI Studio)");
  console.log("GOOGLE_CLIENT_ID      =", clientId);
  console.log("GOOGLE_CLIENT_SECRET  =", clientSecret);
  console.log("BLOGGER_REFRESH_TOKEN =", refreshToken);
  if (envUpdates.BLOG_ID_TECH_RESOLVE) {
    console.log("BLOG_ID_TECH_RESOLVE  =", envUpdates.BLOG_ID_TECH_RESOLVE);
  }
  console.log("");
}

main().catch((err) => {
  console.error("Erro no assistente OAuth:", err.message);
  process.exit(1);
});
