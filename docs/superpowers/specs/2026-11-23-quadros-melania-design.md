# Quadros de Taekwondo da Dona Melânia: catálogo e venda no site

Data: 23/11/2026. Estado: aguardando aprovação do Marlon.

## Intenção

A União Andrade quer vender, dentro do próprio site, os quadros de Taekwondo pintados pela Dona Melânia, mãe do Mestre Evandro. Além dos quadros prontos, a pessoa pode encomendar um quadro novo, desenhado e pintado por ela. Cada quadro cadastrado ganha uma página própria, e existe um acervo com tudo que ela já pintou. Mais adiante, o pagamento acontece no site, por Mercado Pago ou InfinitePay.

Por que agora: o Marlon quer uma experiência de compra melhor do que um link de WhatsApp solto. Ele pediu o uso do método de design comportamental do Rian Dutra e olhou três galerias de arte brasileiras como referência.

## Objetivos

1. Vitrine e acervo públicos, alimentados por um cadastro simples no painel `/admin` que já existe.
2. Uma página por quadro, com ficha técnica (técnica, medida, moldura, assinatura), várias fotos e preço visível.
3. Encomenda guiada em 4 passos, que entrega um briefing completo à Dona Melânia.
4. Quadros vendidos permanecem no acervo como "já encontrou uma casa", o que dá prova real de trabalho sem inventar avaliações.
5. Pagamento no site (fase 2), sem vender o mesmo quadro duas vezes.
6. Medir interesse sem depender do GA4, que ainda não existe.

## Não objetivos

- Carrinho com vários itens, contas de cliente, avaliações, cupom, assinatura.
- Cálculo automático de frete. Envio e retirada em Catanduva são combinados na conversa.
- Filtros avançados (tamanho, tema, cor). Só entram quando o acervo passar de cerca de 12 quadros.
- Emissão de nota fiscal.

## Anti-objetivos

Seria um fracasso, mesmo que funcione tecnicamente:
- Parecer loja de promoção ou usar urgência falsa. Vale o tom Sábio e Cuidador do site, sem contagem regressiva nem escassez inventada.
- Publicar qualquer dado que não seja real. Preço, medida, prazo, envio e história só vão ao ar com dado fornecido pela família.
- Cobrar o cliente e perder a venda por falha de reserva ou de webhook.
- Competir com a aula experimental. A página fica no rodapé do site, não no menu principal.

## Restrições

- Next.js 16.3.3 (App Router) na Vercel, Tailwind, tokens em `frontend/DESIGN.md`. O `AGENTS.md` avisa que esta versão tem mudanças que quebram o que se conhece: ler `node_modules/next/dist/docs/` antes de escrever código.
- Banco Neon via `lib/open-andrade/database.ts`; imagens em Vercel Blob pelo upload `app/api/admin/cms/upload`; login do admin por cookie assinado (`lib/open-andrade/admin-session.ts`).
- Regras de escrita do `PRODUCT.md`: sem travessão, sem a construção "não é X, é Y", sem emoji, sem suposição no texto, sem urgência artificial.
- O `PRODUCT.md` diz que o site não vende online. Isso muda e o documento precisa ser atualizado junto.
- Sem GA4 nem Search Console hoje.

## Abordagens consideradas

1. **Tudo de uma vez.** Catálogo, páginas, acervo, encomenda e pagamento automático. Experiência completa, mas coloca dinheiro e webhook no ar sem ter validado demanda.
2. **Só catálogo, pagamento combinado no WhatsApp.** Rápido e seguro. O "vendido" é marcado à mão. A compra continua manual.
3. **Duas fases (escolhida).** Fase 1 é a abordagem 2, no ar. Fase 2 acrescenta o pagamento automático. Páginas e cadastro não mudam entre as fases, só o botão de comprar.

A escolha da abordagem 3 foi recomendação minha. O Marlon pediu para planejar a implementação depois de ler a recomendação, e isso precisa ser confirmado na aprovação deste documento.

## Estrutura de rotas

```
/quadros-de-taekwondo                 landing: história, destaques, encomenda
/quadros-de-taekwondo/acervo          tudo que ela já pintou (disponível e vendido)
/quadros-de-taekwondo/[slug]          ficha individual
/quadros-de-taekwondo/encomenda       briefing guiado em 4 passos
/quadros-de-taekwondo/contato         registra o clique e redireciona ao WhatsApp
/admin/quadros                        lista, novo, editar, publicar, marcar vendido
/api/admin/quadros                    CRUD protegido por sessão de admin
/api/quadros/encomendas               recebe o briefing (com limite de tentativas)
```

O wireframe aprovado está no canvas "Wireframe: Quadros de Taekwondo da Dona Melânia" e vale para a landing. Ficha, acervo, encomenda em passos e admin ainda precisam de wireframe (tarefa do plano).

## Modelo de dados (fase 1)

Seguir o padrão de `lib/cms.ts` (criação idempotente das tabelas) e registrar uma migration em `db/migrations/`.

- `quadros`: id, slug único, título, descrição, técnica, largura_cm, altura_cm, moldura (boolean), assinatura (texto livre), ano (opcional), preço em centavos (opcional), fotos (jsonb com url e texto alternativo), destaque (boolean), status (`rascunho`, `disponivel`, `reservado`, `vendido`), vendido_em, created_at, updated_at.
- `quadro_encomendas`: id, nome, contato, tema, tamanho, onde vai ficar, referências (jsonb de URLs), status, created_at.
- `quadro_contatos`: id, quadro_id (opcional), origem (`ficha`, `landing`, `encomenda`), created_at. Serve de métrica de interesse sem GA4.

Fase 2 acrescenta `quadro_pagamentos`: id, quadro_id, provedor, order_nsu único, link, status (`pendente`, `pago`, `expirado`), reservado_ate, pago_em, created_at.

## Comportamento

- Só quadros `disponivel`, `reservado` e `vendido` aparecem no público. `rascunho` nunca aparece.
- Vendido continua visível no acervo, sem botão de compra, com "Avise-me quando houver outro" (leva ao WhatsApp com a mensagem pronta).
- Preço visível em cada card e ficha. Se o preço não foi cadastrado, o card diz "Valor sob consulta", nunca um número inventado.
- Cada ficha tem dois botões: comprar este quadro e "Quero algo parecido, sob encomenda".
- A encomenda tem barra de progresso e 4 passos: tema, tamanho, onde vai ficar, referências (upload de foto opcional). No fim, grava o briefing e abre o WhatsApp com a mensagem montada.
- O botão de WhatsApp passa por `/quadros-de-taekwondo/contato`, que registra o clique e redireciona.
- SEO: metadata por página, entrada no `sitemap.ts`, dados estruturados de produto só para quadros disponíveis e com preço cadastrado.
- Navegação: link no rodapé e na landing de Sobre. Fora do menu principal.

## Fase 2: pagamento

Provedor: InfinitePay ou Mercado Pago, decidido no início da fase 2, quando a conta que recebe estiver definida. Minha inclinação é InfinitePay (Pix sem taxa e API de um POST), a confirmar com as taxas reais do cartão.

Regras que valem para qualquer provedor:
- O servidor busca o preço no banco. Nunca confia no valor enviado pelo navegador.
- Ao gerar o link, o quadro vai para `reservado` por um prazo (valor a definir) e ninguém mais consegue pagar por ele. Pagamento confirmado por webhook leva a `vendido`. Prazo vencido sem pagamento volta a `disponivel`.
- O webhook é idempotente (mesmo evento duas vezes não duplica) e confere o pagamento no provedor antes de marcar como vendido.
- Encomenda: o admin gera um link de pagamento com o valor combinado depois do orçamento.
- Segredos do provedor ficam em variáveis de ambiente da Vercel, nunca no repositório.

Atenção: o Pix existente do Open Andrade usa a chave e o nome do Evandro Jose de Andrade. Antes de reutilizar esse padrão ou criar conta nova, confirmar com o Marlon e com a família de quem é a conta que recebe.

## Decisões do Marlon

- Página de venda dentro do site da União Andrade.
- Quadros prontos e encomenda de quadros novos.
- Uso do método do Rian Dutra.
- Cada quadro cadastrado tem página própria, e há um acervo com tudo que ela já fez.
- Integrar pagamento por Mercado Pago ou InfinitePay.

## Decisões minhas (para o Marlon corrigir)

- Duas fases, com pagamento automático na segunda.
- Cadastro no admin que já existe, usável no celular.
- Rotas sob `/quadros-de-taekwondo`, e link só no rodapé.
- Preço visível por padrão, tratado como hipótese de teste (galerias de arte cara costumam esconder preço).
- Medição por redirecionamento próprio, sem GA4.
- Selo "Recomendado" em um tamanho da encomenda só se houver critério real para ele.
- Wireframes de ficha, acervo, encomenda e admin antes de codificar.

## Em aberto, só o Marlon ou a família respondem

1. De quem é a conta que recebe os pagamentos (fase 2).
2. Qual número de WhatsApp recebe as vendas.
3. Haverá esboço antes do pagamento total na encomenda.
4. Política para "não gostei", prazo de entrega, formas de envio e de pagamento.
5. Fotos reais dos quadros, medidas, preços e a história real da Dona Melânia.
6. O `PRODUCT.md` cita que não há domínio próprio, mas o `sitemap.ts` usa `www.uniaoandrade.com.br`. Confirmar o domínio em produção.

## Deixado para quem constrói

Nome exato dos componentes e pastas, formato do slug, ordem do acervo, tamanho das miniaturas, texto de erro, estados vazios, política de cache e revalidação, e a estrutura de testes. O repositório só tem teste de Pix com `node --test`; seguir esse padrão para as regras puras (slug, formatação de preço, reserva, verificação de webhook).
