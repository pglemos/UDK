# Inscrição 1º semestre 2027 com pagamento InfinitePay — design

Data: 2026-11-27 · Status: aguardando aprovação do usuário

## Intenção

Abrir as inscrições do campeonato Ultras do Kart para o **1º semestre de 2027** pelo site, com pagamento online da taxa de inscrição e confirmação automática, sem a organização conferir comprovante na mão. A experiência precisa ser didática, fácil e premium: 3D, gradientes, animações e microinterações (pedido explícito do usuário).

## O que o piloto paga

- **Taxa única de R$ 400** pela inscrição no semestre. Mesmo valor para Ultras Insanos e Ultras Rápidos.
- As corridas **não** entram: cada corrida é paga direto ao kartódromo (locação do kart).
- **Não existe número de kart por piloto.** O kart de cada corrida é sorteado. A inscrição nunca pede número.
- Recebedor: conta InfinitePay **`$importcar10`** (confirmado pelo usuário em 2026-11-27).

## Objetivos

1. Piloto novo ou da temporada 2026 se inscreve e paga em poucos minutos, no celular ou no computador.
2. Pagamento por Pix ou cartão (até 12x, conforme configuração da conta InfinitePay).
3. Pagamento aprovado marca a inscrição como paga automaticamente, com comprovante salvo.
4. Organização vê no painel quem está inscrito, quem pagou, como pagou e o comprovante.
5. Piloto termina com a **credencial do semestre** (imagem baixável) e o status no painel.

## Não objetivos

- Cobrar corridas, locação de kart ou qualquer valor além dos R$ 400.
- Ficha completa antes do pagamento (peso, altura, saúde ficam para depois, no painel).
- Upload de documentos antes do pagamento.
- Reembolso automático (feito na InfinitePay pela organização; o painel só registra o status).
- Limite de vagas: **não existe** (decidido pelo usuário). Sem reserva de vaga, fila ou trava de lotação.
- Conta ou aceite separado do responsável legal: o responsável só tem os dados registrados; não cria conta nem assina termo próprio no site.
- Mudar o fluxo de resultados, classificação ou páginas públicas além de `/inscricao`.

## Anti-objetivos (falharia mesmo funcionando)

- Inscrição marcada como paga sem confirmação na InfinitePay (o webhook não é assinado).
- Chave `inchk_…` exposta no navegador, no repositório ou em logs.
- Piloto pagar duas vezes por clicar de novo, voltar ou recarregar.
- Texto que soa gerado por IA, dados inventados (número de kart, estatísticas, depoimentos).
- Animação que atrapalha: travar o celular, esconder conteúdo, ignorar `prefers-reduced-motion`.

## Restrições

- Stack existente: Next.js 16.3 (App Router) em `apps/plataforma`, Supabase (Postgres + Auth + RLS), deploy na Vercel. Rotas de servidor seguem o padrão de `app/api/painel/acessos/route.ts` (cliente Supabase com `SUPABASE_SERVICE_ROLE_KEY`).
- API InfinitePay Checkout (doc: https://www.infinitepay.io/checkout-documentacao):
  - `POST https://api.checkout.infinitepay.io/links` com header `X-Api-Key`, corpo `{ handle, order_nsu, items:[{quantity, price, description}], customer?, redirect_url?, webhook_url? }`, preço em centavos. Resposta `{ url }`. Chave e handle foram testados juntos em 2026-11-27 e geraram link válido.
  - Retorno ao site pela `redirect_url` com `receipt_url, order_nsu, slug, capture_method, transaction_nsu`.
  - Webhook **sem assinatura**; responder 2xx rápido (fora de 2xx é reenviado; 400 para erro).
  - Confirmação obrigatória em `POST https://api.checkout.infinitepay.io/payment_check` com `{ handle, order_nsu, transaction_nsu, slug }`.
- Visual: `DESIGN.md` e `PRODUCT.md` (azul/ciano, Archivo, marca oficial, textos curtos e naturais em pt-BR, `prefers-reduced-motion`).
- Banco hoje (fatos que o construtor precisa tratar):
  - `drivers` é por temporada (`season_id`), mas o índice único `drivers_profile_id_ativo_idx` permite **um piloto ativo por perfil em todas as temporadas**. Um piloto de 2026 não consegue ter linha em 2027 sem mudar isso.
  - `drivers.number` já é opcional (migração `20260818100000`). Continua sem uso na inscrição.
  - `seasons` é única por `(championship, year)` entre não arquivadas. Só existe `UDK 2026`.
  - `registrations` já tem `kind`, `requested_category_id`, `approved_category_id`, `status` (inclui `payment_pending`, `analysis`, `approved`), `amount_cents`, `protocol`.
  - `payments` foi pensado para Pix com comprovante (`method` default `pix`, `proof_path`), sem campos de gateway.
  - `terms` / `term_acceptances` já existem, com tipos `regulation` e `image_authorization`.

## Abordagens consideradas

| | Abordagem | Troca |
|---|---|---|
| **A (escolhida)** | Inscrição dentro da conta do piloto; site cria um link InfinitePay por inscrição; webhook + `payment_check` confirmam | Mais trabalho; piloto novo cria conta antes. Aproveita login, tabelas e o fluxo de passos que já existem; quem correu em 2026 já tem cadastro |
| B | Formulário público sem conta, pagamento direto | Menos passos, mas a inscrição fica solta do cadastro do piloto e alguém liga na mão |
| C | Botão com o link fixo da InfinitePay | Zero código, mas ninguém sabe quem pagou sem conciliar na mão |

O usuário escolheu **A**.

## Experiência do piloto (decidido com o usuário)

Direção visual **A — Credencial 3D**. Protótipo aprovado: `.superpowers/brainstorm/85525-1795803859/content/credencial-v2.html` (não versionado; copiar para referência se necessário).

Layout: perguntas à esquerda, credencial 3D à direita (no celular, credencial em cima, menor). A credencial se monta ao vivo com o que o piloto preenche.

Passos:

1. **Conta** — entra ou cria conta (fluxo atual de `/login?cadastro=1`). Volta ao wizard com a categoria escolhida em `/inscricao` preservada.
2. **Seus dados** (só o essencial) — nome completo, nome de piloto (vai para a credencial), CPF, WhatsApp, data de nascimento, contato de emergência (nome e telefone). Piloto de 2026 vê tudo preenchido e só confere.
   - **Menor de idade** (menos de 18 anos na data da inscrição, calculado pela data de nascimento): pode se inscrever. Preenche os mesmos dados e, no mesmo passo, os **dados do responsável legal**: nome completo, data de nascimento, CPF, e-mail e telefone — todos obrigatórios. O responsável não precisa ter conta no site. (Decidido pelo usuário em 2026-11-27.)
3. **Categoria** — Ultras Insanos ou Ultras Rápidos, com o aviso de que a organização confirma conforme o regulamento.
4. **Termos** — aceite obrigatório do regulamento 2027.1 e da autorização de imagem (registrado em `term_acceptances` com data, IP e navegador). **Texto: o mesmo do regulamento e da autorização de imagem atuais (2026, 2º semestre), publicados como versão da temporada 2027 · 1º semestre** (decidido pelo usuário em 2026-11-27).
   Atualização 2026-11-27: por decisão do usuário, a 2027·1 abre só com o regulamento; autorização de imagem fica de fora até existir texto.
5. **Pagamento** — resumo (campeonato, categoria, total R$ 400), botão "Pagar R$ 400". Vai para a InfinitePay (Pix ou cartão) e volta sozinho.
6. **Confirmado** — "Você está no grid.", credencial com carimbo "INSCRIÇÃO PAGA", botões "Baixar credencial" e "Ir para o painel".

Movimento aprovado no protótipo (manter o nível):
- Entrada da credencial caindo com mola; flutuação ociosa; sombra no chão; grade de pista em perspectiva.
- Credencial com espessura e camadas em profundidades diferentes; inclinação por ponteiro com física de mola; reflexo e brilho seguindo o ângulo.
- Ano rola de 2026 para 2027 na entrada; nome entra letra a letra; etiqueta de categoria troca com deslize; selo "Regulamento" aparece ao aceitar; faixa ciano cresce a cada passo.
- Troca de passo com saída em desfoque e entrada em cascata; botões com onda e compressão; erro de campo treme.
- Espera do pagamento: botão em estado de carregamento, varredura de luz na credencial, aviso "Confirmando com a InfinitePay…".
- Confirmação: volta completa da credencial, carimbo batendo, onda de choque, leve tremida, partículas ciano/branco/quadriculado.
- `prefers-reduced-motion`: tudo funciona, sem movimento.

Estados que o protótipo não mostra e precisam existir:
- Pagamento recusado ou abandonado: volta ao passo 5 com mensagem curta e botão para tentar de novo (reaproveita o mesmo pagamento pendente).
- Piloto que já pagou e abre `/inscricao` de novo: vai direto para a tela de confirmado.
- Inscrições fechadas (temporada fora de `registration`): `/inscricao` explica e não deixa pagar.

## Arquitetura

### Dados (migração nova)

- Criar a temporada **UDK 2027 · 1º semestre** (`year` 2027, status `registration`), com as categorias `insanos` e `rapidos`, e os termos `regulation` e `image_authorization` publicados.
- Guardar a taxa na temporada (ex.: `seasons.registration_fee_cents = 40000`), não fixa no código.
- Trocar o índice `drivers_profile_id_ativo_idx` para único por `(profile_id, season_id)` entre não arquivados. Cada inscrição cria (ou reaproveita) a linha de `drivers` do piloto **na temporada 2027**, copiando os dados essenciais da linha de 2026 quando houver.
- `payments`: adicionar `provider` (`infinitepay`), `order_nsu` (único), `checkout_url`, `invoice_slug`, `transaction_nsu`, `capture_method` (`pix`/`credit_card`), `receipt_url`, `paid_amount_cents`, `paid_at`, `provider_payload jsonb`. Liberar `method` para `credit_card`.
- Uma inscrição `kind = 'season'` por piloto por temporada (índice único entre não canceladas).
- Dados do responsável legal do menor: nome completo, data de nascimento, CPF, e-mail, telefone, ligados à linha de `drivers` da temporada. A tabela atual `guardian_links` exige um perfil (conta) do responsável, então não serve sem conta; o construtor escolhe entre colunas em `drivers` ou tabela própria. Validação no servidor: piloto com menos de 18 anos sem os cinco campos não gera link de pagamento.
- Termos da temporada 2027 · 1º semestre: copiar o conteúdo publicado de `regulation` e `image_authorization` da temporada 2026 para a nova temporada, com status `published`. As migrações versionadas só mostram o termo `regulation` de 2026; se o banco de produção não tiver `image_authorization` publicado, isso **bloqueia o lançamento** e o construtor avisa o usuário antes de abrir as inscrições (não inventar texto jurídico).

Fluxo de status:
- `registrations`: `draft` → `payment_pending` (link criado) → `analysis` (pago; organização confirma categoria) → `approved`.
- `payments`: `pending` → `approved` (confirmado pelo `payment_check`) | `cancelled` / `rejected` / `refunded`.

### Servidor (rotas em `apps/plataforma/app/api`)

- `POST /api/inscricao/checkout` — exige sessão. Valida temporada aberta, dados essenciais, categoria e termos aceitos. Cria ou reaproveita a inscrição e **um único pagamento pendente** (idempotente). Chama `/links` com `order_nsu = payments.id`, item "Inscrição Ultras do Kart 2027 · 1º semestre" a 40000 centavos, `customer` (nome, e-mail, WhatsApp), `redirect_url = /inscricao/retorno`, `webhook_url = /api/infinitepay/webhook`. Salva `checkout_url` e devolve a URL. Se já existe link pendente, devolve o mesmo.
- `POST /api/infinitepay/webhook` — nunca confia no corpo: pega `order_nsu`, `transaction_nsu`, `slug` e confirma em `/payment_check`. Só com `paid` confirmado e valor = 40000: aprova pagamento e move a inscrição para `analysis`, em transação, idempotente. Responde 200 rápido; 400 se inválido.
- `GET /inscricao/retorno` — página de retorno: com os parâmetros da URL chama a mesma confirmação no servidor (cobre webhook atrasado) e mostra a tela de confirmado ou de erro.
- Variáveis na Vercel (somente servidor): `INFINITEPAY_API_KEY`, `INFINITEPAY_HANDLE=importcar10`. Nunca com prefixo `NEXT_PUBLIC_`.
- Lógica da InfinitePay isolada em `packages/payments` (hoje vazio): montar payload, chamar `/links`, chamar `/payment_check`, interpretar resposta. Testável sem rede.

### Painel da organização

- Módulos existentes `inscricoes` e `financeiro` passam a mostrar: status, forma de pagamento (Pix/cartão), valor pago, data, link do comprovante (`receipt_url`), protocolo.
- Organização confirma a categoria (`approved_category_id`) e aprova a inscrição como hoje.

### Credencial baixável

PNG gerado no servidor a partir dos dados da inscrição paga (marca oficial, nome de piloto, categoria, "1º semestre 2027", carimbo "INSCRIÇÃO PAGA"). Só para o dono da inscrição ou admin.

## Testes

- Unidade (`vitest`): cálculo de menor de idade e obrigatoriedade dos dados do responsável; montagem do payload `/links`; interpretação do `payment_check`; webhook com corpo falso não aprova nada; idempotência (dois webhooks, retorno + webhook, clique duplo no pagar).
- Banco (`supabase/tests`): piloto de 2026 consegue linha em 2027; RLS impede piloto de ver ou mudar pagamento de outro.
- Ponta a ponta manual em produção com um pagamento real pequeno ou o próprio R$ 400 de um organizador, antes de divulgar.

## Decisões tomadas na revisão (chamada minha, não do usuário)

- **Valor pago no cartão parcelado:** quem paga os juros do parcelamento é configurado no painel da InfinitePay, não no código. O sistema aprova quando o `payment_check` confirma pagamento e o valor pago é **pelo menos** 40000; guarda o valor pago real em `paid_amount_cents`.
- **2027 fora das páginas públicas até a virada:** linhas de `drivers` de 2027 nascem com `status = 'pending'` e `public_profile = false`; a organização as libera quando a temporada 2027 virar `active`. Nenhuma view pública muda agora.
- **Semestre na temporada:** a migração já adiciona `seasons.semester` (1 ou 2) e troca a unicidade para `(championship_id, year, semester)` entre não arquivadas; `UDK 2026` recebe `semester = 2`.
- **Slugs de categoria:** seguir o padrão de 2026 (`insanos`, `rapidos`).

## Decisões do construtor (marcadas como chamada minha)

- Nomes exatos de colunas, rotas e componentes.
- Como reaproveitar a linha de 2026 (copiar campos ou só pré-preencher o formulário).
- Biblioteca de animação: o protótipo usa CSS 3D + mola em JS puro, sem dependência; manter assim salvo motivo forte.
- Geração do PNG (ex.: `next/og`).
- Texto final dos avisos, dentro do tom de `PRODUCT.md`.
