# Guia Passo a Passo — Colocar a Fábrica de Blogs no Ar Hoje (Custo R$ 0,00)

Siga estes 5 passos curtos (leva cerca de 15 minutos no total) para ativar o Blog #1 no Blogspot e deixar o robô publicando sozinho na nuvem todos os dias.

---

## Passo 1: Criar o Blog no Blogger e Instalar o Tema XML (3 min)
1. Acesse [https://www.blogger.com](https://www.blogger.com) com sua Conta Google e clique em **Criar blog**.
2. **Título:** `TechResolveHQ`
3. **Endereço (URL):** tente `techresolvehq.blogspot.com` *(ou `techresolve-hq.blogspot.com`, `techresolveguides.blogspot.com`)*.
4. No menu esquerdo do Blogger, clique em **Configurações -> Básico -> Idioma do blog** e mude para **Inglês (Estados Unidos)**.
5. Ainda no menu esquerdo, clique em **Tema** -> setinha ao lado de **Personalizar** -> **Restaurar** -> **Fazer upload** e selecione o arquivo `themes/blogger-adsense-pro.xml` desta pasta.
6. Atualize o campo `"siteUrl"` no arquivo `config/blogs/tech-resolve-hq.json` com a URL exata que você escolheu.

---

## Passo 2: Pegar sua Chave Gratuita do Google Gemini (1 min)
1. Acesse [https://aistudio.google.com/apikey](https://aistudio.google.com/apikey).
2. Clique em **Create API key** (100% gratuito, sem cartão de crédito).
3. Crie uma cópia do arquivo `.env.example` chamada `.env` e cole sua chave em `GEMINI_API_KEY=...`.

---

## Passo 3: Ativar a Blogger API v3 Gratuita e Rodar `npm.cmd run auth` (5 min)
1. Acesse [https://console.cloud.google.com/](https://console.cloud.google.com/) com a mesma Conta Google e crie um projeto chamado `blog-factory`.
2. No menu **APIs e serviços -> Biblioteca**, pesquise **Blogger API** e clique em **Ativar**.
3. Em **APIs e serviços -> Tela de permissão OAuth**:
   - Tipo: **Externo** -> Nome do app: `Blog Factory` -> salve.
   - Em **Usuários de teste (Test users)**, adicione o **seu próprio e-mail do Google**!
4. Em **Credenciais -> Criar credenciais -> ID do cliente OAuth**:
   - Tipo de aplicativo: **Aplicativo da Web**.
   - Em **URIs de redirecionamento autorizados**, adicione exatamente:
     `http://localhost:3456/oauth2callback`
   - Copie o **Client ID** e o **Client Secret**.
5. No terminal desta pasta, rode:
   ```powershell
   npm.cmd run auth
   ```
   O assistente abrirá seu navegador, salvará o `BLOGGER_REFRESH_TOKEN` permanente e detectará seu `BLOG_ID_TECH_RESOLVE` automaticamente no `.env`!

---

## Passo 4: Lançar o Blog Hoje com 1 Comando (Páginas AdSense + 5 Artigos Pilares)
1. Primeiro, crie um repositório **público** gratuito no [GitHub](https://github.com/new) (ex: `blog-factory`) e coloque `seu-usuario/blog-factory` em `GITHUB_REPO_SLUG=` no seu `.env`.
2. Rode o lançamento inicial:
   ```powershell
   npm.cmd run bootstrap
   ```
   Ele publicará automaticamente as **5 páginas obrigatórias do AdSense** (*About Us, Contact Us, Privacy Policy, Terms of Service, Editorial Policy*) e os **5 primeiros artigos pilares** com capas exclusivas e links internos!

---

## Passo 5: Ativar o Robô na Nuvem 24/7 (GitHub Actions)
1. Suba esta pasta para o repositório público do GitHub *(o `.gitignore` já protege seu `.env` para que nunca vaze!)*.
2. No GitHub, vá em **Settings -> Secrets and variables -> Actions -> New repository secret** e cadastre os 5 segredos que o `npm.cmd run auth` imprimiu:
   - `GEMINI_API_KEY`
   - `GOOGLE_CLIENT_ID`
   - `GOOGLE_CLIENT_SECRET`
   - `BLOGGER_REFRESH_TOKEN`
   - `BLOG_ID_TECH_RESOLVE`
3. Vá na aba **Actions -> Daily Auto-Post Blog Factory -> Run workflow** para fazer o primeiro disparo na nuvem. A partir daí, o robô publicará **3 artigos/dia** sozinho mesmo com seu PC desligado!

---

## Próximos Passos para Monetização (Semanas 1 a 4)
- **Dia 1:** Cadastre a URL do seu blog no **Google Search Console** e no **Bing Webmaster Tools** enviando o sitemap `https://SEU-BLOG.blogspot.com/sitemap.xml`.
- **Semana 3–4 (~40+ artigos publicados):** No painel do Blogger, abra a aba **Ganhos** e conecte sua conta do **Google AdSense**. Assim que aprovar, os 4 espaços de anúncios já embutidos no tema XML começarão a exibir anúncios automaticamente.
- **Renda Extra com Afiliados:** Quando se cadastrar em programas de afiliados SaaS (Hostinger, Make, NordVPN, ClickUp, etc.), basta colar seu link em `config/affiliates.json` e mudar `"active": true`.
- **Criar o Blog #2 (Fábrica):** Crie um segundo blog no Blogger, duplique `config/blogs/tech-resolve-hq.json` com o novo nicho (ex: `home-energy-us.json`) e adicione o novo `BLOG_ID_...` nos Secrets do GitHub!
