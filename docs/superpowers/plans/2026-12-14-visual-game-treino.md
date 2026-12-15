# Visual de game no treino da graduação: plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Refazer as telas de `/graduacao/treinar` com o visual de game aprovado (arcade + jornada + cartas) e a fluidez de um toque, sem mexer no motor.

**Architecture:** O motor (`lib/graduation/study-*.ts`) segue igual. Entra um módulo puro `study-cards.ts` (arte da carta, catálogo de cartas, progresso que só avança) e uma camada de componentes de game em `components/graduation/study/game/`. Os exercícios, players, resumo, resultado e início são reescritos sobre essa camada, mantendo o contrato `onAnswer(ExerciseResult)`.

**Tech Stack:** Next.js 16 App Router, React 19, Tailwind 4, `node --test` com o loader TS de `lib/graduation/*.test.mjs`, Playwright pré-instalado.

**Spec:** `docs/superpowers/specs/2026-12-14-visual-game-treino-design.md` (base: `docs/superpowers/specs/2026-12-14-estudo-gamificado-graduacao-design.md`). Protótipo aprovado: https://claude.ai/artifact/Vt8BQs4LfzKLUuUHyTo43R (fonte em `/home/user/gamewf2/app.html` quando existir na máquina).

## Global Constraints

- Texto de interface em Português do Brasil; sem travessão (—); nunca "não é X, é Y"; sem emoji (ícones são SVG); sem linguagem de competição ou urgência (`PRODUCT.md`).
- Só tokens de `frontend/DESIGN.md`; esta etapa adiciona `ok` `oklch(0.68 0.16 150)`, `ok-deep` `oklch(0.50 0.14 150)`, `gold` `oklch(0.82 0.15 85)`, `gold-deep` `oklch(0.62 0.13 70)`. Nunca `gray-*`.
- Mobile first; alvos de toque ≥ 44px; botões reais; `aria-label` em botão só com ícone; foco visível.
- Nada salvo no aparelho (sem `localStorage`/`sessionStorage`); sem conta; sem ranking.
- Motor, relatório anônimo, rota `/api/graduation/study-reports` e aba Aprendizado não mudam de comportamento. `ExerciseResult` (`correct`, `responseMs`, `wrongItemIds?`) é o contrato.
- Tempos: acerto avança em `ADVANCE_MS = 750`; no Desafio (feedback adiado) um toque avança em `DEFERRED_ADVANCE_MS = 250`.
- Desktop a partir de `lg` (1024px). Teclado: `1`–`4` escolhem opção; `Enter` aciona "Continuar".
- Animações só em `motion-safe:`; com `prefers-reduced-motion` nada de entrada, tremor ou confete.
- Vibração via `navigator.vibrate` quando existir: acerto `30`, erro `[40, 60, 40]`.
- Vídeo: `https://www.youtube-nocookie.com/embed/<id>?rel=0&autoplay=1&mute=1&playsinline=1` dentro da carta; miniatura `https://img.youtube.com/vi/<id>/hqdefault.jpg`. Sem lightbox no fluxo de treino.

## Review Focus

1. Categoria sem nenhuma palavra-chave e sem mídia: a carta precisa ter arte (tom + ícone por posição), nunca um quadro vazio.
2. Erro seguido de refazer: a barra de progresso nunca anda para trás e o total nunca cresce.
3. Teclado no computador durante a faixa de erro: `1`–`4` não podem responder de novo; só `Enter` continua.
4. Título longo (ex.: "Dwit Kubi Hansonnal Bande Momtong Makki + Ap Kubi Momtong Baro Jireugui") em 390px: quebra de linha sem estourar botão nem carta.
5. Desafio (feedback adiado): toque duplo rápido não pode registrar duas respostas.

---

### Task 1: Tokens, ícones e primitivas de game

**Files:**
- Modify: `frontend/app/globals.css` (variáveis e `@theme` para `ok`, `ok-deep`, `gold`, `gold-deep`; keyframes `game-deal`, `game-pop`, `game-shake`, `game-float`, `game-fall`, `game-sweep`)
- Modify: `frontend/DESIGN.md` (frontmatter `colors` + seção "Treino (game)" curta: fundo arcade, botão 3D, cartas, uso de `ok`/`gold`)
- Create: `frontend/components/graduation/study/game/GameButton.tsx`
- Create: `frontend/components/graduation/study/game/GameIcons.tsx`
- Create: `frontend/components/graduation/study/game/haptics.ts`

**Interfaces:**
- Produces: `GameButton(props: { variant: "play" | "ghost" | "gold" | "plain"; size?: "md" | "lg"; state?: "idle" | "correct" | "wrong" | "selected" } & ButtonHTMLAttributes)` — botão 3D (sombra inferior sólida que encolhe em `active`), `correct` = `bg-ok` + sombra `ok-deep`, `wrong` = `bg-red` + sombra `red-deep` + `motion-safe:animate-[game-shake…]`.
- Produces: `GameIcon(props: { name: GameIconName; className?: string })`, `type GameIconName = "kick" | "shield" | "form" | "fist" | "hand" | "trophy" | "flame" | "cards" | "close" | "play" | "check" | "cross"` (SVG inline, `aria-hidden`).
- Produces: `vibrate(kind: "correct" | "wrong"): void` em `haptics.ts`.

- [ ] Adicionar tokens e keyframes; conferir que `bg-ok`, `bg-gold`, `shadow-[0_6px_0_var(--gold-deep)]` compilam.
- [ ] Implementar `GameButton`, `GameIcons`, `haptics`.
- [ ] `npm run lint` e `npm run build` em `frontend/` passam.
- [ ] Commit `feat(study-game): tokens, icons and 3D button`.

### Task 2: Módulo puro de cartas e progresso

**Files:**
- Create: `frontend/lib/graduation/study-cards.ts`
- Test: `frontend/lib/graduation/study-cards.test.mjs` (entra no script `test` de `frontend/package.json`)

**Interfaces:**
- Consumes: `buildStudyPool(curriculum, beltSlug)`, `itemMedia(item)` de `study-pool.ts`; `BlockSession` e `REQUEUE_SUFFIX`/ids com `#r` de `study-block.ts`; tipos de `types.ts` (`GraduationBelt.color`).
- Produces:
  - `type CardTone = "blue" | "amber" | "green" | "violet" | "rose"`
  - `type CardArt = { kind: "image"; url: string; alt: string } | { kind: "video"; videoId: string } | { kind: "icon"; tone: CardTone; icon: "kick" | "shield" | "form" | "fist" | "hand" }`
  - `categoryArt(category: GraduationCategory, index: number): { tone: CardTone; icon: ... }` — palavras-chave no nome, sem acento e minúsculo: `tchagui|chute|bal ki` → kick; `makki|defesa` → shield; `poomsae|taegeuk|forma` → form; `jireugui|soco|kibon` → fist; `sonnal|hansonnal|mao` → hand. Sem palavra-chave: ícone e tom ciclam por `index`. Tom pela ordem `["blue","amber","green","violet","rose"][index % 5]`.
  - `type StudyCardInfo = { itemId: string; title: string; categoryId: string; categoryName: string; art: CardArt; fallbackArt: CardArt & { kind: "icon" }; beltName: string; beltColor: GraduationBelt["color"]; videoId: string | null }`
  - `buildCardCatalog(curriculum: GraduationCurriculum, beltSlug: string): Map<string, StudyCardInfo>` — arte: imagem do item, senão vídeo, senão ícone da categoria; `fallbackArt` sempre o ícone da categoria; faixa = `originBelt`.
  - `blockProgress(session: BlockSession): { cleared: number; total: number; ratio: number }` — `total` = exercícios originais (sem sufixo de refazer); `cleared` = exercícios originais cuja última tentativa (original ou refeita) foi acerto, mais os originais errados cujo refazer já foi respondido. Nunca diminui entre respostas.

- [ ] Testes que falham primeiro:
  - `categoryArt` "Bal Ki Sul" → kick; "Kibon Donjak" → fist; "Poomsae" → form; "Teoria" com index 2 → tom "green" e um ícone válido.
  - `buildCardCatalog` no seed (`buildInitialGraduationCurriculum`) da Amarela: todo item do pool tem entrada; item com `imageUrl` → art image; com só `videoId` → video; sem mídia → icon; `fallbackArt.kind === "icon"` sempre.
  - `blockProgress`: sessão de 3 exercícios; errar o 1º, acertar o 2º, acertar o refazer do 1º → sequência de `cleared` não decrescente, `total` sempre 3, termina em 3.
- [ ] Implementar e rodar `npm test` em `frontend/`.
- [ ] Commit `feat(study-game): card catalog, category art and forward-only progress`.

### Task 3: Componentes de game

**Files (todos em `frontend/components/graduation/study/game/`):**
- Create: `GameShell.tsx` — tela cheia `fixed inset-0 z-[60]` com fundo arcade, `overflow-y-auto`, foco no topo ao abrir.
- Create: `GameHud.tsx` — `{ progress: number; onExit(): void; combo?: number; clockMs?: number }`; botão sair com `aria-label="Sair"`; barra `role="progressbar"` com transição; combo com ícone `flame` quando ≥ 2; relógio `m:ss` quando `clockMs` definido.
- Create: `StudyCard.tsx` — `{ card: StudyCardInfo; size?: "sm" | "md" | "lg"; className?; style? }`: tag da categoria, arte (img, miniatura, ou bloco de tom com `GameIcon`), título com quebra, faixa colorida com o nome da faixa. Miniatura que falha ao carregar cai para `fallbackArt`.
- Create: `CardDeck.tsx` (leque de até 3 cartas, abre no hover em `lg`), `CardFan.tsx` (cartas ganhas no fim), `CardTray.tsx` (`{ total; filled }`, `aria-label="N de M cartas na coleção"`).
- Create: `QuestionCard.tsx` — `{ categoryName; counter: string; ask: string; title?: string; media?: StudyMedia | null }`, entra com `game-deal`; mídia: imagem, ou miniatura de vídeo que vira iframe ao toque (`InlineVideo`).
- Create: `InlineVideo.tsx` — miniatura + botão play; ao tocar, iframe `youtube-nocookie` com autoplay mudo dentro do mesmo quadro.
- Create: `FeedbackSheet.tsx` — `{ open; correctLabel: string; videoId: string | null; onContinue(): void }`; sobe de baixo; título "Quase!"; "Ver vídeo da técnica" abre `InlineVideo` dentro da faixa; botão `GameButton variant="gold"` "Continuar" com foco automático; `Enter` aciona.
- Create: `FloatingGain.tsx` (texto "+1 carta" ou "Combo x N" que sobe e some) e `Confetti.tsx` (só `motion-safe`).

- [ ] Implementar; sem lógica de jogo aqui, só apresentação e callbacks.
- [ ] `npm run lint` e `npm run build` passam.
- [ ] Commit `feat(study-game): cards, hud, sheet and inline video`.

### Task 4: Exercícios em um toque

**Files:**
- Modify: `frontend/components/graduation/study/ChoiceExercise.tsx`, `MatchExercise.tsx`, `MemoryExercise.tsx`, `OrderExercise.tsx`, `ExerciseRenderer.tsx`, `ExerciseShared.tsx`
- Delete (se ficar sem uso): `StudyMediaView.tsx`, `StudyProgressBar.tsx`

**Interfaces:**
- Consumes: Task 1 e Task 3; `StudyCardInfo` via nova prop.
- Produces: `ExerciseComponentProps<T>` ganha `cards: Map<string, StudyCardInfo>`, `onCorrect?: (anchor: HTMLElement) => void` (para "+1 carta") e `counter: string`. `onAnswer` e `ExerciseResult` não mudam.
- Comportamento:
  - Escolha e vídeo/imagem para nome: `QuestionCard` + 4 `GameButton` com `<kbd>` 1–4 visível em `lg`. Imediato: acerto → `state="correct"`, `vibrate("correct")`, `onCorrect`, `onAnswer` após `ADVANCE_MS`; erro → `state="wrong"`, certa em `correct`, `FeedbackSheet` aberta, `onAnswer` no "Continuar". Adiado: toque → `selected` e `onAnswer` após `DEFERRED_ADVANCE_MS`. Um único registro por exercício (trava após o primeiro toque).
  - Nome para mídia: 4 cartas tocáveis (arte da opção) "Carta A–D"; no erro a faixa diz "Carta X".
  - Relação: toque nome, depois tradução; par certo fica verde e some; par errado treme; `wrongItemIds` só dos pares trocados (regra atual).
  - Memória: cartas que viram (`rotateY`), mesmas regras atuais (sem erro por item).
  - Ordene: cartas numeradas tocadas em sequência, regra atual.
  - Teclado: `1`–`4` só quando não há faixa aberta e a resposta não foi registrada.

- [ ] Implementar e conferir no navegador local (Task 8 consolida).
- [ ] `npm test`, `npm run lint`, `npm run build` passam.
- [ ] Commit `feat(study-game): one-tap exercises with card layouts`.

### Task 5: Rodada e fim do bloco

**Files:**
- Modify: `frontend/components/graduation/study/BlockPlayer.tsx`, `BlockSummary.tsx`

**Interfaces:**
- Consumes: `buildCardCatalog`, `blockProgress`, Task 3, Task 4. Relatório e `weakItems` como hoje.
- Comportamento: `GameShell` + `GameHud` (progresso = `blockProgress().ratio`, combo = acertos seguidos, zera no erro) + exercício + `CardTray` (`filled` = cartas distintas acertadas) + `FloatingGain`. Fim: "Coleção completa", `CardFan` com as cartas ganhas, KPIs (cartas, tempo `m:ss`, maior combo), "Vale reforçar" com os itens fracos (cada um com link do vídeo), ações "Mais uma rodada", "Encarar o desafio da faixa", "Voltar ao início"; `Confetti`.

- [ ] Implementar; relatório continua enviado uma vez.
- [ ] `npm test`, `npm run lint`, `npm run build` passam.
- [ ] Commit `feat(study-game): block round with collection and end screen`.

### Task 6: Desafio da faixa

**Files:**
- Modify: `frontend/components/graduation/study/AssessmentPlayer.tsx`, `AssessmentResult.tsx`, `KumonChart.tsx` (só estilo para fundo escuro)

**Comportamento:** entrada com troféu, "Desafio da faixa <Faixa>", "Teste de assimilação", KPIs (perguntas, tempo padrão, meta G1), botão gold "Começar desafio". Rodada com `GameHud` `clockMs` e feedback adiado em um toque. Resultado: Grupo em destaque, faixa G1–G4 com o atual em `gold`, `KumonChart`, acertos por assunto, itens errados com vídeo, "Treinar o que errei", "Refazer o desafio", "Voltar ao início". Cálculo do Grupo e relatório inalterados.

- [ ] Implementar.
- [ ] `npm test`, `npm run lint`, `npm run build` passam.
- [ ] Commit `feat(study-game): belt challenge intro, clock and result`.

### Task 7: Tela inicial com jornada e cartas

**Files:**
- Modify: `frontend/components/graduation/study/StudyHome.tsx`, `frontend/app/graduacao/treinar/page.tsx` (fundo arcade da página)

**Comportamento:** chips de faixa com a cor da faixa (selecionado centralizado, regra atual); painel da faixa com anel, nome, gub e "N itens no exame · K categorias"; `CardDeck` com 3 cartas reais da faixa (primeiras com imagem/vídeo, senão quaisquer); "Rodada rápida de 10 cartas" (usar o tamanho real do bloco); `GameButton variant="play" size="lg"` "Treinar agora" → bloco misturado; "Jornada da faixa": uma parada por categoria de `listStudyBlocks` (nó 3D com ícone de `categoryArt`, nome, "N novos + M de faixas anteriores"), primeira parada em vermelho, e "Desafio da faixa" como parada final dourada quando `isAssessmentAvailable`. Em `lg`: grade `300px 1fr 300px` (jornada | cartas + botão | desafio + "Como funciona" com 4 linhas do protótipo). Faixa sem itens: mensagem atual.

- [ ] Implementar.
- [ ] `npm run lint` e `npm run build` passam.
- [ ] Commit `feat(study-game): home with belt journey and card deck`.

### Task 8: Verificação no navegador

**Files:** nenhum de produto (script descartável em `/tmp`).

- [ ] `npm run build && npx next start -p 3124` em `frontend/`.
- [ ] Playwright em 390×844 e 1366×820: início da Amarela e da Verde; bloco misturado com um erro e um acerto; desafio até o resultado. Capturas em `/tmp/ux/`. Zero `pageerror` e zero erro de console além de bloqueio de rede do YouTube.
- [ ] Conferir os 5 itens de Review Focus, um a um.
- [ ] Repetir com `reducedMotion: "reduce"` e confirmar ausência de confete e tremor.
- [ ] `npm test`, `npm run lint`, `npm run build` finais.
- [ ] Commit de ajustes, se houver: `fix(study-game): polish after browser check`.
