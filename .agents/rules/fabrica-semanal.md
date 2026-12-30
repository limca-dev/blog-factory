---
trigger: always_on
---

# Regra Semanal da Fábrica Dual-Track (Longo Prazo + Curto Prazo)

Toda expansão da fábrica de blogs neste projeto segue obrigatoriamente esta arquitetura em **pares semanais**:

## 1. Regra do Par Obrigatório (1 Longo Prazo + 1 Curto Prazo por Semana)
Sempre que for criar um novo nicho/tema na fábrica, crie exatamente **2 blogs complementares** compartilhando o mesmo `pairId`:
- **Blog A (`track: "long-term"`):**
  - **Monetização:** Google AdSense + Afiliados SaaS/B2B (site 100% limpo, zero scripts de redes agressivas).
  - **Tema XML:** `themes/blogger-adsense-pro.xml`
  - **Cadência & Profundidade:** `dailyTarget: 3` artigos/dia, `minWords: 1400`, Quality Gate mínimo `85/100`.
- **Blog B (`track: "short-term"`):**
  - **Monetização Rápida (Dia 1, fora do AdSense):** Híbrido **Adsterra + Monetag + Adcash + Ofertas CPA/Afiliados Diretos**.
  - **Tema XML:** `themes/blogger-fastcash-pro.xml` (4 zonas isoladas no Layout; nunca empilhar 2 popunders no mesmo clique).
  - **Cadência & Profundidade:** `dailyTarget: 5` artigos/dia, `minWords: 900`, Quality Gate mínimo `85/100` (listas gratuitas, hacks expressos, comparativos ágeis de alto CTR).

## 2. Aprovação Obrigatória do Usuário (Trava de Governança)
- **NUNCA** crie um novo blog ou par semanal sem antes apresentar ao usuário:
  1. O **Tema/Nicho** (baseado em `config/weekly-roadmap.json` ou pesquisa fresca com `open-seo` + `last30days` + `jobs-to-be-done`).
  2. Sugestões de **Nomes** para o Blog de Longo Prazo e para o Blog de Curto Prazo.
- Aguarde a **aprovação explícita do usuário** sobre o tema e os nomes antes de gerar os arquivos `config/blogs/*.json` ou criar os blogs no Blogger.

## 3. Deduplicação Cruzada Anti-Canibalização
- Blogs do mesmo `pairId` **NUNCA** podem publicar a mesma pauta ou palavra-chave exata. O `topic-finder.mjs` e o `run-autopost.mjs` devem cruzar o histórico de ambos os blogs antes de aprovar cada pauta.
