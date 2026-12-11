# União Andrade | Taekwondo Marcial — site

Next.js (App Router) + Tailwind CSS v4 + TypeScript. Backend em Node.js
(Route Handlers do próprio Next.js) para a busca de posts do Instagram.

## Rodando localmente

```bash
npm install
npm run dev
```

Abra http://localhost:3000.

## Open Andrade de Taekwondo

As inscrições ficam em `/open-andrade`; o painel de acompanhamento fica em
`/admin/open-andrade`. Cada aluno tem um envio individual, com responsável,
aluno e modalidades Kyorugui/Poomsae. A taxa é de R$ 30,00 para uma modalidade
e R$ 45,00 para as duas. O Pix e o QR Code só aparecem depois que a inscrição
é salva no Neon. A equipe confere o recebimento e marca cada pagamento como
pago no painel.

O Torneio Interno acontece em 15 de novembro de 2026. Os alunos devem chegar
até às 8h; o início será às 9h. O prazo para inscrição termina em 8 de
novembro de 2026, às 23h59. Depois de pagar, o responsável envia o comprovante
ao Sabonim Evandro pelo WhatsApp. O servidor encerra o recebimento de novas
inscrições após o prazo.

### Preparar o banco e as variáveis

As tabelas `public.open_andrade_registrations` e
`public.open_andrade_rate_limits` ficam no banco `neondb` da branch de
produção da União Andrade. As migrações idempotentes estão em
`db/migrations/001_open_andrade_registrations.sql`,
`db/migrations/002_open_andrade_rate_limits.sql` e
`db/migrations/003_open_andrade_modality_pricing.sql` e
`db/migrations/004_open_andrade_idempotency.sql`. A tabela
`public.blog_donjak_editor_state` também pode ser criada pela migração
`db/migrations/005_blog_donjak_editor.sql`; o editor a prepara na primeira
abertura autenticada. As migrações criam as tabelas
de inscrições e limite de tentativas, ajustam o valor por modalidade e evitam
duplicidade quando uma tentativa de envio é repetida. A tabela de
limite de tentativas armazena somente um hash da origem da requisição, nunca
o IP em texto aberto. O formulário aceita até 60 envios por hora por origem
e o login do painel até 10 tentativas a cada 15 minutos.

Para rodar as inscrições, copie `.env.example` para `.env.local` e preencha:

- `DATABASE_URL`: connection string do Neon para o banco `neondb`.
- `OPEN_ANDRADE_ADMIN_PASSWORD`: senha longa e exclusiva do painel, com pelo menos 24 caracteres.
- `OPEN_ANDRADE_SESSION_SECRET`: segredo aleatório com pelo menos 32 bytes.

Não envie essas variáveis ao Git. Na Vercel, cadastre os mesmos três valores
nas variáveis de ambiente do projeto e publique uma nova implantação. A chave
Pix é fixa nesta funcionalidade e não fica armazenada em variáveis ou no banco.

## Editor do Kibon Donjak

O editor fica em `/admin/blog`; a página `/admin` lista as ferramentas
administrativas. O rodapé do site contém o link **Área administrativa**.
O acesso usa a mesma senha e sessão administrativa configuradas para o painel
Open Andrade, com validade de oito horas. As rotas administrativas não são
indexadas por buscadores e não aparecem no menu público principal.

O editor altera os movimentos e vídeos correspondentes do post Kibon Donjak.
Ao mover um movimento para o Arquivo, ele deixa de aparecer no artigo e fica
disponível para restauração. A exclusão definitiva remove o item do Arquivo.
As alterações salvas ficam no Neon e são usadas na página pública do artigo.
O editor de Publicações também permite atualizar o texto e os blocos de mídia
desse e dos demais artigos sem substituir o editor técnico especializado.

## Eventos e publicações

O painel em `/admin` agora separa **Eventos** (`/admin/events`) e
**Publicações** (`/admin/publications`). Ambos usam a mesma senha e sessão da
equipe. As categorias de eventos e de publicações são tabelas distintas no
Neon e cada registro guarda uma referência à sua categoria.

Os artigos existentes em `content/blog` são importados para o banco na primeira
abertura dos painéis ou do blog. A importação não substitui registros que já
foram editados no CMS. Rascunhos não aparecem no site; ao publicar, o artigo
passa a usar a composição atual do blog, com blocos reordenáveis de texto,
fotos, galerias e stories de vídeo. Os artigos técnicos importados mantêm seus
guias; movimentos e vídeos do Kibon Donjak continuam no editor especializado
em `/admin/blog`. Os arquivos Markdown permanecem como cópia de segurança e
fallback de leitura caso o banco esteja temporariamente indisponível.

Cada foto ou vídeo pode ser incluído por um endereço direto ou por envio de
arquivo. Links de vídeo do YouTube são aceitos nos Stories, e álbuns
compartilhados do Google Fotos podem ser adicionados como um bloco com link.
Para habilitar o envio, conecte uma loja pública do Vercel Blob ao projeto da
Vercel e cadastre `BLOB_READ_WRITE_TOKEN` nas variáveis do projeto. Sem esse
token, os campos de link continuam funcionando. Fotos individuais externas
precisam de um endereço direto de imagem.

As migrações SQL estão em `db/migrations/006_blog_cms.sql`; as tabelas também
são preparadas de forma idempotente pelo próprio painel para a conexão Neon já
configurada. O evento Open Andrade 2026 é incluído na lista e mantém seu painel
de inscrições existente em `/admin/open-andrade`.

## WhatsApp

O número usado nos botões "Agende sua aula experimental" /
"Fale conosco no WhatsApp" está em `lib/contact.ts`
(`WHATSAPP_NUMBER`). Troque ali se o número mudar.

## Posts do Instagram (atualiza a cada 15 dias)

A seção "Os posts que mais bombam no Instagram" mostra os **5 posts com
mais curtidas+comentários de todos os tempos** do @uniaoandrade (não só os
mais recentes — o código pagina o histórico inteiro da conta antes de
ordenar por engajamento). Ela usa a **"Instagram API with Instagram
Login"** (também chamada de "Business Login for Instagram") — o caminho
atual da Meta, que **não exige mais vincular uma Página do Facebook** (isso
mudou; se você viu instruções antigas pedindo uma Página, estão
desatualizadas).

**1. Preparar a conta**
O Instagram @uniaoandrade precisa ser conta **Business ou Creator**
(Configurações → Conta → Mudar para conta profissional, se ainda não for).
Não precisa de Página do Facebook.

**2. Criar o app na Meta**
Em https://developers.facebook.com/, crie um app, adicione o produto
**Instagram** e vá em **Instagram → API setup with Instagram login → Set
up Instagram business login**. Anote o **Instagram App ID** e o
**Instagram App Secret**, e cadastre uma **Redirect URI** (pode ser
`https://seusite.com/` mesmo, só precisa bater com a usada no passo
seguinte).

Como é a sua própria conta, não precisa de App Review — a Meta chama isso
de "Standard Access", liberado automaticamente pra contas que você mesmo
administra.

**3. Autorizar e gerar o token**
Abra esta URL no navegador (troque `APP_ID` e `REDIRECT_URI`):

```
https://www.instagram.com/oauth/authorize
  ?client_id=APP_ID
  &redirect_uri=REDIRECT_URI
  &response_type=code
  &scope=instagram_business_basic
```

Faça login com a conta @uniaoandrade e autorize. Você será redirecionado
para `REDIRECT_URI?code=...` — copie esse `code`.

Troque o código por um token de curta duração:

```bash
curl -X POST https://api.instagram.com/oauth/access_token \
  -F client_id=APP_ID \
  -F client_secret=APP_SECRET \
  -F grant_type=authorization_code \
  -F redirect_uri=REDIRECT_URI \
  -F code=O_CODE_DO_PASSO_ANTERIOR
```

A resposta traz `access_token` (curto) e `user_id` — **esse `user_id` é o
seu `INSTAGRAM_USER_ID`**. Agora troque o token curto por um de longa
duração (~60 dias):

```bash
curl "https://graph.instagram.com/access_token?grant_type=ig_exchange_token&client_secret=APP_SECRET&access_token=TOKEN_CURTO"
```

O `access_token` dessa resposta é o seu **`INSTAGRAM_ACCESS_TOKEN`**.

Preencha em `.env.local`:

```
INSTAGRAM_USER_ID=
INSTAGRAM_ACCESS_TOKEN=
```

Sem essas variáveis, a seção simplesmente não aparece no site — não quebra
nada. Se preferir, eu monto uma página no próprio site que faz os passos 3
em um clique (evita usar `curl`) — é só pedir.

**Como funciona a atualização de 15 em 15 dias:** não existe um cron
separado. O próprio `fetch` da Graph API usa o cache de dados do Next.js
(`next: { revalidate: 1296000 }`, 15 dias em segundos) — o Next só busca
de novo na API do Instagram depois desse prazo, servindo a versão em cache
enquanto isso. Isso funciona sem configuração extra na Vercel; em outra
hospedagem Node, o mesmo mecanismo vale desde que o processo continue no
ar (cache em memória/disco do Next).

**Manutenção necessária:** o token de acesso de longa duração expira a
cada ~60 dias e precisa ser renovado manualmente (gerando um novo e
atualizando `INSTAGRAM_ACCESS_TOKEN`) — a Graph API tem um endpoint de
refresh, mas automatizá-lo exigiria um lugar para guardar o token
atualizado entre execuções (um pequeno banco/KV), o que não foi construído
aqui para não adicionar infraestrutura sem necessidade. Se isso virar
incômodo, dá pra automatizar depois.

## Deploy

Este é um app Next.js completo (com back-end em Node.js via Route
Handlers), **não** um export estático — precisa de uma hospedagem que
rode Node.js:

- **Vercel** (recomendado): este projeto vive em `frontend/` dentro do
  repositório `uniaoandrade` (monorepo). Ao importar o repositório na
  Vercel, configure **Root Directory = `frontend`** nas configurações
  do projeto — sem isso a Vercel tenta buildar a partir da raiz do
  repositório e não encontra o `package.json`. O backend do Open Andrade usa
  o cabeçalho de IP confiável da Vercel; ao trocar de provedor, configure um
  proxy confiável antes de reabrir as inscrições.
- **KingHost**: precisa do plano com Node.js/VPS Cloud, não do plano
  compartilhado tradicional (que só roda PHP).

## O que falta antes de publicar

- Fotos/vídeo das turmas Kids, Adolescentes e Adultos em aula (os cards de
  "Programas de Treino" ainda são placeholders visuais — a logo e as fotos
  do Mestre/equipe de Kyosanim já estão em uso).
- Depoimentos reais para "Histórias de Transformação" (hoje são
  placeholders com texto entre colchetes).
- Variáveis do Instagram (`INSTAGRAM_USER_ID`, `INSTAGRAM_ACCESS_TOKEN`)
  para a seção "No Instagram" aparecer no site.
