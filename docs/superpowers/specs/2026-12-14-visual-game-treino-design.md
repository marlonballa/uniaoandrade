# Visual de game no treino da graduação

**Data:** 14/12/2026 · **Base:** `2026-12-14-estudo-gamificado-graduacao-design.md` (motor, formatos, relatórios e Grupos Kumon continuam valendo)
**Protótipo aprovado:** https://claude.ai/artifact/Vt8BQs4LfzKLUuUHyTo43R

## Por quê
Marlon abriu `/graduacao/treinar` (PR #4) e achou a tela travada, difícil e sem cara de jogo. O aluno precisa querer voltar. O protótipo combinado (arcade + jornada + cartas) foi aprovado: "Agora sim! Era isso que eu esperava."

## Objetivos
- Um toque para começar, um toque por resposta, acerto avança sozinho.
- Visual de game coerente com a marca: fundo azul-marinho arcade, botões 3D, cartas claras.
- Cada técnica vira uma carta; acertos enchem a coleção da rodada.
- Funcionar bem no celular (390px) e no computador (1366px), com teclado no computador.

## Não objetivos (próxima etapa)
- Campos novos no Construtor (ícone e cor da categoria, trecho do vídeo com início e fim).
- Som, tabuleiro, 3D.
- Mudar o motor de geração, o relatório anônimo ou a aba Aprendizado.

## Anti-objetivos
- Nada salvo no aparelho, sem conta, sem ranking (continua).
- Sem emoji na interface: ícones são SVG próprios.
- Sem linguagem de competição ou urgência; "combo" e "sequência" falam só do próprio aluno.

## Abordagens consideradas
1. **Só reestilizar os componentes atuais.** Barato, mas mantém dois toques por resposta, progresso que volta e janela de vídeo. Descartada: não resolve a fluidez.
2. **Refazer a camada de tela sobre o motor atual (escolhida).** O motor (`study-*.ts`) já entrega formato e dados por pergunta; a tela ganha moldes de carta por formato. Atende o protótipo sem tocar no motor.
3. **Motor novo orientado a "partidas".** Mais flexível para o futuro, mas refaz o que já foi revisado. Descartada por custo.

## Design
### Como a tela decide o visual
- O motor continua decidindo o formato pelo que o item tem (tradução, mídia, ordem, vários itens).
- Cada formato tem um molde: escolha = carta-pergunta + 4 botões; vídeo/imagem para nome = carta com a mídia + 4 botões; nome para mídia = 4 cartas para tocar; relação = toque nome e depois tradução, pares somem; memória = cartas que viram; ordene = cartas em fila.
- Arte da carta, nesta ordem: imagem do item; miniatura do vídeo; arte da categoria (tom e ícone escolhidos automaticamente por palavras-chave do nome da categoria, senão por posição).
- A carta mostra a cor da faixa em que o item passa a ser cobrado.

### Fluxo
- **Início:** chips de faixa; painel da faixa (anel, nome, gub, itens, categorias); leque de 3 cartas; botão grande "Treinar agora" (bloco misturado); "Jornada da faixa" com uma parada por categoria (bloco da categoria) e o "Desafio da faixa" (teste) no fim. No computador (≥1024px): três colunas, jornada, cartas com o botão, desafio com "Como funciona".
- **Rodada:** HUD com sair, barra que só avança (itens dominados / total inicial) e combo. Acerto: botão verde, vibração curta, "+1 carta" flutuando, carta entra na coleção do rodapé, próxima pergunta em 750ms. Erro: botão vermelho treme, certo fica verde, faixa sobe de baixo com "Quase!", resposta certa, "Ver vídeo da técnica" (abre o vídeo dentro da faixa) e "Continuar"; o exercício volta no fim (regra atual).
- **Fim do bloco:** "Coleção completa", leque com as cartas ganhas, acertos de primeira, tempo, maior combo, itens para reforçar e ações (mais uma rodada, desafio, início). Confete.
- **Desafio:** tela de entrada com troféu, perguntas, tempo padrão e meta G1; HUD com relógio; sem feedback na hora (um toque registra e avança em 250ms); resultado com o Grupo em destaque, faixa G1 a G4, acertos por assunto e "Treinar o que errei".
- **Teclado (computador):** 1 a 4 escolhem a opção; Enter continua.
- **Mídia leve:** sem janela modal. A miniatura aparece na carta; tocar nela toca o vídeo ali mesmo (`youtube-nocookie`, autoplay mudo).
- `prefers-reduced-motion`: sem animações de entrada, tremor e confete.

### Visual
Tokens novos em `DESIGN.md` e `globals.css`: `ok`, `ok-deep` (verde de acerto), `gold`, `gold-deep` (conquista). Vermelho continua só para jogar e para erro. Fundo arcade: gradiente radial `navy-light` para `navy-deep`. Botões 3D com sombra inferior sólida que encolhe ao toque.

## O que fica com quem constrói
Tamanhos finos, curvas de animação e os desenhos SVG dos ícones, seguindo o protótipo.
