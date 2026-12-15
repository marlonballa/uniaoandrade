# Estudo gamificado para o exame de graduação

Data: 14/12/2026. Estado: conversa e wireframes aprovados pelo Marlon (wireframes: https://claude.ai/artifact/SEw7LK5z58ERHLnPA5iKGz).

## Intenção

O aluno da União Andrade precisa chegar ao exame de faixa sabendo de cor os nomes, as traduções e a ordem do que será cobrado, com mais confiança e sem que o estudo fique chato. A área "Estudar para o exame" (`/graduacao`) hoje é uma lista de consulta. Este projeto acrescenta uma camada de treino gamificada, inspirada no Duolingo (lições curtas, formatos variados, retorno imediato, repetição do erro) e no Kumon (domínio por repetição e folha de teste com Grupos definidos por acertos x tempo).

Todo o conteúdo dos jogos vem do Construtor de Graduação (`/admin/graduacao`), ao vivo. Nada de pergunta fixa no código: se o professor cadastra, altera, arquiva ou move um item, os jogos refletem isso na próxima partida.

A equipe ganha uma visão anônima de como os alunos aprendem (itens mais errados, distribuição dos Grupos) para orientar as aulas.

## Objetivos

1. Motor que monta exercícios a partir do currículo publicado, respeitando a faixa escolhida e a regra de cada categoria (cumulativa ou só a faixa atual), usando `buildCumulativeExamView`.
2. Blocos de treino de cerca de 10 exercícios, sem cronômetro, alternando 6 formatos: múltipla escolha, vídeo ou imagem para nome, nome para vídeo ou imagem, relação, memória e ordene.
3. Teste de Assimilação por faixa, com tempo padrão e resultado no formato da folha Kumon: acertos, tempo, Grupo 1 a 4, gráfico acertos x tempo e acertos por categoria.
4. Registro anônimo de cada partida e aba "Aprendizado" no Construtor com itens mais errados e distribuição dos Grupos.

## Não objetivos

- Conta, login, cadastro de aluno, ranking, ofensiva de dias, vidas, ligas.
- Guardar progresso para o aluno ver: nada é salvo no aparelho; cada bloco e cada teste começam do zero.
- Ajuste dos critérios de Grupo pelo professor (fica para uma versão futura).
- Pronúncia em áudio, jogo de tabuleiro e jogo em primeira pessoa (etapas futuras sobre o mesmo motor).
- Trechos de vídeo com início e fim: o dado do item tem só o `videoId`; o exercício toca o vídeo inteiro do item.

## Anti-objetivos

- Exibir conteúdo que não está no Construtor ou ignorar a regra cumulativa/só faixa de uma categoria.
- Linguagem de competição ou urgência, pressão de tempo no treino.
- Coletar qualquer dado que identifique o aluno (nome, IP gravado em claro, identificador persistente entre partidas).
- Quebrar a `/graduacao` atual ou o Construtor.

## Restrições

- Next.js 16 (App Router) + Tailwind em `frontend/`, tokens e fontes de `frontend/DESIGN.md` (navy-deep, navy, navy-light, paper, surface, ink, muted, line, red só como acento; Bevan, Unbounded, Space Grotesk).
- Regras de copy de `PRODUCT.md`: Português do Brasil, sem travessão, sem a construção de contraste artificial, sem emoji, sem linguagem de competição.
- Feito primeiro para celular; alvos de toque de 44px ou mais.
- Persistência no Neon pelo mesmo padrão de `lib/graduation/db.ts`; testes com `node --test` no padrão de `lib/graduation/*.test.mjs`.

## Abordagens consideradas

1. **Motor no navegador (escolhida).** A página carrega o currículo publicado do Neon (como a `/graduacao` já faz) e o motor, em TypeScript puro, monta blocos e testes no cliente. Só o registro anônimo vai ao servidor, em um envio ao fim de cada partida. Partidas instantâneas e motor testável sem banco.
2. **Exercícios gerados no servidor.** Cada partida pediria as perguntas a uma API. Mais lento e mais peças sem ganho para o aluno.
3. **Banco de perguntas cadastrado pelo professor.** Contraria a decisão de que tudo se atualiza sozinho a partir dos itens.

## Comportamento

### Entrada (`/graduacao/treinar?faixa=<slug>`)
Seletor de faixa, total do exame (novos + anteriores), cartão do Teste de Assimilação e lista de blocos: "Misturado" (todas as categorias) e um bloco por categoria visível que tenha itens até a faixa. Cada bloco mostra quantos itens são novos e quais formatos estão disponíveis. Aviso: as categorias aparecem conforme a equipe cadastra; nada fica salvo no aparelho. A `/graduacao` ganha um botão "Treinar e testar" que leva para cá com a faixa selecionada.

### Elegibilidade dos formatos (por categoria, dentro do conjunto da faixa)
- Múltipla escolha: categoria com 4 ou mais itens de títulos distintos. Variações: nome para tradução e tradução para nome (item com `subtitle`), e "em que faixa entra?" (categoria cumulativa com itens de 2 ou mais faixas).
- Vídeo ou imagem para nome: item alvo com vídeo ou imagem e 3 outros itens na categoria.
- Nome para vídeo ou imagem: item alvo com mídia e 3 outros itens da categoria com o mesmo tipo de mídia.
- Relação: 3 a 4 itens com `subtitle` na categoria.
- Memória: 4 itens com `subtitle` na categoria (8 cartas).
- Ordene: uma faixa da categoria com 4 ou mais itens (janela contínua de 4 na ordem de execução) ou, na falta, itens de 3 ou mais faixas diferentes (um por faixa, "na ordem das faixas").
- Categorias sem nenhum formato elegível não aparecem.
- Alternativas erradas vêm da mesma categoria, preferindo itens de faixas mais próximas.

### Bloco de treino
- Até 10 exercícios. Sequência por degraus (reconhecer antes de lembrar): escolha, mídia para nome, escolha, relação, nome para mídia, escolha, memória, mídia para nome, escolha, ordene. Formato inelegível cai para múltipla escolha; sem itens suficientes o bloco fica menor.
- Itens novos na faixa têm prioridade como alvo; depois as faixas anteriores.
- Retorno imediato: certo ou errado, a resposta correta e o link para o vídeo do item.
- Errou: o exercício volta para o fim da fila. O bloco termina quando todos foram acertados ao menos uma vez.
- Fim do bloco: exercícios, certos de primeira, refeitos e lista "Vale reforçar" com os itens errados.

### Teste de Assimilação
- Só formatos de resposta única (escolha, mídia para nome, nome para mídia).
- Tamanho: 20 perguntas; se o conjunto da faixa tiver menos de 10 itens, 2 x itens; menos de 3 itens, o teste fica indisponível.
- Divisão proporcional ao número de itens de cada categoria (maior resto), mínimo 1 por categoria com itens.
- Tempo padrão: 12 s por escolha, 15 s por pergunta com mídia (20 escolhas = 4 min).
- Sem retorno durante o teste. O relógio corre e não interrompe; passar do tempo pesa no Grupo.
- Grupos: 1 = 90% ou mais dentro do tempo ("Pronto para o exame"); 2 = 90% ou mais fora do tempo, ou 75% a 89% dentro do tempo ("Quase lá"); 3 = 60% a 89% nos demais casos ("Continue treinando"); 4 = abaixo de 60% ("Vale revisar").
- Resultado: acertos, tempo x padrão, Grupo, gráfico acertos x tempo com as faixas dos Grupos e o ponto do aluno, tabela de acertos por categoria, erros com link para o vídeo, botões "Treinar o que errei" (bloco só com os itens errados) e "Refazer o teste". Texto fixo lembrando que a execução se prova no dojang.

### Registro anônimo e aba Aprendizado
- Ao terminar uma partida, o cliente envia um relatório: id aleatório da partida, modo, faixa, categoria do bloco, tempo, total, acertos, Grupo e as respostas (item, categoria, faixa de origem, formato, certo, tempo de resposta, posição). Nenhum dado do aluno; o id da partida é gerado a cada partida e não é guardado.
- Rota pública com verificação de mesma origem, validação estrita e limite por IP com hash (padrão de `lib/open-andrade/rate-limit.ts`, 30 relatórios por 10 minutos).
- Aba "Aprendizado" no Construtor: filtros de faixa e período (7, 30, 90 dias); blocos concluídos, testes feitos, respostas registradas, acerto médio; tabela dos itens mais errados (mínimo de 10 respostas, os de poucas respostas aparecem marcados) com formato mais difícil; distribuição dos Grupos no Teste.

## Decisões deixadas ao construtor

Escolhas visuais finas dentro dos wireframes aprovados, nomes internos de componentes e a mensagem exata dos estados vazios, sempre dentro das regras de copy.
