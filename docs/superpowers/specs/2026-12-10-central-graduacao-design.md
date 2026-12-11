# Central de Graduação da União Andrade

Data: 10/12/2026. Estado: aprovado pelo Marlon.

## Intenção

A União Andrade quer oferecer aos alunos um ambiente aberto e centralizado de estudo para os exames de graduação em Taekwondo, funcionando como uma plataforma de ensino da escola. Tudo o que estiver cadastrado nesse ambiente representa o currículo oficial cobrado no exame.

A regra principal da graduação é a cumulatividade: um aluno no 1º gub (Vermelha ponta preta) executa tudo o que entra nessa faixa somado a tudo o que foi exigido em todos os gubs anteriores. Hoje o site tem apenas dois artigos isolados no blog (Kibon Donjak e Bal Ki Sul) e um editor administrativo restrito ao Kibon Donjak. A equipe precisa de um CRUD completo para gerir todas as categorias do exame, os movimentos ou tópicos de cada categoria, a ordem de execução e a faixa em que cada item passa a ser cobrado.

Por decisão do Marlon, o projeto será construído em duas fases:
- **Fase 1 (agora):** criar todo o frontend e todas as funcionalidades interativas (área pública do aluno e painel administrativo completo), alimentados pelos dados reais já existentes no repositório e persistidos localmente no navegador para teste e aprovação visual e funcional.
- **Fase 2 (após aprovação do frontend):** modelagem e implementação do backend no Neon, APIs protegidas, migração definitiva dos dados de `blog_donjak_editor_state` e redirecionamentos finais dos artigos antigos do blog.

## Objetivos

1. Oferecer em `/graduacao` uma plataforma aberta de estudo por faixa, aplicando automaticamente a regra cumulativa em todas as categorias.
2. Permitir ao aluno estudar de duas formas dentro do mesmo ambiente: **por faixa do exame** (vendo tudo o que cai na prova, diferenciando o que é novidade da faixa atual e o que vem das faixas anteriores) e **por categoria** (vendo a progressão completa de uma categoria da Branca até a Vermelha ponta preta).
3. Entregar em `/admin/graduacao` um CRUD completo de categorias (criar, editar, reordenar inclusive por arrastar e soltar, ocultar e excluir), de faixas/Dans (permitindo criar novos Dans, como 1º Dan, 2º Dan, etc., além das 9 faixas coloridas) e de itens/movimentos dentro de cada categoria e faixa (criar, editar, reordenar ordem de execução por arrastar e soltar ou setas, trocar de faixa, associar vídeo do YouTube 1 para 1 e imagem, arquivar, restaurar e excluir).
4. Já iniciar o sistema com as 17 categorias iniciais definidas pelo Marlon e com os dados reais já existentes no repositório para **Kibon Donjak**, **Bal Ki Sul** e **Poomsae**, sem inventar conteúdo técnico fictício para as demais categorias, integrando Kibon Donjak e Bal Ki Sul exclusivamente à `/graduacao` (removendo-os da listagem independente do `/blog`).
5. Manter fidelidade total ao sistema visual da União Andrade (`frontend/DESIGN.md`) e às regras de escrita de `PRODUCT.md`.

## Não objetivos (Fase 1)

- Banco de dados Neon, migrations SQL, endpoints de API ou upload real para Vercel Blob (ficam para a Fase 2, depois da aprovação do frontend).
- Login, cadastro de alunos ou área fechada com senha para visualizar o conteúdo de graduação (a plataforma `/graduacao` é sempre aberta; apenas `/admin/graduacao` usa a senha administrativa já existente).
- Artigos independentes no `/blog` para categorias de graduação (todo o conteúdo de graduação vive exclusivamente em `/graduacao`).
- Inventar movimentos, contagens, pontos vitais ou textos filosóficos sem validação real da escola.

## Anti-objetivos

Seria um fracasso, mesmo que o código compile:
- Exibir conteúdo técnico inventado como se fosse currículo oficial do exame da União Andrade.
- Esconder ou confundir a regra cumulativa, levando um aluno de faixa intermediária ou avançada a achar que só precisa treinar os itens novos daquela faixa.
- Criar um painel administrativo complexo demais para uso rápido no celular ou no computador entre aulas.
- Quebrar a identidade visual do site (introduzir cores fora da paleta navy/red/paper/surface, trocar as famílias tipográficas Bevan, Unbounded e Space Grotesk ou adotar linguagem de competição e urgência).
- Quebrar ou alterar sem necessidade o fluxo atual de Open Andrade ou as mudanças pendentes do CMS de Publicações e Eventos.

## Restrições

- Stack: Next.js 16 (App Router) + Tailwind CSS em `frontend/`.
- Tokens de design em `frontend/DESIGN.md`: `navy-deep`, `navy`, `navy-light`, `paper`, `surface`, `ink`, `muted`, `line` e `red` apenas como acento; fontes fixas (`Bevan` na marca, `Unbounded` nos títulos, `Space Grotesk` no corpo e controles).
- Regras de copy em `PRODUCT.md`: sem travessão, sem a construção de contraste artificial, sem emoji, sem linguagem de competição ou urgência, sempre em Português do Brasil.
- Proteção administrativa em produção: `/admin/graduacao` deve exigir sessão administrativa válida (`hasValidAdminSession`) quando `NODE_ENV === "production"` ou quando as variáveis de admin estiverem configuradas; apenas em ambiente local de desenvolvimento sem configuração de senha permite acesso direto à prévia interativa.
- Os arquivos Markdown atuais (`kibon-donjak-faixas-coloridas.md` e `bal-ki-sul-tecnicas-de-chutes.md`) continuam preservados na Fase 1 como fonte de dados reais para o carregamento inicial.

## Abordagens consideradas

1. **Arquitetura relacional no Neon + Frontend juntos desde o início.** Cria tabelas, APIs e telas ao mesmo tempo. Rejeitada pelo Marlon agora porque ele prefere validar e aprovar toda a interface e os fluxos interativos antes de travar a engenharia de backend e banco de dados.
2. **Evolução de JSON único no editor atual do Kibon Donjak.** Aproveita a tabela JSONB existente, mas dificulta CRUD granular de 17+ categorias, consultas cumulativas e evolução futura. Descartada para a Fase 2.
3. **Frontend completo e interativo primeiro (escolhida pelo Marlon), com camada de dados isolada pronta para plugar o backend na Fase 2.** Toda a interface pública (`/graduacao`) e administrativa (`/admin/graduacao`) funciona de ponta a ponta usando uma camada de dados dedicada (`lib/graduation/*`) inicializada com os dados reais do repositório e persistida em `localStorage` no navegador. Quando o frontend for aprovado, a Fase 2 substitui apenas a camada de persistência pelas tabelas relacionais no Neon e pelas APIs protegidas, sem refazer os componentes de tela.

## Modelo de conteúdo (contrato compartilhado entre Fase 1 e Fase 2)

### Faixas e Dans (9 faixas coloridas iniciais + CRUD de Dans)
O currículo carrega sua própria lista ordenada de graduações (`belts`), iniciando com as 9 faixas coloridas (fixas na base) e permitindo ao mestre criar novos **Dans** (Faixa Preta, cor `black`) conforme a necessidade:
1. `branca`: Branca (`10º e 9º gub`, cor `white`)
2. `amarela`: Amarela (`8º gub`, cor `yellow`)
3. `amarela-ponta-verde`: Amarela ponta verde (`7º gub`, cor `yellow-green`)
4. `verde`: Verde (`6º gub`, cor `green`)
5. `verde-ponta-azul`: Verde ponta azul (`5º gub`, cor `green-blue`)
6. `azul`: Azul (`4º gub`, cor `blue`)
7. `azul-ponta-vermelha`: Azul ponta vermelha (`3º gub`, cor `blue-red`)
8. `vermelha`: Vermelha (`2º gub`, cor `red`)
9. `vermelha-ponta-preta`: Vermelha ponta preta (`1º gub`, cor `red-black`)
- **Dans customizados (CRUD):** o painel permite criar Dans adicionais após o `1º gub` (por exemplo: `1º Dan`, `2º Dan`, `3º Dan`, com nome, grau e faixa preta visual `black`), editar nome/grau e excluir Dans que não tenham itens ativos. A regra cumulativa aplica-se automaticamente aos Dans (um `1º Dan` herda todo o currículo das faixas coloridas anteriores + seus itens próprios; um `2º Dan` herda o `1º Dan` + anteriores).

### 17 categorias iniciais (em ordem inicial editável)
1. Físico
2. Bal Ki Sul
3. Timeo Bal Ki Sul
4. Son Ki Sul
5. Ho Shin Sul
6. Kibon Jase
7. Kibon Donjak
8. Ia Sok Derion
9. Sam Bo Derion
10. Poomsae
11. Kyukpa
12. Jaiu Kibon
13. Kyorugi
14. Partes do Corpo
15. Contagem (em Coreano)
16. Pontos Vitais
17. Filosofia do Taekwondo

Cada categoria possui:
- `id` e `slug` único
- `name` (nome exibido)
- `description` (descrição curta opcional)
- `order` (ordem de exibição no exame)
- `visible` (booleano para mostrar ou ocultar no público sem apagar)

### Itens / movimentos dentro de uma categoria (vídeo 1 para 1 direto no item)
Cada item pertence a uma categoria (`categoryId`) e a uma faixa de entrada (`beltSlug`), com ordem de execução (`order`) dentro daquela combinação (unicidade de título avaliada por `(categoryId, beltSlug, title)`, permitindo que um movimento reapareça em outra faixa se a escola desejar):
- `title`: nome do movimento ou tópico (obrigatório)
- `subtitle`: tradução ou resumo curto (opcional)
- `notes`: explicação, detalhes de execução ou critérios (opcional)
- `videoId` e `videoTitle`: vídeo do YouTube opcional, diretamente 1 para 1 no item (o encavalamento cumulativo já carrega automaticamente o movimento e o vídeo dele para todas as faixas superiores; caso dois movimentos distintos da mesma faixa usem o mesmo link do YouTube, basta colar o link em cada um sem precisar de biblioteca compartilhada)
- `imageUrl` e `imageAlt`: imagem opcional de referência (por URL ou prévia de arquivo local na Fase 1)
- `archivedAt`: preenchido quando o item está no Arquivo (não aparece no público e pode ser restaurado ou excluído definitivamente)

### Regra de exclusão de categorias
- Categorias com itens ativos têm a exclusão bloqueada para evitar perda acidental de currículo; o painel orienta a ocultar a categoria (`visible: false`) ou arquivar/mover os itens antes (mesma regra `ON DELETE RESTRICT` da Fase 2).
- Categorias sem itens ativos podem ser excluídas após confirmação explícita (avisando caso existam itens apenas no Arquivo, que também são removidos junto com a categoria).

### Regra de importação inicial (dados reais)
- **Kibon Donjak:** importado fielmente de `frontend/content/blog/kibon-donjak-faixas-coloridas.md`, preservando as 9 faixas, todas as sequências na ordem original (incluindo movimentos repetidos entre Branca e Amarela, que a equipe pode ajustar livremente pelo editor) e associando diretamente o vídeo do YouTube (`videoId` e `videoTitle`) a cada movimento com correspondência exata (incluindo `Beom Seogui Sonnal Momtong Makki` na Vermelha ponta preta). Os dois rótulos descritivos sem correspondência exata na Azul não são adivinhados.
- **Bal Ki Sul:** importado integralmente de `frontend/content/blog/bal-ki-sul-tecnicas-de-chutes.md`, associando cada grupo de chutes à sua faixa de entrada (Branca, Amarela, Verde, Azul e Vermelha), de modo que a regra cumulativa exiba automaticamente esses chutes nas faixas intermediárias (pontas) e superiores.
- **Poomsae:** importado automaticamente a partir dos campos reais `form` (`title`) e `formNote` (`subtitle`) das 9 faixas em `frontend/content/blog/kibon-donjak-faixas-coloridas.md` (`Saju Poomsae` até `Taegeuk Pal Jang`), evitando perda ou duplicação de dados oficiais já publicados.
- **Demais 14 categorias:** criadas na ordem oficial, inicialmente vazias (sem conteúdo inventado), prontas para cadastro no `/admin/graduacao`.

### Regra cumulativa na exibição pública
Quando o aluno seleciona uma faixa de índice `N` (por exemplo, Verde, índice 3):
- O sistema reúne todos os itens ativos (não arquivados) de categorias visíveis cujo índice da faixa de entrada seja menor ou igual a `N`.
- Itens com índice igual a `N` recebem o marcador **"Novo nesta faixa"**.
- Itens com índice menor que `N` recebem o selo discreto da faixa de origem (ex.: marcador visual + `Faixa Branca`), deixando clara a continuidade do aprendizado.
- Dentro de cada categoria, os itens são exibidos em ordem crescente de faixa e, dentro de cada faixa, na ordem de execução (`order`), com numeração sequencial.
- Categorias visíveis que ainda não possuem itens até a faixa selecionada ficam ocultas na tela do aluno para não gerar seções vazias; um aviso discreto informa quando o currículo completo de outras categorias está sendo preenchido pela equipe.

## Estrutura de rotas (Fase 1)

```text
/graduacao                                    Plataforma pública de estudo (modo Por Faixa e modo Por Categoria; aceita ?faixa= e ?modo=categoria&categoria=)
/admin/graduacao                              Painel CRUD completo de categorias, faixas/Dans, movimentos (com arrastar e soltar), ordem e arquivo
/admin                                        Adiciona o card "Graduação" apontando para /admin/graduacao
/blog/kibon-donjak-faixas-coloridas           Redireciona para /graduacao?modo=categoria&categoria=kibon-donjak (removido da listagem de /blog)
/blog/bal-ki-sul-tecnicas-de-chutes           Redireciona para /graduacao?modo=categoria&categoria=bal-ki-sul (removido da listagem de /blog)
```

Navegação pública: adicionar `Graduação` em `frontend/lib/routes.ts` (`ROUTES`, `NAV_LINKS` e `FOOTER_LINKS`) para que alunos acessem direto pelo menu principal e pelo rodapé. Os dois antigos artigos técnicos deixam de aparecer em `/blog` e no `sitemap.ts` (o conteúdo de graduação existe apenas em `/graduacao`).

## Esboço das telas

### 1. Área pública do aluno (`/graduacao`)

```text
+-------------------------------------------------------------------------+
| Header fixo da União Andrade (link "Graduação" ativo)                   |
+-------------------------------------------------------------------------+
| HERO NAVY-DEEP                                                          |
| CENTRAL DE GRADUAÇÃO                                                    |
| Conteúdo oficial dos exames de faixa                                    |
| Explicação breve da regra cumulativa                                    |
| [ Estudar por faixa (Meu Exame) ]   [ Explorar por categoria ]          |
+-------------------------------------------------------------------------+
| SELETOR DE FAIXAS (9 faixas com marcador colorido + gub)                |
| [Branca] [Amarela] [Am.P.Verde] [*Verde*] [Vd.P.Azul] ... [Vm.P.Preta]  |
+-------------------------------------------------------------------------+
| RESUMO DA FAIXA SELECIONADA (ex.: Faixa Verde · 6º gub)                 |
| Total cobrado: X itens (Y novos nesta faixa + Z de faixas anteriores)   |
| Progresso de estudo local: [====------] 4/20 marcados como treinados    |
|                                                                         |
| [ Tudo do exame (cumulativo) ] [ Só novidades desta faixa ]             |
| [ Buscar movimento ou termo... ]                                        |
| Chips de categoria: [Todas] [Bal Ki Sul (16)] [Kibon Donjak (42)] ...   |
+-------------------------------------------------------------------------+
| LISTA POR CATEGORIA (na ordem definida no painel)                       |
|                                                                         |
| 02 · Bal Ki Sul                                          16 técnicas    |
|   [x] 01  Ap Olligi                          [Faixa Branca]             |
|   [ ] 02  Ap Tchagui                         [Faixa Branca]             |
|   ...                                                                   |
|   [ ] 12  Timeo Ap Tchagui                   [Novo nesta faixa] [Vídeo] |
|           Chute frontal saltando                                        |
|           Observação expandível / player YouTube ao clicar              |
|                                                                         |
| 07 · Kibon Donjak                                        42 sequências  |
|   ...                                                                   |
+-------------------------------------------------------------------------+
```

No modo **Explorar por categoria**:
- O aluno escolhe uma das categorias com conteúdo cadastrado (em uma grade/lista limpa) e vê todas as faixas daquela categoria em sequência, da Branca até a Vermelha ponta preta, com os mesmos detalhes de tradução, observações, imagem e player de vídeo.

### 2. Painel administrativo (`/admin/graduacao`)

```text
+-------------------------------------------------------------------------+
| FAIXA DE AVISO LOCAL (Fase 1)                                           |
| Prévia interativa local: alterações salvas neste navegador.             |
| [ Abrir /graduacao ]   [ Restaurar dados iniciais ]                     |
+-------------------------------------------------------------------------+
| HEADER ÁREA DA EQUIPE                                                   |
| UNIÃO ANDRADE · GRADUAÇÃO    [ Editor ] [ Categorias (17) ] [ Arquivo ] |
+-------------------------------------------------------------------------+
| ABA EDITOR (3 colunas no desktop, empilhado no mobile):                 |
|                                                                         |
| COLUNA 1: CATEGORIA E FAIXAS       COLUNA 2: MOVIMENTOS DA FAIXA        |
| Seletor de categoria (+ reordenar)  [Kibon Donjak · Faixa Verde]        |
|  - 07. Kibon Donjak (ativa)         + Novo movimento                    |
|  - Lista das 9 faixas:              1. [↑][↓] Ap Kubi Momtong... [Edit] |
|    Branca          9 novos (9 tot)  2. [↑][↓] Ap Kubi Olgul...   [Edit] |
|    Amarela        13 novos (22 tot) 3. [↑][↓] Dwit Kubi...       [Edit] |
|    Verde (ativa)  15 novos (40 tot)                                     |
|    ...                              COLUNA 3: DETALHES DO ITEM          |
|                                     Nome / título                       |
|                                     Tradução ou resumo curto            |
|                                     Faixa de entrada (mover faixa)      |
|                                     Explicação / observações            |
|                                     Imagem (URL ou prévia local)        |
|                                     Vídeo do YouTube (link e título   |
|                                     diretos no item, 1 para 1)        |
|                                     [ Arquivar movimento ]              |
+-------------------------------------------------------------------------+
| ABA CATEGORIAS:                                                         |
| + Nova categoria (nome, descrição curta, visibilidade)                  |
| Lista ordenável [↑][↓] das 17+ categorias com contagem de itens,        |
| edição rápida, alternar visibilidade no público e exclusão confirmada.  |
+-------------------------------------------------------------------------+
| ABA ARQUIVO:                                                            |
| Itens arquivados com categoria e faixa de origem, opção de Restaurar    |
| na posição original ou Excluir definitivamente (com modal de diálogo).  |
+-------------------------------------------------------------------------+
```

## Decisões tomadas pelo Marlon

- Construir todo o frontend e suas funcionalidades primeiro; backend e engenharia de dados vêm apenas depois da aprovação do frontend.
- Central de graduação aberta ao público (sem login de alunos), centralizada como plataforma de ensino; Kibon Donjak e Bal Ki Sul deixam de ser posts independentes em `/blog` e passam a existir apenas em `/graduacao`.
- Rota administrativa `/admin/graduacao` usando a mesma senha administrativa já existente, com atualizações refletidas imediatamente em `/graduacao`.
- Regra cumulativa rigorosa: cada gub ou Dan executa tudo o que entra nele somado a todas as graduações anteriores.
- CRUD completo de categorias, de Dans (Faixa Preta) e de movimentos dentro das categorias, com definição de ordem de execução inclusive por arrastar e soltar (drag-and-drop) e estruturação por faixa.
- Lista inicial das 17 categorias informadas.
- Ficha do item aprovada: nome/título, tradução ou resumo curto opcional, explicação/observações opcional, vídeo do YouTube opcional 1 para 1 direto no item e imagem opcional.
- Escada inicial das 9 faixas coloridas (Branca `10º e 9º gub` até Vermelha ponta preta `1º gub`) expansível com novos Dans pelo painel.

## Decisões minhas (para o Marlon corrigir se quiser)

- **Dados reais sem invenção:** importar automaticamente Kibon Donjak, Bal Ki Sul e os 9 Poomsaes já publicados (`Saju Poomsae` até `Taegeuk Pal Jang`) dos arquivos Markdown atuais, deixando as outras 14 categorias criadas e prontas para preenchimento no painel, sem criar movimentos fictícios.
- **Exclusão segura de categorias:** bloquear exclusão enquanto a categoria tiver itens ativos (permitindo ocultar com 1 clique ou excluir após esvaziar/arquivar).
- **Fidelidade na importação do Kibon Donjak:** preservar a duplicata atual de `Olgul Makki` entre Branca e Amarela para a equipe decidir no editor, vinculando diretamente cada vídeo ao seu movimento sem adivinhar rótulos descritivos.
- **Categorias teóricas na mesma escada de faixas:** itens de Contagem, Partes do Corpo, Pontos Vitais e Filosofia entram vinculados à faixa em que começam a ser cobrados (por exemplo, Branca para aparecer em todas as faixas pela cumulatividade).
- **Checklist local de estudo para o aluno:** permitir marcar itens como "Treinado" no próprio navegador (`localStorage`), sem precisar de conta ou login.
- **Sincronização local na Fase 1:** `/admin/graduacao` e `/graduacao` compartilham o mesmo armazenamento local no navegador (`localStorage` + evento `storage`), então qualquer edição no painel já pode ser testada na hora na tela do aluno.
- **Link no menu principal:** adicionar `Graduação` no `Header` e no `Footer` (via `lib/routes.ts`).
- **Acesso local no desenvolvimento:** manter proteção por sessão em produção e liberar a prévia de `/admin/graduacao` localmente quando o ambiente de dev não tiver senha configurada.

## Deixado para quem constrói (Fase 1)

- Organização exata dos módulos em `frontend/lib/graduation/` e dos componentes em `frontend/components/graduation/` e `frontend/components/graduation-admin/`.
- Implementação do player embutido de YouTube (thumbnail + carregamento sob demanda ao clicar para não pesar o carregamento) e lightbox simples de imagem.
- Detalhes de microinterações, estados vazios, validação de formulários (como extração de `videoId` de URLs do YouTube e geração de slug único para categorias), acessibilidade (teclado, `aria-pressed`, `aria-live`, modais de confirmação) e testes unitários das regras puras (`node --test` para cumulatividade, ordenação, CRUD e importação dos Markdowns reais).
