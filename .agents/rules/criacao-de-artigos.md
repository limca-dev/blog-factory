---
trigger: always_on
---

# Regra de Criação de Artigos, Prompts e Páginas Pilares

Sempre que criar, revisar ou evoluir prompts de geração de artigos, templates editoriais ou páginas pilares neste projeto, encadeie obrigatoriamente as skills globais nesta ordem fixa:

1. **Pauta e Intenção (`open-seo` + `last30days` + `jobs-to-be-done`)**
   - Priorize dores reais, códigos de erro específicos, comparações de preços e buscas recentes nos EUA/UK/CA — nunca temas genéricos ou saturados.
2. **Gancho e Conversão (`viral-hooks` + `copywriting`)**
   - Gere 5 candidatos de título/abertura com pontuações explícitas e selecione o de maior CTR sem clickbait vazio.
3. **Estrutura SEO + GEO (`claude-seo` + `geo-optimizer` + `storytelling`)**
   - Inclua resposta direta **BLUF** (40–60 palavras) logo abaixo da introdução, tabela comparativa HTML, bloco `Key Takeaways`, tensão narrativa (ABT) e `FAQPage` + `TechArticle` em JSON-LD.
4. **Revisão Humana (`dumbify` + `anti-ai-writing`)**
   - Frases curtas (8–18 palavras), voz ativa, parágrafos de no máximo 3–4 linhas e banimento absoluto de clichês de IA (*delve, tapestry, game-changer, landscape, "It's not just X — it's Y"*, excesso de travessões `—`).
5. **Capa e Auditoria (`web-asset-generator` + `ai-seo` + `seo-audit` + `taste-skill` + `impeccable`)**
   - Capa original `1200x675` com alto contraste e aprovação obrigatória no `quality-gate.mjs` com nota mínima **85/100** (caso contrário, acionar auto-correção automática).
