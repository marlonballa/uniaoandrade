# Estudo gamificado da graduação: plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Criar a área `/graduacao/treinar` com blocos de treino gamificados e o Teste de Assimilação (Grupos Kumon), gerados ao vivo do Construtor, e uma aba "Aprendizado" anônima no `/admin/graduacao`.

**Architecture:** Um motor em TypeScript puro (`lib/graduation/study-*.ts`) recebe o `GraduationCurriculum` publicado e um gerador aleatório com semente, e devolve exercícios, sessões de bloco e testes. A página server carrega o currículo como a `/graduacao` já faz e os componentes client rodam o motor. Ao fim de cada partida um relatório anônimo vai para uma rota pública que grava no Neon; uma rota admin agrega esses dados para a nova aba.

**Tech Stack:** Next.js 16 App Router, React 19, Tailwind 4, Neon (`@neondatabase/serverless`), testes `node --test` com o carregador TS dos `lib/graduation/*.test.mjs`.

**Spec:** `docs/superpowers/specs/2026-12-14-estudo-gamificado-graduacao-design.md` (wireframes: https://claude.ai/artifact/SEw7LK5z58ERHLnPA5iKGz)

## Global Constraints

- Todo texto de interface em Português do Brasil, sem travessão (—), sem "não é X, é Y", sem emoji, sem linguagem de competição ou urgência (`PRODUCT.md`).
- Tokens de `frontend/DESIGN.md`: `navy-deep`, `navy`, `navy-light`, `paper`, `surface`, `ink`, `muted`, `line`, `red`/`red-deep` só como acento; `font-display` (Unbounded) em títulos, `font-sans` (Space Grotesk) no resto. Nunca `gray-*`.
- Mobile first; alvos de toque com no mínimo 44px; botões reais (`<button>`, `<a href>`), `aria-label` em botões só com ícone.
- Nada salvo no aparelho: sem `localStorage`/`sessionStorage` no fluxo de estudo.
- Nenhum dado pessoal no relatório; nenhum IP gravado em claro.
- O conteúdo vem só de `buildCumulativeExamView(curriculum, belt, { scope: "cumulative" })`, que já aplica `category.cumulative`, ignora itens arquivados e categorias ocultas.
- Constantes fixas: `BLOCK_SIZE = 10`; `TEST_SIZE = 20`; `TEST_MIN_POOL = 3`; tempos padrão por formato em ms: `choice 12000`, `media-to-name 15000`, `name-to-media 15000`, `match 30000`, `memory 45000`, `order 30000`.
- Vídeos por `https://www.youtube-nocookie.com/embed/<id>?rel=0`; miniaturas por `https://img.youtube.com/vi/<id>/hqdefault.jpg` (mesmo padrão de `components/blog/VideoStories.tsx`).
- Cada novo `*.test.mjs` entra no script `test` de `frontend/package.json`.

## Review Focus

1. Faixa com poucos itens (ex.: só Kibon Donjak na Branca) ou categoria com 1 a 3 itens: o motor devolve blocos menores ou omite a categoria, sem travar nem repetir a mesma alternativa duas vezes. Teste em Task 2 e Task 4.
2. Títulos duplicados entre faixas (o Construtor permite o mesmo movimento em outra faixa): alternativas de uma pergunta nunca têm dois rótulos iguais. Teste em Task 2.
3. `?faixa=` inválida ou ausente na URL: cai na primeira faixa, sem erro 500. Teste em Task 7 (função `resolveStudyBelt`).
4. Relatório malicioso ou grande na rota pública (campos extras, 500 respostas, `correct` maior que `total`, ids enormes): rejeitado com 400 sem tocar no banco. Teste em Task 5.
5. Item removido do Construtor depois de ter respostas registradas: a aba Aprendizado mostra "Item removido" em vez de quebrar. Teste em Task 6.

---

### Task 1: Tipos, gerador aleatório e conjunto da faixa

**Files:**
- Create: `frontend/lib/graduation/study-types.ts`, `frontend/lib/graduation/study-random.ts`, `frontend/lib/graduation/study-pool.ts`
- Test: `frontend/lib/graduation/study-engine.test.mjs` (copiar o cabeçalho de carregamento TS e aliases de `rules.test.mjs`)
- Modify: `frontend/package.json` (script `test`)

**Interfaces:**
- Produces (`study-types.ts`):
  ```ts
  export type StudyFormat = "choice" | "media-to-name" | "name-to-media" | "match" | "memory" | "order";
  export type StudyMedia = { kind: "video"; videoId: string } | { kind: "image"; url: string; alt: string };
  export type StudyPoolEntry = { item: GraduationItem; category: GraduationCategory; originBelt: GraduationBelt; isNew: boolean };
  export type ChoiceVariant = "title-to-subtitle" | "subtitle-to-title" | "item-to-belt";
  export type ChoiceOption = { id: string; label: string; media: StudyMedia | null };
  export type SingleAnswerExercise = { id: string; format: "choice" | "media-to-name" | "name-to-media"; categoryId: string; itemId: string; itemBeltSlug: string; variant: ChoiceVariant | null; prompt: string; promptMedia: StudyMedia | null; options: ChoiceOption[]; correctOptionId: string; standardMs: number };
  export type PairExercise = { id: string; format: "match" | "memory"; categoryId: string; prompt: string; pairs: { itemId: string; itemBeltSlug: string; left: string; right: string }[]; standardMs: number };
  export type OrderExercise = { id: string; format: "order"; categoryId: string; prompt: string; steps: { itemId: string; itemBeltSlug: string; label: string }[]; standardMs: number };
  export type StudyExercise = SingleAnswerExercise | PairExercise | OrderExercise;
  export type StudyAnswer = { exerciseId: string; format: StudyFormat; categoryId: string; items: { itemId: string; itemBeltSlug: string }[]; correct: boolean; responseMs: number };
  export const STUDY_STANDARD_MS: Record<StudyFormat, number>; // valores das Global Constraints
  export const BLOCK_SIZE = 10; export const TEST_SIZE = 20; export const TEST_MIN_POOL = 3;
  ```
- Produces (`study-random.ts`): `type Rng = () => number`; `createRng(seed: number): Rng` (mulberry32); `shuffle<T>(list: readonly T[], rng: Rng): T[]` (Fisher-Yates, não muta); `randomSeed(): number` (usa `crypto.getRandomValues`).
- Produces (`study-pool.ts`): `buildStudyPool(curriculum, beltSlug, options?: { categoryId?: string | null }): StudyPoolEntry[]`; `itemMedia(item: GraduationItem): StudyMedia | null` (vídeo tem prioridade sobre imagem; `imageAlt` vazio vira o título).

- [ ] **Step 1: Write the failing tests** em `study-engine.test.mjs`, usando um currículo de teste montado no arquivo (fixture `makeCurriculum()` com 3 faixas Branca/Amarela/Verde, uma categoria cumulativa "Kibon Donjak" com 5 itens na Branca e 4 na Verde, uma categoria não cumulativa "Fisico" com 2 itens em cada faixa, uma categoria oculta com 1 item e 1 item arquivado):
  - `createRng(42)` chamado duas vezes gera as mesmas 5 primeiras saídas; `shuffle([1,2,3,4,5], createRng(1))` mantém os mesmos elementos e não muta a entrada.
  - `buildStudyPool(c, "verde")` tem 9 itens de Kibon Donjak (5 com `isNew: false`, 4 com `isNew: true`) e só os 2 itens de Fisico da Verde; não contém o item arquivado nem o da categoria oculta.
  - `buildStudyPool(c, "verde", { categoryId: kibonId })` tem só itens de Kibon Donjak.
  - `itemMedia` devolve `{ kind: "video", videoId }` quando há vídeo e imagem; `{ kind: "image", url, alt: title }` quando só há imagem sem alt; `null` sem mídia.
- [ ] **Step 2:** Run `cd frontend && node --test lib/graduation/study-engine.test.mjs` → FAIL (módulos não existem).
- [ ] **Step 3:** Implementar os três arquivos. `buildStudyPool` achata `buildCumulativeExamView(...).groups` mantendo a ordem (categoria, faixa, ordem de execução) e mapeia `isNewInTargetBelt` para `isNew`.
- [ ] **Step 4:** Rodar de novo → PASS. Adicionar `lib/graduation/study-engine.test.mjs` ao script `test` e rodar `npm test` → PASS.
- [ ] **Step 5:** Commit `feat(study): add study engine types, seeded rng and belt pool`.

### Task 2: Geradores de exercício e elegibilidade

**Files:**
- Create: `frontend/lib/graduation/study-exercises.ts`
- Test: `frontend/lib/graduation/study-engine.test.mjs`

**Interfaces:**
- Consumes: Task 1.
- Produces:
  - `eligibleFormats(pool: StudyPoolEntry[], categoryId: string): StudyFormat[]` (regras da seção "Elegibilidade" do spec).
  - `buildSingleAnswerExercise(format: "choice" | "media-to-name" | "name-to-media", target: StudyPoolEntry, pool: StudyPoolEntry[], rng: Rng): SingleAnswerExercise | null`
  - `buildPairExercise(format: "match" | "memory", pool: StudyPoolEntry[], categoryId: string, rng: Rng, preferItemIds?: string[]): PairExercise | null` (relação: 4 pares, ou 3 se só houver 3; memória: exatamente 4)
  - `buildOrderExercise(pool: StudyPoolEntry[], categoryId: string, rng: Rng): OrderExercise | null`
  - `pickDistractors(target: StudyPoolEntry, candidates: StudyPoolEntry[], count: number, rng: Rng): StudyPoolEntry[]` (mesma categoria, rótulo diferente do alvo e entre si sem diferenciar maiúsculas e espaços, ordenados por distância de faixa e sorteados dentro do mesmo empate)
- Textos dos enunciados (exatos): choice `title-to-subtitle` → `O que significa ${title}?`; `subtitle-to-title` → `Qual é o nome em coreano de "${subtitle}"?`; `item-to-belt` → `Em que faixa ${title} passa a ser cobrado?` (opções = nomes das faixas, alvo + até 3 faixas do conjunto); media-to-name → `Qual é o nome deste movimento?`; name-to-media → `Qual opção mostra ${title}?`; match → `Ligue cada nome à tradução`; memory → `Encontre os pares: nome e tradução`; order por faixa → `Monte a sequência da ${belt.name} na ordem de execução`; order por faixas → `Coloque na ordem das faixas`.
- Ids de exercício: `${format}:${itemId}` (resposta única) ou `${format}:${categoryId}:${itemIds.join(",")}`.

- [ ] **Step 1: Write the failing tests:**
  - choice: 4 opções, rótulos distintos, exatamente uma com id igual a `correctOptionId`, e o rótulo correto é o `subtitle` do alvo (variante `title-to-subtitle`).
  - Rótulos duplicados: com dois itens de mesmo título em faixas diferentes, nenhuma pergunta tem opções repetidas (Review Focus 2).
  - Categoria com 3 itens: `eligibleFormats` não inclui `choice`; `buildSingleAnswerExercise("choice", ...)` devolve `null` (Review Focus 1).
  - media-to-name: `promptMedia` igual a `itemMedia(target.item)`; name-to-media devolve 4 opções todas com `media.kind` igual ao do alvo, ou `null` se faltarem 3 itens com o mesmo tipo de mídia.
  - order: com 5 itens de Kibon Donjak na Branca, devolve 4 passos contínuos na ordem de `item.order`; categoria com um item por faixa em 3 faixas devolve passos na ordem das faixas; categoria com 2 itens devolve `null`.
  - memory: 4 pares, todos com `right` igual ao `subtitle`; itens sem `subtitle` nunca entram em match/memory.
  - `pickDistractors` prefere itens da faixa mais próxima: alvo na Verde, candidatos na Amarela e na Branca, `count: 1` → o da Amarela.
- [ ] **Step 2:** Rodar → FAIL.
- [ ] **Step 3:** Implementar. Variante de choice sorteada entre as disponíveis para o alvo (`title-to-subtitle`/`subtitle-to-title` exigem `subtitle`; `item-to-belt` exige categoria cumulativa e 2+ faixas no conjunto da categoria). `standardMs` de `STUDY_STANDARD_MS`.
- [ ] **Step 4:** Rodar → PASS.
- [ ] **Step 5:** Commit `feat(study): generate exercises from curriculum items with eligibility rules`.

### Task 3: Bloco de treino e sessão com repetição do erro

**Files:**
- Create: `frontend/lib/graduation/study-block.ts`
- Test: `frontend/lib/graduation/study-engine.test.mjs`

**Interfaces:**
- Consumes: Tasks 1 e 2.
- Produces:
  - `BLOCK_FORMAT_SEQUENCE: readonly StudyFormat[] = ["choice","media-to-name","choice","match","name-to-media","choice","memory","media-to-name","choice","order"]`
  - `buildStudyBlock(curriculum: GraduationCurriculum, beltSlug: string, options: { categoryId: string | null; rng: Rng; onlyItemIds?: string[] }): StudyExercise[]`
  - `type BlockSession = { queue: StudyExercise[]; position: number; answers: StudyAnswer[]; requeueCount: Record<string, number> }`
  - `createBlockSession(exercises: StudyExercise[]): BlockSession`
  - `currentExercise(session: BlockSession): StudyExercise | null`
  - `answerBlockExercise(session: BlockSession, answer: StudyAnswer): BlockSession` (puro; se `correct === false`, acrescenta ao fim da fila uma cópia com id `${baseId}#r${n}`)
  - `getBlockSummary(session: BlockSession): { total: number; firstTryCorrect: number; redone: number; weakItemIds: string[]; finished: boolean }` (`total` = exercícios originais; `weakItemIds` = itens de exercícios errados pelo menos uma vez, sem repetição, na ordem em que foram errados)
- Regras: alvos de resposta única escolhidos primeiro entre itens `isNew`, depois os demais, sem repetir alvo dentro do bloco enquanto houver itens; no bloco "Misturado" (`categoryId: null`) cada posição alterna categoria; formato inelegível cai para `choice`, e se nem `choice` for possível a posição é pulada. `onlyItemIds` restringe os alvos (botão "Treinar o que errei").

- [ ] **Step 1: Write the failing tests:**
  - Bloco de Kibon Donjak na Verde: 10 exercícios, os 4 primeiros alvos de resposta única são itens novos, o último é `order`.
  - Mesmo `createRng(7)` → mesmo bloco (determinismo).
  - Faixa com só 3 itens no total: bloco com menos de 10 exercícios e nenhum `choice` (Review Focus 1).
  - Sessão: responder errado o 1º exercício e certo todos os outros → fila com 11 entradas, `finished` só depois de acertar a cópia `#r1`; `getBlockSummary` dá `firstTryCorrect: 9`, `redone: 1`, `weakItemIds` com o item do 1º.
  - `onlyItemIds: [x]` → todos os exercícios de resposta única têm `itemId === x`.
- [ ] **Step 2:** Rodar → FAIL. **Step 3:** Implementar. **Step 4:** Rodar → PASS.
- [ ] **Step 5:** Commit `feat(study): build training blocks and requeue missed exercises`.

### Task 4: Teste de Assimilação e Grupos Kumon

**Files:**
- Create: `frontend/lib/graduation/study-assessment.ts`
- Test: `frontend/lib/graduation/study-engine.test.mjs`

**Interfaces:**
- Consumes: Tasks 1 e 2.
- Produces:
  - `type KumonGroup = 1 | 2 | 3 | 4`
  - `KUMON_GROUP_LABELS: Record<KumonGroup, string> = { 1: "Pronto para o exame", 2: "Quase lá", 3: "Continue treinando", 4: "Vale revisar" }`
  - `allocateQuestions(sizes: { categoryId: string; size: number }[], total: number): Record<string, number>` (proporcional, maior resto, mínimo 1 por categoria com `size > 0`; se houver mais categorias que perguntas, as maiores primeiro)
  - `buildAssessment(curriculum, beltSlug, rng: Rng): { exercises: SingleAnswerExercise[]; standardMs: number } | null` (tamanho = `TEST_SIZE` se o conjunto tiver 10+ itens, senão 2 x itens; `null` abaixo de `TEST_MIN_POOL`; um mesmo item só repete com formato ou variante diferente; ordem final embaralhada)
  - `classifyKumonGroup(input: { correct: number; total: number; elapsedMs: number; standardMs: number }): KumonGroup` (regras do spec)
  - `summarizeAssessment(exercises: SingleAnswerExercise[], answers: StudyAnswer[]): { correct: number; total: number; byCategory: { categoryId: string; correct: number; total: number }[]; missedItemIds: string[] }`

- [ ] **Step 1: Write the failing tests:**
  - `classifyKumonGroup`: 18/20 em 240000 de 240000 → 1; 18/20 em 250000 → 2; 15/20 no tempo → 2; 15/20 fora do tempo → 3; 12/20 → 3; 11/20 → 4.
  - `allocateQuestions([{a,9},{b,4},{c,2}], 20)` soma 20 e dá `{a:12,b:5,c:3}`; com uma categoria de tamanho 0, ela não aparece.
  - `buildAssessment` na Verde do fixture: 20 exercícios, só formatos de resposta única, `standardMs` igual à soma dos `standardMs`, sem duas perguntas com o mesmo `id`.
  - Conjunto com 2 itens → `null`; com 5 itens → 10 perguntas.
  - `summarizeAssessment` com 2 erros em Kibon Donjak → `byCategory` correto e `missedItemIds` com os 2 itens.
- [ ] **Step 2:** Rodar → FAIL. **Step 3:** Implementar. **Step 4:** Rodar → PASS.
- [ ] **Step 5:** Commit `feat(study): add assimilation test builder and Kumon group rules`.

### Task 5: Relatório anônimo: validação, tabela e rota pública

**Files:**
- Create: `frontend/db/migrations/009_graduation_study_reports.sql`, `frontend/lib/graduation/study-report.ts`, `frontend/lib/graduation/study-db.ts`, `frontend/app/api/graduation/study-reports/route.ts`
- Modify: `frontend/lib/graduation/db.ts` (exportar `adaptNeonSql`), `frontend/lib/open-andrade/rate-limit.ts` (acrescentar o propósito `"study-report"` ao tipo dos dois `purpose`)
- Test: `frontend/lib/graduation/study-report.test.mjs`, `frontend/lib/graduation/study-db.test.mjs` (mock de `GraduationSqlClient` no padrão de `db.test.mjs`)

**Interfaces:**
- Produces (`study-report.ts`):
  ```ts
  export type StudyReportAnswer = { itemId: string; categoryId: string; itemBeltSlug: string; format: StudyFormat; correct: boolean; responseMs: number; position: number };
  export type StudyReport = { sessionId: string; mode: "block" | "test"; beltSlug: string; categoryId: string | null; elapsedMs: number; standardMs: number | null; total: number; correct: number; group: 1 | 2 | 3 | 4 | null; answers: StudyReportAnswer[] };
  export function parseStudyReport(input: unknown): StudyReport; // lança GraduationValidationError
  export function buildStudyReport(input: { mode; beltSlug; categoryId; elapsedMs; standardMs; total; correct; group; answers: StudyAnswer[] }): StudyReport; // client: gera sessionId com crypto.randomUUID(), uma linha por item de cada resposta
  ```
  Limites de `parseStudyReport`: `sessionId` UUID v4; ids e slugs até 120 caracteres; `total` 1 a 60 e `correct` 0 a `total`; `answers` 1 a 120; `elapsedMs` e `responseMs` 0 a 3.600.000; `position` 0 a 200; `mode: "test"` exige `standardMs` e `group`; `mode: "block"` exige ambos `null`; chaves desconhecidas rejeitadas.
- Produces (`study-db.ts`): `createStudyRepository(sql: GraduationSqlClient): { saveReport(report: StudyReport): Promise<void>; readLearningSummary(filter: { beltSlug: string | null; days: 7 | 30 | 90 }): Promise<LearningSummary> }` e `getStudyRepository()` (usa `adaptNeonSql(getSql())`). `saveReport` grava sessão e respostas numa `sql.transaction`, com `ON CONFLICT (session_id) DO NOTHING`. Como `ensureSchemaAndSeed` em `db.ts`, o repositório roda uma vez (memoizado por instância) o mesmo DDL da migração 009 com `CREATE TABLE IF NOT EXISTS` / `CREATE INDEX IF NOT EXISTS` antes da primeira leitura ou gravação.
- Tabelas (`009`):
  - `graduation_study_sessions(session_id uuid PRIMARY KEY, mode text CHECK (mode IN ('block','test')), belt_slug text NOT NULL, category_id text NULL, elapsed_ms integer, standard_ms integer NULL, total smallint, correct smallint, result_group smallint NULL CHECK (result_group BETWEEN 1 AND 4), created_at timestamptz NOT NULL DEFAULT now())`
  - `graduation_study_answers(id bigserial PRIMARY KEY, session_id uuid NOT NULL REFERENCES graduation_study_sessions ON DELETE CASCADE, item_id text NOT NULL, category_id text NOT NULL, item_belt_slug text NOT NULL, format text NOT NULL, correct boolean NOT NULL, response_ms integer NOT NULL, position smallint NOT NULL)`; índices em `graduation_study_sessions(created_at)` e `graduation_study_answers(item_id)`. Sem chave estrangeira para itens (itens podem ser excluídos).
- Rota `POST /api/graduation/study-reports` (`runtime = "nodejs"`, `Cache-Control: no-store`): 403 se `!isSameOriginRequest`; 429 com `Retry-After` se `consumeRateLimit(request, "study-report", 30, 600)` negar; 400 com `{ error }` em `GraduationValidationError` ou JSON inválido; 202 sem banco configurado (descarta); 204 após gravar; 503 em falha de banco (sem detalhes no corpo).

- [ ] **Step 1: Write the failing tests** (`study-report.test.mjs`): relatório válido de bloco e de teste passam; rejeita `correct > total`, 121 respostas, chave extra `nome`, `sessionId` fora do formato, `mode: "block"` com `group: 1`, `itemId` com 500 caracteres (Review Focus 4); `buildStudyReport` gera uma linha por item de um `PairExercise` respondido.
- [ ] **Step 2: Write the failing tests** (`study-db.test.mjs`): `saveReport` emite uma transação com 1 insert em sessões e 1 insert em lote de respostas com os valores do relatório.
- [ ] **Step 3:** Rodar os dois → FAIL. **Step 4:** Implementar migração, módulos e rota. **Step 5:** Rodar → PASS; incluir os dois arquivos no script `test`.
- [ ] **Step 6:** Commit `feat(study): store anonymous study reports through a public rate-limited route`.

### Task 6: Agregação e aba "Aprendizado" no Construtor

**Files:**
- Modify: `frontend/lib/graduation/study-db.ts`, `frontend/components/graduation-admin/GraduationAdminClient.tsx` (novo `AdminTab` `"learning"` com rótulo "Aprendizado", depois de "Arquivo")
- Create: `frontend/app/api/admin/graduation/learning/route.ts`, `frontend/components/graduation-admin/LearningTab.tsx`, `frontend/lib/graduation/study-learning.ts`
- Test: `frontend/lib/graduation/study-db.test.mjs`

**Interfaces:**
- Produces (`study-learning.ts`, puro):
  ```ts
  export type LearningSummary = { blocksCompleted: number; testsTaken: number; answersRecorded: number; averageAccuracy: number | null; groups: { group: 1|2|3|4; count: number }[]; items: LearningItemRow[] };
  export type LearningItemRow = { itemId: string; title: string; categoryName: string; beltName: string; answers: number; errorRate: number; hardestFormat: StudyFormat | null; lowSample: boolean };
  export const LEARNING_MIN_ANSWERS = 10;
  export function buildLearningSummary(raw: { sessions: { mode: string; total: number; correct: number; resultGroup: number | null }[]; itemStats: { itemId: string; itemBeltSlug: string; format: string; answers: number; errors: number }[] }, curriculum: GraduationCurriculum): LearningSummary;
  ```
  Itens ordenados por `lowSample` (falsos primeiro) e depois `errorRate` decrescente, no máximo 20; item ausente do currículo vira `title: "Item removido"`, `categoryName` e `beltName` `"-"` (Review Focus 5); `hardestFormat` é o formato com maior taxa de erro do item.
- `readLearningSummary` faz duas consultas filtradas por `created_at >= now() - make_interval(days => $days)` e `belt_slug` (quando dado), lê o currículo com `readGraduationCurriculumFromDb()` e chama `buildLearningSummary`.
- Rota `GET /api/admin/graduation/learning?faixa=<slug|todas>&dias=7|30|90`: 401 sem `hasValidAdminSession`; 400 em `dias` inválido; 503 sem banco; JSON `LearningSummary`.
- `LearningTab`: filtros Faixa e Período (`<label>` + `<select>`), 4 indicadores, tabela "Itens mais errados" (Item, Categoria, Faixa, Erro, Formato mais difícil; linhas `lowSample` com a marca "poucas respostas"), barras "Grupos no Teste", estados de carregando, vazio ("Ainda não há partidas registradas neste período.") e erro. Rótulos de formato: choice "Escolha", media-to-name "Vídeo ou imagem para nome", name-to-media "Nome para vídeo ou imagem", match "Relação", memory "Memória", order "Ordene".

- [ ] **Step 1: Write the failing tests:** `buildLearningSummary` com item com 12 respostas e 6 erros e outro com 3 respostas e 3 erros → o primeiro vem antes, o segundo com `lowSample: true`; item ausente → "Item removido"; `averageAccuracy` = soma de `correct` / soma de `total`; `blocksCompleted` e `testsTaken` contam por modo.
- [ ] **Step 2:** Rodar → FAIL. **Step 3:** Implementar módulo, rota, aba. **Step 4:** Rodar → PASS.
- [ ] **Step 5:** `npm run lint` → sem erros novos. Commit `feat(study-admin): add anonymous learning tab to the graduation builder`.

### Task 7: Página `/graduacao/treinar` e tela de entrada

**Files:**
- Create: `frontend/app/graduacao/treinar/page.tsx`, `frontend/components/graduation/study/StudyApp.tsx` (client, controla a tela atual: `home` | `block` | `test`), `frontend/components/graduation/study/StudyHome.tsx`, `frontend/lib/graduation/study-catalog.ts`
- Modify: `frontend/lib/routes.ts` (entrada `/graduacao/treinar`, título "Treinar para o exame de graduação", fora de `NAV_LINKS`), `frontend/app/sitemap.ts` (prioridade 0.7), `frontend/components/graduation/GraduationHub.tsx` (botão "Treinar e testar" no hero, `href="/graduacao/treinar?faixa=<faixa selecionada>"`)
- Test: `frontend/lib/graduation/study-engine.test.mjs`

**Interfaces:**
- Consumes: Tasks 1 a 4; `getPublicGraduationCurriculum()` de `db.ts`.
- Produces (`study-catalog.ts`): `resolveStudyBelt(curriculum, slug: string | undefined): GraduationBelt` (slug inválido ou ausente → primeira faixa por `order`); `listStudyBlocks(curriculum, beltSlug): { categoryId: string | null; title: string; newCount: number; totalCount: number; formats: StudyFormat[] }[]` ("Misturado" primeiro com `categoryId: null`, depois categorias com ao menos um formato elegível, na ordem do Construtor); `isAssessmentAvailable(curriculum, beltSlug): boolean`.
- `page.tsx` segue `app/graduacao/page.tsx` (`await connection()`, `Header`/`Footer`, metadata de `getRoute("/graduacao/treinar")`) e passa `curriculum` e `initialBeltSlug` para `StudyApp`. Trocar de faixa atualiza a URL com `router.replace` sem recarregar.
- Tela conforme o wireframe 1: hero `navy-deep` com eyebrow "Estudar para o exame", nome da faixa, "X itens no exame (Y novos + Z de faixas anteriores)", seletor de faixas rolável; cartão do Teste (desabilitado com "Disponível quando a faixa tiver pelo menos 3 itens" se indisponível); lista de blocos com formatos; nota "As categorias aparecem aqui quando a equipe cadastra itens no Construtor. Nada fica salvo neste aparelho: cada bloco começa do zero."; estado vazio quando nenhuma categoria tem itens.

- [ ] **Step 1: Write the failing tests:** `resolveStudyBelt(c, "nao-existe")` e `resolveStudyBelt(c, undefined)` → Branca (Review Focus 3); `listStudyBlocks` na Verde começa por "Misturado" e não inclui a categoria oculta; `isAssessmentAvailable` falso para um currículo com 2 itens.
- [ ] **Step 2:** Rodar → FAIL. **Step 3:** Implementar `study-catalog.ts` → PASS.
- [ ] **Step 4:** Implementar página, `StudyApp`, `StudyHome` e o botão no hub. Rodar `npm run dev` e abrir `/graduacao/treinar?faixa=verde` e `/graduacao/treinar?faixa=xyz` em 390px de largura: as duas carregam, a segunda na Branca.
- [ ] **Step 5:** Commit `feat(study): add training entry page linked from the graduation hub`.

### Task 8: Componentes dos seis formatos

**Files:**
- Create em `frontend/components/graduation/study/`: `StudyMediaView.tsx`, `ChoiceExercise.tsx` (atende `choice`, `media-to-name`, `name-to-media`), `MatchExercise.tsx`, `MemoryExercise.tsx`, `OrderExercise.tsx`, `ExerciseRenderer.tsx`

**Interfaces:**
- Consumes: tipos da Task 1.
- Produces: todos com a mesma assinatura de props `{ exercise; feedbackMode: "immediate" | "deferred"; onAnswer: (result: { correct: boolean; responseMs: number }) => void }`; `ExerciseRenderer` escolhe o componente por `exercise.format`. `responseMs` medido do primeiro render do exercício até a resposta final.
- Comportamento:
  - `StudyMediaView({ media, size: "prompt" | "option" })`: vídeo no `prompt` é iframe `youtube-nocookie` 2:1; vídeo em `option` é miniatura com ícone de play que abre o vídeo em modal (reusar o modal de vídeo de `MediaModals.tsx`); imagem com `alt`.
  - Choice: em `immediate`, ao tocar uma opção mostra o painel de retorno (certo/errado, a resposta correta, "Ver vídeo" quando o item tem vídeo) e o botão "Continuar", que chama `onAnswer`; em `deferred` (teste) a escolha fica marcada e "Próxima" chama `onAnswer`, sem revelar.
  - Relação: duas colunas embaralhadas; tocar à esquerda e depois à direita; par certo fica verde e travado, par errado pisca e se desfaz; `correct` é falso se houve algum par errado; termina quando todos os pares estão feitos.
  - Memória: 8 cartas viradas (verso com "UA" em Bevan), duas por vez, par certo fica aberto; sem limite de jogadas; `correct` é verdadeiro se o número de tentativas erradas for no máximo 4.
  - Ordene: banco de passos embaralhado, tocar para encaixar no próximo espaço e tocar num espaço para devolver; "Verificar" compara a ordem; o retorno mostra a ordem certa e "Este exercício volta no fim do bloco." quando errado.
  - Tudo com `<button>` de no mínimo 44px e `aria-live="polite"` no painel de retorno.

- [ ] **Step 1:** Implementar os componentes conforme os wireframes 2 a 6.
- [ ] **Step 2:** `npm run lint` → sem erros. `npm run build` → sucesso.
- [ ] **Step 3:** Commit `feat(study): add exercise components for the six study formats`.

### Task 9: Bloco de treino jogável e tela de fim

**Files:**
- Create: `frontend/components/graduation/study/BlockPlayer.tsx`, `frontend/components/graduation/study/BlockSummary.tsx`, `frontend/components/graduation/study/StudyProgressBar.tsx`
- Modify: `frontend/components/graduation/study/StudyApp.tsx`

**Interfaces:**
- Consumes: `buildStudyBlock`, `createBlockSession`, `answerBlockExercise`, `currentExercise`, `getBlockSummary` (Task 3); `randomSeed`, `createRng` (Task 1); `buildStudyReport` (Task 5); `ExerciseRenderer` (Task 8).
- `BlockPlayer({ curriculum, beltSlug, categoryId, onlyItemIds?, onExit, onStartTest })`: barra superior com botão fechar (`aria-label="Sair do bloco"`), nome da categoria (ou "Misturado") e "N de M" (M cresce quando um exercício volta); ao terminar, envia o relatório com `fetch("/api/graduation/study-reports", { method: "POST", keepalive: true })` sem bloquear a tela e ignorando falhas; mostra `BlockSummary`.
- `BlockSummary`: "Bloco concluído", indicadores Exercícios / Certos de primeira / Refeitos até acertar, "Vale reforçar" com título do item, formato e link do vídeo, botões "Novo bloco" (nova semente, mesma categoria) e "Fazer o Teste de Assimilação".
- Bloco vazio (nenhum exercício): mensagem "Esta categoria ainda não tem itens suficientes para treinar nesta faixa." e botão de voltar.

- [ ] **Step 1:** Implementar conforme os wireframes 6 e 7.
- [ ] **Step 2:** `npm run dev`, jogar um bloco de Kibon Donjak na Verde até o fim errando um exercício: ele volta no fim, o resumo mostra 1 refeito, e a aba de rede mostra um `POST` 202 ou 204 para `/api/graduation/study-reports`.
- [ ] **Step 3:** Commit `feat(study): play training blocks end to end with summary and anonymous report`.

### Task 10: Teste de Assimilação jogável e folha de resultado

**Files:**
- Create: `frontend/components/graduation/study/AssessmentPlayer.tsx`, `frontend/components/graduation/study/AssessmentResult.tsx`, `frontend/components/graduation/study/KumonChart.tsx`
- Modify: `frontend/components/graduation/study/StudyApp.tsx`

**Interfaces:**
- Consumes: `buildAssessment`, `classifyKumonGroup`, `summarizeAssessment`, `KUMON_GROUP_LABELS` (Task 4); `ExerciseRenderer` com `feedbackMode: "deferred"` (Task 8); `buildStudyReport` (Task 5).
- `AssessmentPlayer`: barra com "Teste de Assimilação", "Pergunta N de T" e relógio `mm:ss / mm:ss` (decorrido / padrão) atualizado a cada segundo; o relógio passa a `red-deep` depois do padrão e o teste continua; texto do wireframe 8 sob as opções.
- `KumonChart({ correct, total, elapsedMs, standardMs })`: SVG com `role="img"` e `aria-label` descrevendo o Grupo; eixo x em minutos até 2 x padrão, eixo y em acertos até `total`; linha tracejada vermelha no tempo padrão; áreas dos Grupos derivadas das regras de `classifyKumonGroup` (limites em 90%, 75% e 60% e no tempo padrão); ponto do aluno marcado "você".
- `AssessmentResult`: hero com faixa, "Grupo N" e o rótulo de `KUMON_GROUP_LABELS`; indicadores Acertos, Tempo (com padrão) e Resultado; `KumonChart`; `<table>` Categoria / Acertos; lista de erros com link do vídeo; texto "A execução se prova no dojang, com o seu Kyosanim."; botões "Treinar o que errei" (abre `BlockPlayer` com `onlyItemIds = missedItemIds`, oculto se não houve erro) e "Refazer o teste"; legenda dos Grupos com as regras do spec e "Nada fica salvo neste aparelho.". Envia o relatório `mode: "test"` ao abrir.

- [ ] **Step 1:** Implementar conforme os wireframes 8 e 9.
- [ ] **Step 2:** `npm run dev`, fazer o teste da Verde rápido acertando tudo (Grupo 1) e de novo errando metade (Grupo 4); conferir o ponto no gráfico, a tabela e "Treinar o que errei" levando a um bloco só com os itens errados.
- [ ] **Step 3:** Commit `feat(study): play the assimilation test with Kumon result sheet`.

### Task 11: Verificação final

- [ ] **Step 1:** `cd frontend && npm test` → todos PASS. `npm run lint` → sem erros. `npm run build` → sucesso.
- [ ] **Step 2:** Em 390px e 1280px: `/graduacao` (botão "Treinar e testar"), `/graduacao/treinar`, um bloco, o teste, e `/admin/graduacao` aba Aprendizado (com banco local configurado, as partidas jogadas aparecem). Conferir as regras de copy em todos os textos novos.
- [ ] **Step 3:** Confirmar que a primeira gravação cria as tabelas sozinha num banco limpo (o `009_graduation_study_reports.sql` fica como registro, igual aos anteriores).
- [ ] **Step 4:** Commit de ajustes, push na branch e abrir PR.
