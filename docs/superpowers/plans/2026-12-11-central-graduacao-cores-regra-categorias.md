# Central de Graduação (UX de Cores e Regras por Categoria) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Evoluir `/admin/graduacao` e `/graduacao` para diferenciar categorias cumulativas e categorias exclusivas da faixa atual pela cor do card inteiro (Azul-Marinho suave vs. Carmim suave da União Andrade), com legenda discreta no topo, escolha visual com simulação na criação/edição de categorias, ícones de faixa de tamanho uniforme e marcação `"Novo"` apenas no texto do movimento, preservando integralmente o Editor de 3 colunas existente.

**Architecture:** Centralizar os tokens visuais das duas regras em `frontend/app/globals.css` (derivados de `--navy`, `--navy-deep`, `--red`, `--red-deep` e `--paper`) e a lógica pura de apresentação/copy em `frontend/lib/graduation/category-theme.ts` coberta por `node --test`. Reutilizar `<CategoryRuleLegend />` e `<BeltBadge />` (modo somente desenho com `role="img"` e `title`) entre o painel administrativo e a página pública, aplicando atualizações cirúrgicas em `CategoryManagerTab.tsx`, `GraduationAdminClient.tsx` e `GraduationHub.tsx` sem substituir fluxos ou remover colunas existentes.

**Tech Stack:** Next.js 16.3.3 (App Router), React 19, TypeScript 5, Tailwind CSS 4 (`@theme inline` + CSS custom properties em `globals.css`), Node built-in test runner (`node --test`), ESLint 9.

**Spec:** `docs/superpowers/specs/2026-12-10-central-graduacao-design.md` (complementado pelo protótipo validado com o cliente para diferenciação por cor de card inteiro entre `cumulative: true` e `cumulative: false`).

## Global Constraints

- Design system (`frontend/DESIGN.md` e `frontend/app/globals.css`): usar exclusivamente tokens derivados da paleta União Andrade (`navy-deep`, `navy`, `navy-light`, `paper`, `surface`, `ink`, `muted`, `line`, `red`, `red-deep`) e as famílias `font-brand` (`Bevan`), `font-display` (`Unbounded`) e `font-sans` (`Space Grotesk`); nunca usar classes `gray-*`, `emerald-*` ou `amber-*` fora do banner legado de modo offline.
- Regras mecânicas de escrita (`PRODUCT.md` e `CLAUDE.md`): Português do Brasil em toda interface; nunca usar travessão longo (em-dash); nunca usar construções do tipo "não é X, é Y"; nunca usar emojis; nunca usar palavras banidas ("silencioso", "segredo", "clareza", "coisas que ninguém te conta", "ninguém fala sobre") nem linguagem de competição ou urgência artificial.
- Preservação do Editor existente: manter 100% do layout de 3 colunas da aba `Editor` em `GraduationAdminClient.tsx` (seletor `<select>` de categorias, coluna de Faixas e Dans, criação rápida, drag-and-drop, setas de reordenação, selos de mídia e `ItemDetailPanel` completo); não adicionar toggle de regra dentro da aba `Editor` (a regra da categoria é definida e editada exclusivamente na aba `Categorias`).
- Higiene de git: nunca usar `git add -A`; adicionar apenas os arquivos explícitos de cada tarefa e manter `.codex-remote-attachments/` e `tmp/` fora do controle de versão.

## Review Focus

1. Fundo opaco `bg-paper` nas linhas de `StudyItemRow` apagando a cor do card inteiro em `/graduacao`: `StudyItemRow` hoje aplica `bg-paper` / `bg-surface/75` em cada `<li>`, o que cobriria de branco o corpo azul ou carmim do card da categoria no modo "Por faixa do exame"; dentro de cards coloridos, as linhas devem usar superfície translúcida (`bg-transparent` / `bg-white/55` quando marcado) para manter o card inteiro colorido com leitura nítida.
2. Perda da cor da regra ao selecionar um card no modo "Por categoria técnica" em `/graduacao`: hoje o card selecionado em `GraduationHub.tsx` troca o fundo por `bg-navy-deep text-paper`, escondendo se a categoria ativa é cumulativa (azul) ou só da faixa atual (carmim); o estado selecionado deve manter o preenchimento azul ou carmim do card e destacar a seleção com borda `border-2`, `ring-2` e sombra.
3. Vazamento ou atraso de cor durante a edição inline em `CategoryManagerTab.tsx`: ao abrir "Editar" em uma categoria e alternar entre Cumulativo e Só a faixa atual, somente o card em edição deve refletir `editCumulative` em tempo real (sem afetar as demais linhas, e revertendo imediatamente ao clicar em "Cancelar"), além de remover o checkbox duplicado que hoje renderiza por engano nas linhas em modo leitura.
4. Acessibilidade e tamanho uniforme do desenho da faixa sem texto em `/graduacao`: ao remover os nomes das faixas e os selos largos da direita nos itens, todos os indicadores de faixa devem ter exatamente a mesma largura e altura (`belt-guide-belt--compact`, sem pill externo), e `BeltBadge` sem `label` mas com `title` deve expor `role="img"`, `aria-label={title}` e `title={title}` em vez de `aria-hidden="true"`.
5. Frase incorreta de estado vazio no `Editor` para categorias não cumulativas: quando `effectiveCategory.cumulative === false` (ex.: `Físico`) e uma faixa está sem itens, `GraduationAdminClient.tsx` não pode afirmar que movimentos de faixas anteriores continuam incluídos automaticamente no exame cumulativo; o texto deve refletir a regra real da categoria selecionada.

---

## File Structure

- `frontend/app/globals.css`: variáveis CSS e classes utilitárias semânticas para os dois temas de card inteiro (`.graduation-card-cumulative`, `.graduation-card-cumulative-soft`, `.graduation-card-cumulative-header`, `.graduation-card-single`, `.graduation-card-single-soft`, `.graduation-card-single-header`), calibradas sobre a paleta oficial da União Andrade.
- `frontend/lib/graduation/category-theme.ts`: funções puras de apresentação e textos (`getCategoryRuleTheme`, `formatBeltDisplayTitle`, `getStudyItemRowPresentation`, `getEditorEmptyStateCopy`, `CATEGORY_RULE_LEGEND_ITEMS`) para compartilhar classes, textos de simulação e regras de exibição entre Admin e Público.
- `frontend/lib/graduation/category-theme.test.mjs`: suíte `node --test` validando temas, linhas translúcidas dentro de cards coloridos (Review Focus #1), seleção preservando cor do card (Review Focus #2), isolamento de `editCumulative` (Review Focus #3), apresentação uniforme de faixa + `"Novo"` apenas no texto (Review Focus #4), copy de estado vazio por regra e conformidade mecânica de escrita (Review Focus #5).
- `frontend/package.json`: inclui `lib/graduation/category-theme.test.mjs` no script `npm test`.
- `frontend/components/graduation/BeltBadge.tsx`: adiciona suporte opcional a `title?: string` para que o modo somente ícone exponha `role="img"`, `aria-label` e `title` sem alterar dimensões.
- `frontend/components/graduation/CategoryRuleLegend.tsx`: legenda geral discreta de topo reutilizável em `/graduacao` e `/admin/graduacao`.
- `frontend/components/graduation-admin/CategoryRulePicker.tsx`: seletor visual com 2 cards inteiros coloridos ("Cumulativo (acumula faixas)" vs. "Só a faixa atual") + caixa de simulação ao vivo para a Faixa Verde, usado tanto na criação quanto na edição de categorias.
- `frontend/components/graduation-admin/CategoryManagerTab.tsx`: integra `<CategoryRulePicker />`, `<CategoryRuleLegend />` e cards inteiros coloridos na lista reordenável, removendo o checkbox duplicado de leitura, o botão solto `"Tornar apenas da faixa"` e os selos redundantes de regra em cada linha.
- `frontend/components/graduation-admin/GraduationAdminClient.tsx`: preserva o layout de 3 colunas do `Editor`, adiciona a legenda discreta na coluna esquerda, pinta o cabeçalho da categoria/faixa na coluna central conforme `effectiveCategory.cumulative` (sem toggle nem botões extras de regra) e corrige o texto de lista vazia por regra.
- `frontend/components/graduation/GraduationHub.tsx`: adiciona `<CategoryRuleLegend />` discreta no topo, pinta os cards inteiros das categorias nos dois modos de estudo sem selos redundantes no cabeçalho, deixa apenas o desenho uniforme da faixa à direita de cada item e exibe `"· Novo"` apenas no texto do título quando aplicável.

---

### Task 1: Tokens de Cor dos Cards, Helpers Puros de Apresentação, Legenda Discreta e `BeltBadge` Acessível

**Files:**
- Modify: `frontend/app/globals.css`
- Create: `frontend/lib/graduation/category-theme.ts`
- Create: `frontend/lib/graduation/category-theme.test.mjs`
- Modify: `frontend/package.json`
- Modify: `frontend/components/graduation/BeltBadge.tsx`
- Create: `frontend/components/graduation/CategoryRuleLegend.tsx`

**Interfaces:**
- Consumes: `GraduationBelt`, `GraduationBeltColor` de `@/lib/graduation/types`
- Produces:
  - Classes CSS em `frontend/app/globals.css`:
    - `.graduation-card-cumulative`, `.graduation-card-cumulative-soft`, `.graduation-card-cumulative-header`, `.graduation-swatch-cumulative`
    - `.graduation-card-single`, `.graduation-card-single-soft`, `.graduation-card-single-header`, `.graduation-swatch-single`
  - `frontend/lib/graduation/category-theme.ts`:
    - `CategoryRuleTheme`:
      ```ts
      export type CategoryRuleTheme = {
        kind: "cumulative" | "single-belt";
        cardClass: string;
        softCardClass: string;
        headerClass: string;
        swatchClass: string;
        selectedRingClass: string;
        positionBadgeClass: string;
        subtextClass: string;
        dividerClass: string;
        accentNumberClass: string;
        simulationTitle: string;
        simulationBody: string;
      };
      ```
    - `CATEGORY_RULE_LEGEND_ITEMS`: `ReadonlyArray<{ kind: "cumulative" | "single-belt"; swatchClass: string; label: string; description: string }>`
    - `getCategoryRuleTheme(cumulative: boolean): CategoryRuleTheme`
    - `resolveCategoryRowCumulative(params: { categoryId: string; categoryCumulative: boolean; editingId: string | null; editCumulative: boolean }): boolean`
    - `formatBeltDisplayTitle(belt: Pick<GraduationBelt, "name" | "isCustomDan">): string`
    - `getStudyItemRowPresentation(params: { cumulative: boolean; isNewInTargetBelt: boolean; originBelt: Pick<GraduationBelt, "name" | "isCustomDan" | "beltColor">; isChecked: boolean; insideColoredCard: boolean }): { showInlineNewLabel: boolean; inlineNewText: string; beltColor: GraduationBeltColor; beltTooltip: string; rowSurfaceClass: string }`
    - `getEditorEmptyStateCopy(cumulative: boolean): { title: string; description: string }`
  - `frontend/components/graduation/BeltBadge.tsx`:
    - `BeltBadgeProps` ganha `title?: string`; quando `!label && title`, o elemento da faixa renderiza `role="img"`, `aria-label={title}` e `title={title}` (sem `aria-hidden`).
  - `frontend/components/graduation/CategoryRuleLegend.tsx`:
    - `CategoryRuleLegend({ compact?: boolean; className?: string })`

- [ ] **Step 1: Escrever os testes falhando em `frontend/lib/graduation/category-theme.test.mjs` e registrar no `frontend/package.json`**

Criar `frontend/lib/graduation/category-theme.test.mjs` cobrindo:
- `getCategoryRuleTheme(true)` retorna `kind: "cumulative"`, `cardClass` contendo `"graduation-card-cumulative"` e `selectedRingClass` mantendo a cor azul sem trocar o fundo por `bg-navy-deep` (Review Focus #2); `getCategoryRuleTheme(false)` retorna `kind: "single-belt"` e `cardClass` contendo `"graduation-card-single"`.
- `resolveCategoryRowCumulative` usa `editCumulative` apenas quando `editingId === categoryId`, mantendo `categoryCumulative` intacto nas demais categorias ou quando `editingId === null` (Review Focus #3).
- `getStudyItemRowPresentation`:
  - retorna `showInlineNewLabel: true` e `inlineNewText: "Novo"` somente quando `cumulative === true && isNewInTargetBelt === true`; retorna `showInlineNewLabel: false` para itens de faixas anteriores e para categorias `cumulative === false` (Review Focus #4).
  - retorna `beltTooltip: "Faixa Branca"` para faixa base `"Branca"` e `"1º Dan"` para `isCustomDan: true`.
  - quando `insideColoredCard === true`, `rowSurfaceClass` usa fundo transparente (`"bg-transparent"`) quando desmarcado e translúcido (`"bg-white/55"`) quando marcado, nunca `"bg-paper"` (Review Focus #1).
- `getEditorEmptyStateCopy(false)` descreve cobrança restrita à própria faixa sem mencionar inclusão automática de faixas anteriores, e todas as strings exportadas pelo módulo (`CATEGORY_RULE_LEGEND_ITEMS`, `getCategoryRuleTheme(true/false)`, `getEditorEmptyStateCopy(true/false)`) passam em verificação mecânica: zero `\u2014` (em-dash), zero palavras banidas (`silencioso`, `segredo`, `clareza`) e zero emojis (Review Focus #5).

Adicionar `lib/graduation/category-theme.test.mjs` ao comando `"test"` de `frontend/package.json`.

- [ ] **Step 2: Rodar os testes para confirmar a falha inicial**

Run (em `frontend/`): `node --test lib/graduation/category-theme.test.mjs`
Expected: FAIL com `ERR_MODULE_NOT_FOUND` para `./category-theme.ts`.

- [ ] **Step 3: Implementar tokens em `globals.css`, `category-theme.ts`, `BeltBadge.tsx` e `CategoryRuleLegend.tsx`**

1. Em `frontend/app/globals.css`, definir variáveis em `:root` usando a paleta oficial:
   - Azul União Andrade (cumulativo): `--cat-cum-bg: #e7ecf8`, `--cat-cum-bg-soft: #eef2fb`, `--cat-cum-header: #dbe3f5`, `--cat-cum-border: #9fb0dc`, `--cat-cum-text: var(--navy-deep)`, `--cat-cum-muted: #394368`.
   - Carmim União Andrade (só faixa atual): `--cat-single-bg: #fce9e8`, `--cat-single-bg-soft: #fdf1f0`, `--cat-single-header: #f9dad8`, `--cat-single-border: #e09694`, `--cat-single-text: #2a1010`, `--cat-single-muted: #6e2b29`.
   - Classes `.graduation-card-cumulative`, `.graduation-card-cumulative-soft`, `.graduation-card-cumulative-header`, `.graduation-swatch-cumulative`, `.graduation-card-single`, `.graduation-card-single-soft`, `.graduation-card-single-header` e `.graduation-swatch-single` definindo `background-color`, `border-color` e `color`.
2. Implementar `frontend/lib/graduation/category-theme.ts` com as assinaturas especificadas em **Interfaces**.
3. Atualizar `frontend/components/graduation/BeltBadge.tsx` para aceitar `title?: string`: quando `!label` e `title` estiver preenchido, renderizar `<span role="img" aria-label={title} title={title} className={stripClass}>...</span>`.
4. Criar `frontend/components/graduation/CategoryRuleLegend.tsx` exibindo uma barra discreta com `CATEGORY_RULE_LEGEND_ITEMS` (`Legenda:` + quadradinho azul `"Card azul: cumulativo (inclui faixas anteriores)"` + quadradinho carmim `"Card carmim: somente a faixa atual"`), suportando variante `compact` para a barra lateral do Editor.

- [ ] **Step 4: Verificar testes, tipagem e lint**

Run (em `frontend/`): `npm test`
Expected: PASS em todas as suítes (incluindo `category-theme.test.mjs`).

Run (em `frontend/`): `npx tsc --noEmit; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }; npm run lint`
Expected: saída limpa com código `0`.

- [ ] **Step 5: Commit da Task 1**

```powershell
git add frontend/app/globals.css frontend/package.json frontend/lib/graduation/category-theme.ts frontend/lib/graduation/category-theme.test.mjs frontend/components/graduation/BeltBadge.tsx frontend/components/graduation/CategoryRuleLegend.tsx
git commit -m "feat(graduation): add full-card category rule theme tokens and legend"
```

---

### Task 2: Cards Visuais de Regra na Aba Categorias e Atualização Cirúrgica da Aba Editor (`/admin/graduacao`)

**Files:**
- Create: `frontend/components/graduation-admin/CategoryRulePicker.tsx`
- Modify: `frontend/components/graduation-admin/CategoryManagerTab.tsx`
- Modify: `frontend/components/graduation-admin/GraduationAdminClient.tsx`

**Interfaces:**
- Consumes: `getCategoryRuleTheme`, `resolveCategoryRowCumulative`, `getEditorEmptyStateCopy` de `@/lib/graduation/category-theme`; `CategoryRuleLegend` de `@/components/graduation/CategoryRuleLegend`
- Produces:
  - `frontend/components/graduation-admin/CategoryRulePicker.tsx`:
    - `CategoryRulePicker({ value, onChange, disabled, idPrefix }: { value: boolean; onChange: (nextCumulative: boolean) => void; disabled?: boolean; idPrefix: string })` renderizando os 2 cards inteiros coloridos (`Cumulativo (acumula faixas)` com diagrama `Branca + Amarela + Verde` vs. `Só a faixa atual` com diagrama `~~Branca~~ ~~Amarela~~ Só Verde`) e o quadro de simulação da Faixa Verde logo abaixo.
  - `CategoryManagerTab` e `GraduationAdminClient` mantendo exatamente as mesmas props públicas existentes.

- [ ] **Step 1: Criar `frontend/components/graduation-admin/CategoryRulePicker.tsx`**

Implementar `CategoryRulePicker` com `role="radiogroup"` e dois botões `role="radio"` (`aria-checked`), usando `.graduation-card-cumulative` para a opção cumulativa e `.graduation-card-single` para a opção de faixa atual, destacando o card selecionado com `border-2`, `ring-2` e selo `"Selecionado"` (e opacidade reduzida no não selecionado), seguido pela caixa de simulação usando `simulationTitle` e `simulationBody` de `getCategoryRuleTheme(value)`.

- [ ] **Step 2: Atualizar `frontend/components/graduation-admin/CategoryManagerTab.tsx`**

1. No formulário **Criar categoria do exame**:
   - Pintar o `<section>` de criação com `getCategoryRuleTheme(newCumulative).softCardClass` (`border-2 transition-colors`).
   - Substituir o checkbox antigo `"Cumulativa entre faixas"` e o parágrafo explicativo solto por `<CategoryRulePicker idPrefix="create-category" value={newCumulative} onChange={setNewCumulative} disabled={disabled} />`.
   - Manter os campos `Nome da categoria`, `Descrição curta (opcional)`, checkbox `Visível no público` e botão `Criar categoria`.
2. Na seção **Categorias cadastradas**:
   - Adicionar `<CategoryRuleLegend className="mt-3" />` no cabeçalho da lista, de forma discreta.
   - Calcular a regra efetiva de cada `<li>` via `resolveCategoryRowCumulative({ categoryId: category.id, categoryCumulative: category.cumulative, editingId, editCumulative })` (Review Focus #3) e aplicar `theme.cardClass` (`border-2`) no card inteiro (mantendo o anel visual de `isDropTarget` durante drag-and-drop).
   - **Corrigir bug existente:** remover o `<label><input checked={editCumulative} ... /></label>` duplicado que estava renderizando fora do modo de edição (linhas 488-497).
   - Remover o selo `"Cumulativa"` / `"Apenas da faixa"` de cada linha e remover o botão solto `"Tornar apenas da faixa"` / `"Tornar cumulativa"`. Manter apenas o selo `"Oculta"` quando `!category.visible`, o marcador de arrastar (`GripIcon`), posição `01..NN`, setas de subir/descer, e os botões `Editar`, `Ocultar` / `Exibir no público` e `Excluir`.
   - Dentro do formulário inline de `Editar`, substituir o checkbox antigo por `<CategoryRulePicker idPrefix={`edit-category-${category.id}`} value={editCumulative} onChange={setEditCumulative} disabled={disabled} />`, de modo que clicar nos cards mude a cor do card inteiro em tempo real antes de salvar e reverta ao clicar em `Cancelar`.

- [ ] **Step 3: Atualizar cirurgicamente a aba `Editor` em `frontend/components/graduation-admin/GraduationAdminClient.tsx`**

Mantendo intactas as 3 colunas (`[260px_minmax(0,1fr)_minmax(340px,400px)]`), o `<select>` de categorias, a lista de Faixas e Dans, o formulário de adição rápida, o drag-and-drop/setas e o `<ItemDetailPanel />`:
1. Na coluna esquerda (bloco `Categoria`): remover os sufixos textuais `" (apenas da faixa)"` do `<option>` se desejar manter limpo ou mantê-los discretos no dropdown nativo, substituir o alerta vermelho fixo das linhas 1318-1323 por `<CategoryRuleLegend compact className="mt-3" />` e envolver o seletor da categoria atual em um contêiner sutil com `effectiveCategory ? getCategoryRuleTheme(effectiveCategory.cumulative).softCardClass : ""`.
2. Na coluna central: transformar o cabeçalho da categoria + faixa selecionada (linhas 1400-1418) em um bloco colorido inteiro com `effectiveCategory ? getCategoryRuleTheme(effectiveCategory.cumulative).cardClass : "border-line bg-surface"` (`rounded-2xl border-2 p-4`), sem nenhum toggle de regra e sem selos `"Regra: ..."` ou botões `"Alterar em Categorias"`.
3. No estado vazio da coluna central (`bucketItems.length === 0`, linhas 1455-1464): usar `getEditorEmptyStateCopy(effectiveCategory?.cumulative ?? true)` para exibir a orientação correta conforme a regra da categoria (Review Focus #5).

- [ ] **Step 4: Verificar testes, tipagem e lint**

Run (em `frontend/`): `npm test; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }; npx tsc --noEmit; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }; npm run lint`
Expected: todos os testes passando e `0` erros de TypeScript e ESLint.

- [ ] **Step 5: Commit da Task 2**

```powershell
git add frontend/components/graduation-admin/CategoryRulePicker.tsx frontend/components/graduation-admin/CategoryManagerTab.tsx frontend/components/graduation-admin/GraduationAdminClient.tsx
git commit -m "feat(graduation-admin): add full-card rule colors and visual rule picker"
```

---

### Task 3: Cards Coloridos, Legenda Discreta, Faixas Uniformes sem Texto e `"Novo"` no Texto em `/graduacao`

**Files:**
- Modify: `frontend/components/graduation/GraduationHub.tsx`

**Interfaces:**
- Consumes: `getCategoryRuleTheme`, `formatBeltDisplayTitle`, `getStudyItemRowPresentation` de `@/lib/graduation/category-theme`; `CategoryRuleLegend` de `@/components/graduation/CategoryRuleLegend`; `BeltBadge` (com prop `title`) de `@/components/graduation/BeltBadge`
- Produces: `GraduationHub` com a mesma interface pública `GraduationHubProps`.

- [ ] **Step 1: Atualizar `StudyItemRow` em `frontend/components/graduation/GraduationHub.tsx`**

1. Estender `StudyItemRowProps` com `insideColoredCard?: boolean` e simplificar `originBadge` para `{ belt: GraduationBelt; isNewInTargetBelt: boolean; categoryCumulative: boolean }`.
2. Usar `getStudyItemRowPresentation` para:
   - Aplicar `rowSurfaceClass` no `<li>` (`bg-transparent` / `bg-white/55` quando `insideColoredCard === true`, evitando que `bg-paper` apague a cor do card da categoria - Review Focus #1).
   - Exibir `"· Novo"` (`<span className="ml-1.5 font-sans text-xs font-bold text-red-deep">· {presentation.inlineNewText}</span>`) diretamente junto ao título do movimento apenas quando `presentation.showInlineNewLabel === true`.
   - Na direita da linha (quando `originBadge` estiver presente), renderizar **somente** `<BeltBadge beltColor={presentation.beltColor} compact title={presentation.beltTooltip} />`, sem `label`, sem pill externo e com exatamente o mesmo tamanho em todas as linhas (Review Focus #4).

- [ ] **Step 2: Atualizar os cards de categoria e inserir `<CategoryRuleLegend />` nos dois modos de `/graduacao`**

1. No modo **"Por faixa do exame"**:
   - Renderizar `<CategoryRuleLegend />` de forma discreta logo acima da lista de categorias (`filteredSummary.groups`), após a barra de busca/filtros.
   - Em cada `<section>` de categoria (`filteredSummary.groups.map`):
     - Aplicar `theme = getCategoryRuleTheme(group.category.cumulative)` no card inteiro (`${theme.softCardClass} overflow-hidden rounded-2xl border-2`), usar `${theme.headerClass} border-b` no `<header>` e `${theme.dividerClass}` no `<ol>`.
     - Remover o selo `"Apenas desta faixa"` do cabeçalho da categoria (linhas 934-938).
     - Passar `insideColoredCard` e `originBadge={{ belt: itemView.originBelt, isNewInTargetBelt: itemView.isNewInTargetBelt, categoryCumulative: group.category.cumulative }}` para `<StudyItemRow />`.
2. No modo **"Por categoria técnica"**:
   - Renderizar `<CategoryRuleLegend className="mt-3" />` acima da grade de cards de seleção de categoria.
   - Pintar cada botão da grade (`activeCategories.map`) com `theme.cardClass` quando selecionado + `theme.selectedRingClass` (`border-2 shadow-md`) e `theme.softCardClass` quando não selecionado, preservando a cor azul ou carmim mesmo no card ativo (Review Focus #2).
   - Remover o selo `"Apenas da faixa atual no exame"` do título de progressão (linhas 1070-1074), mantendo o indicador visual limpo.

- [ ] **Step 3: Rodar suíte completa de verificação estática e unitária**

Run (em `frontend/`): `npx next typegen; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }; npx tsc --noEmit; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }; npm run lint; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }; npm test`
Expected: todas as verificações retornam código `0` e `100%` dos testes passam.

- [ ] **Step 4: Verificar visualmente no navegador local (`/admin/graduacao` e `/graduacao`)**

Confirmar no servidor local (`http://localhost:3000`):
- Em `/graduacao`: legenda discreta visível no topo; card `01 Físico` inteiro em carmim suave sem selo no cabeçalho; cards cumulativos (`Bal Ki Sul`, `Kibon Donjak`, etc.) inteiros em azul suave sem selo no cabeçalho; coluna direita dos movimentos exibindo apenas os desenhos das faixas todos com o mesmo tamanho (com nome no `title` ao passar o mouse) e `"· Novo"` apenas no texto dos movimentos novos da faixa atual.
- Em `/admin/graduacao`: aba `Editor` mantém as 3 colunas originais intactas com cabeçalho central colorido pela regra da categoria e sem toggle; aba `Categorias` exibe os 2 cards visuais + simulação na criação/edição, legenda discreta no topo e cards inteiros coloridos na lista sem checkbox duplicado nem botão solto `"Tornar apenas da faixa"`.

- [ ] **Step 5: Commit da Task 3**

```powershell
git add frontend/components/graduation/GraduationHub.tsx
git commit -m "feat(graduation): apply full-card rule colors and uniform belt icons on public hub"
```
