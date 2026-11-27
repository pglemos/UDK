# Inscrição 2027 com pagamento InfinitePay — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Piloto se inscreve no 1º semestre de 2027 em `/inscricao`, paga R$ 400 pela InfinitePay e a inscrição vira paga sozinha, com credencial 3D e painel da organização atualizado.

**Architecture:** Migração cria a temporada 2027·1 e os campos de gateway; `@udk/payments` isola a API InfinitePay; rotas Next em `apps/plataforma/app/api/inscricao/*` e `app/api/infinitepay/webhook` fazem tudo no servidor com a chave de serviço; a confirmação é uma função SQL idempotente chamada só depois do `/payment_check`. O wizard em `/inscricao` porta o protótipo "Credencial 3D".

**Tech Stack:** Next.js 16.3 App Router, React 19, Supabase (Postgres + Auth + RLS, pgTAP), Vitest 4, TypeScript 6, Vercel. Sem dependências novas de animação (CSS 3D + mola em JS), `next/og` para o PNG.

**Spec:** `docs/superpowers/specs/2026-11-27-inscricao-2027-infinitepay-design.md`
**Protótipo visual aprovado:** `.superpowers/brainstorm/85525-1795803859/content/credencial-v2.html` (fora do git — copiar para `docs/superpowers/specs/assets/credencial-v2.html` na Task 6).

## Global Constraints

- Taxa: **40000 centavos** (R$ 400), lida de `seasons.registration_fee_cents`, nunca fixa em componente.
- Recebedor: `INFINITEPAY_HANDLE=importcar10`; chave em `INFINITEPAY_API_KEY` (a `inchk_…` enviada pelo usuário em 2026-11-27). Só servidor, nunca `NEXT_PUBLIC_*`, nunca no git, nunca em log.
- API: `POST https://api.checkout.infinitepay.io/links` (header `X-Api-Key`) e `POST https://api.checkout.infinitepay.io/payment_check`. Webhook sem assinatura → nada é aprovado sem `payment_check`.
- Confirmação válida: `success && paid && amount === 40000 && paid_amount >= 40000`.
- Nunca pedir número de kart. Kart é sorteado.
- Menor = menos de 18 anos completos na data da inscrição (fuso `America/Sao_Paulo`). Menor exige responsável: nome completo, data de nascimento, CPF, e-mail, telefone.
- Termos: regulamento e autorização de imagem da temporada 2026, copiados como versão da 2027·1.
- Sem limite de vagas.
- Slugs de categoria 2027: `insanos`, `rapidos`.
- Pilotos 2027 nascem `status='pending'`, `public_profile=false`.
- Visual: `DESIGN.md` (Archivo, azul/ciano, marca oficial), textos curtos pt-BR, `prefers-reduced-motion` desliga movimento, texto funcional ≥ 11px.
- Migração: testar com `begin; … rollback;` via API antes de `supabase db push --linked` (prática do projeto). Dados pessoais nunca em migração.

## Review Focus

1. Clique duplo em "Pagar", voltar e recarregar → um único `payments` pendente e o mesmo `checkout_url` (Task 4: `reuses pending payment and link`).
2. Webhook forjado ou `payment_check` com `paid:false`/valor diferente → nada muda no banco (Task 4: `webhook ignores body and rejects unpaid`; Task 2: `isConfirmedPayment` casos).
3. Webhook e página de retorno confirmando o mesmo pagamento, ou webhook repetido → uma transição só, resposta 200 nas duas (Task 1 pgTAP `confirm is idempotent`; Task 4 `confirm twice`).
4. Aniversário de 18 anos hoje → adulto; faz 18 amanhã → menor; data futura ou inválida → erro (Task 3: `isMinor boundaries`).
5. Piloto de 2026 com linha ativa → ganha linha 2027 sem tocar a de 2026 e sem aparecer nas páginas públicas (Task 1 pgTAP `returning driver gets 2027 row hidden`).

---

### Task 1: Migração da temporada 2027·1 e confirmação idempotente

**Files:**
- Create: `supabase/migrations/20261127120000_inscricao_2027_infinitepay.sql`
- Test: `supabase/tests/registration_2027.sql`

**Interfaces:**
- Produces (schema):
  - `seasons.semester smallint not null default 2 check (semester in (1,2))`, `seasons.registration_fee_cents integer` ; índice único `(championship_id, year, semester) where deleted_at is null` substitui `seasons_championship_id_year_ativo_idx`.
  - Temporada `name='UDK 2027 · 1º semestre'`, `year=2027`, `semester=1`, `status='draft'`, `registration_fee_cents=40000`; categorias `insanos`/`Ultras Insanos`, `rapidos`/`Ultras Rápidos` (cores iguais às de 2026).
  - Termos `regulation` e `image_authorization`: copiar o `published` mais recente de 2026 para a 2027·1, `version=1`, `status='published'`, título trocando "2026 — 2º semestre" por "2027 — 1º semestre". Se 2026 não tiver `image_authorization` publicado, a migração **não** inventa: `raise notice` e segue (Task 7 bloqueia o lançamento).
  - `drivers`: índice `drivers_profile_id_ativo_idx` vira único `(profile_id, season_id) where deleted_at is null`; colunas `guardian_full_name text, guardian_birth_date date, guardian_cpf text, guardian_email text, guardian_phone text`.
  - `payments`: `provider text`, `order_nsu text unique`, `checkout_url text`, `invoice_slug text`, `transaction_nsu text`, `capture_method text check (capture_method in ('pix','credit_card'))`, `receipt_url text`, `paid_amount_cents integer`, `paid_at timestamptz`, `provider_payload jsonb`.
  - `registrations`: índice único `(driver_id) where kind='season' and status <> 'cancelled' and deleted_at is null`.
  - `public.confirm_registration_payment(p_order_nsu text, p_transaction_nsu text, p_invoice_slug text, p_capture_method text, p_receipt_url text, p_paid_amount_cents integer, p_payload jsonb) returns text` — `security definer`, `set search_path = public`, `execute` só para `service_role`. Trava o pagamento (`for update`); se já `approved` devolve `'already_approved'`; se não existe devolve `'unknown_order'`; senão marca pagamento `approved` com os campos e `paid_at=now()`, inscrição `analysis`, devolve `'approved'`.

- [ ] **Step 1: Escrever o pgTAP `supabase/tests/registration_2027.sql`** (`begin; select plan(N); … rollback;`) com:
  - `season 2027 semester 1 exists` — `select is((select registration_fee_cents from seasons where year=2027 and semester=1), 40000, …)`.
  - `udk 2026 is semester 2`.
  - `2027 categories` — `results_eq` slugs `{insanos,rapidos}`.
  - `regulation copied` — existe `terms` `regulation` `published` na 2027·1.
  - `returning driver gets 2027 row hidden` — inserir perfil + driver 2026 ativo; inserir driver 2027 com mesmo `profile_id`, `status='pending'`, `public_profile=false` → `lives_ok`; `is_empty` em `select … from drivers` como `anon` filtrando 2027.
  - `second 2027 row for same profile fails` — `throws_ok` 23505.
  - `confirm approves once` — criar inscrição `payment_pending` + pagamento `pending` com `order_nsu`; chamar função → `'approved'`; inscrição `analysis`.
  - `confirm is idempotent` — segunda chamada → `'already_approved'`, `paid_at` inalterado.
  - `unknown order` → `'unknown_order'`.
  - `authenticated cannot execute confirm` — `throws_ok` 42501 com `set local role authenticated`.
  - `one season registration per driver` — segunda inscrição `season` não cancelada → `throws_ok` 23505.

- [ ] **Step 2: Rodar e ver falhar**
Run: `supabase test db` (local, `supabase start` antes)
Expected: FAIL em `registration_2027.sql` (temporada inexistente).

- [ ] **Step 3: Escrever a migração** conforme Interfaces. Atualizar `UDK 2026` para `semester=2` antes de criar o índice novo.

- [ ] **Step 4: Rodar tudo**
Run: `supabase db reset && supabase test db && supabase db lint --level warning`
Expected: todos os arquivos PASS, lint sem avisos novos.

- [ ] **Step 5: Commit**
```bash
git add supabase/migrations/20261127120000_inscricao_2027_infinitepay.sql supabase/tests/registration_2027.sql
git commit -m "feat(inscrição): temporada 2027·1, campos InfinitePay e confirmação idempotente"
```

---

### Task 2: Cliente InfinitePay em `@udk/payments`

**Files:**
- Create: `packages/payments/src/infinitepay.ts`, `packages/payments/src/infinitepay.test.ts`
- Modify: `packages/payments/src/index.ts` (reexportar tudo de `./infinitepay`)

**Interfaces:**
- Produces:
  - `type InfinitePayConfig = { apiKey: string; handle: string; fetch?: typeof fetch; baseUrl?: string }` (base padrão `https://api.checkout.infinitepay.io`)
  - `type CheckoutLinkInput = { orderNsu: string; priceCents: number; description: string; customer?: { name: string; email?: string; phoneNumber?: string }; redirectUrl: string; webhookUrl: string }`
  - `buildCheckoutLinkBody(handle: string, input: CheckoutLinkInput): Record<string, unknown>`
  - `createCheckoutLink(config, input): Promise<{ url: string }>`
  - `type PaymentCheckInput = { orderNsu: string; transactionNsu: string; slug: string }`
  - `type PaymentCheckResult = { success: boolean; paid: boolean; amount: number; paidAmount: number; installments: number; captureMethod: "pix" | "credit_card" | null }`
  - `checkPayment(config, input): Promise<PaymentCheckResult>`
  - `isConfirmedPayment(result: PaymentCheckResult, expectedCents: number): boolean`
  - `class InfinitePayError extends Error { status?: number }`

- [ ] **Step 1: Testes que falham** (fetch falso via `config.fetch`):
  - `buildCheckoutLinkBody` → `toEqual({ handle:"importcar10", order_nsu:"pay-1", items:[{quantity:1, price:40000, description:"Inscrição Ultras do Kart 2027 · 1º semestre"}], customer:{name:"Ana Souza", email:"a@x.com", phone_number:"+5531999990000"}, redirect_url:"https://www.ultrasdokart.com.br/inscricao/retorno", webhook_url:"https://www.ultrasdokart.com.br/api/infinitepay/webhook" })`; sem `customer` quando não informado.
  - `createCheckoutLink sends api key` — fetch chamado com `POST …/links`, header `X-Api-Key` = config.apiKey, `Content-Type: application/json`; devolve `{url}`.
  - `createCheckoutLink throws on 4xx` e `on missing url` → `InfinitePayError`; mensagem **não** contém a apiKey.
  - `checkPayment maps fields` — resposta `{success:true,paid:true,amount:40000,paid_amount:41200,installments:6,capture_method:"credit_card"}` → `paidAmount:41200`, `captureMethod:"credit_card"`; corpo enviado `{handle, order_nsu, transaction_nsu, slug}`.
  - `isConfirmedPayment` — true para `(40000, 40000)` e `(40000, 41200)`; false para `paid:false`, `success:false`, `amount:100`, `paidAmount:39999`.

- [ ] **Step 2:** Run `pnpm --filter @udk/payments test` → FAIL (módulo inexistente).
- [ ] **Step 3:** Implementar. Timeout de 10 s por chamada (`AbortSignal.timeout(10000)`).
- [ ] **Step 4:** Run `pnpm --filter @udk/payments test && pnpm --filter @udk/payments typecheck` → PASS.
- [ ] **Step 5:** Adicionar `"@udk/payments": "workspace:*"` em `apps/plataforma/package.json`, `pnpm install`, commit:
```bash
git add packages/payments apps/plataforma/package.json pnpm-lock.yaml
git commit -m "feat(payments): cliente do checkout InfinitePay"
```

---

### Task 3: Regras da inscrição (validação pura)

**Files:**
- Create: `apps/plataforma/lib/registration/rules.ts`, `apps/plataforma/lib/registration/rules.test.ts`

**Interfaces:**
- Produces:
  - `type GuardianData = { fullName: string; birthDate: string; cpf: string; email: string; phone: string }`
  - `type RegistrationInput = { fullName: string; sportName: string; cpf: string; whatsapp: string; birthDate: string; emergencyName: string; emergencyPhone: string; guardian?: GuardianData; categorySlug: "insanos" | "rapidos"; acceptedTermIds: string[] }`
  - `type ValidRegistration = RegistrationInput & { cpf: string /* só dígitos */; whatsapp: string /* +55… */; emergencyPhone: string; minor: boolean }`
  - `isMinor(birthDate: string, today: Date): boolean`
  - `isValidCpf(value: string): boolean` (dígitos verificadores; rejeita sequências iguais)
  - `normalizeBrPhone(value: string): string | null` (10 ou 11 dígitos, com ou sem 55 → `+55…`)
  - `validateRegistration(input: unknown, today: Date, requiredTermIds: string[]): { ok: true; data: ValidRegistration } | { ok: false; errors: Partial<Record<string, string>> }`
  - Mensagens (cópia exata): `"Coloque nome e sobrenome."`, `"CPF inválido."`, `"WhatsApp com DDD, só números."`, `"Data de nascimento inválida."`, `"Preencha os dados do responsável."`, `"Escolha a categoria."`, `"Aceite o regulamento e a autorização de imagem."`

- [ ] **Step 1: Testes que falham:**
  - `isMinor boundaries` (today `2027-01-10T12:00:00-03:00`): `"2009-01-10"` → false; `"2009-01-11"` → true; `"2008-02-29"` em `2026-02-28` → true, em `2026-03-01` → false.
  - `rejects future or malformed birth date` → erro `birthDate`.
  - `isValidCpf` — `"529.982.247-25"` true, `"111.111.111-11"` false, `"529.982.247-24"` false.
  - `normalizeBrPhone` — `"(31) 99999-0000"` → `"+5531999990000"`; `"5531999990000"` → mesmo; `"9999"` → null.
  - `minor without guardian fails` → `errors.guardian === "Preencha os dados do responsável."`; com responsável completo e CPF válido → ok, `data.minor === true`.
  - `adult ignores guardian` → ok com `guardian` undefined, `minor:false`.
  - `requires all required terms` → faltando um id → erro `terms`.
  - `single-word name fails`.

- [ ] **Step 2:** Run `pnpm --filter @udk/plataforma test -- lib/registration/rules.test.ts` → FAIL.
- [ ] **Step 3:** Implementar (sem dependências; datas por componentes `YYYY-MM-DD` no fuso `America/Sao_Paulo` via `Intl.DateTimeFormat`).
- [ ] **Step 4:** Mesmo comando → PASS.
- [ ] **Step 5:** `git commit -m "feat(inscrição): regras de validação e menor de idade"`

---

### Task 4: Rotas de servidor (estado, checkout, confirmação, webhook)

**Files:**
- Create: `apps/plataforma/lib/registration/server.ts` (lógica com dependências injetáveis)
- Create: `apps/plataforma/lib/registration/server.test.ts`
- Create: `apps/plataforma/app/api/inscricao/estado/route.ts` (GET)
- Create: `apps/plataforma/app/api/inscricao/checkout/route.ts` (POST)
- Create: `apps/plataforma/app/api/inscricao/confirmar/route.ts` (POST)
- Create: `apps/plataforma/app/api/infinitepay/webhook/route.ts` (POST)

**Interfaces:**
- Consumes: Task 1 schema e `confirm_registration_payment`; Task 2 `createCheckoutLink`, `checkPayment`, `isConfirmedPayment`; Task 3 `validateRegistration`.
- Produces:
  - `adminClient(): SupabaseClient | null` e `requireUser(request, admin): Promise<User | Response>` (Bearer, mesmo padrão de `app/api/painel/acessos/route.ts`; respostas `Cache-Control: no-store`).
  - `type RegistrationState = { season: { id: string; name: string; open: boolean; feeCents: number } | null; terms: { id: string; kind: "regulation" | "image_authorization"; title: string; content: string }[]; prefill: Partial<RegistrationInput>; registration: { protocol: string; status: string; categorySlug: string | null; paymentStatus: string | null; checkoutUrl: string | null; receiptUrl: string | null } | null }`
  - `getRegistrationState(admin, user): Promise<RegistrationState>` — temporada `year=2027, semester=1`; `open = status === 'registration'` **ou** usuário admin (teste antes do lançamento); prefill da linha `drivers` mais recente do perfil (qualquer temporada).
  - `startCheckout(deps, user, body, origin): Promise<{ url: string } | { errors: Record<string,string> } | { closed: true }>` — valida; faz upsert da linha `drivers` 2027·1 (slug = slug da linha 2026 se houver, senão slugify do nome esportivo com sufixo se colidir); grava `term_acceptances` (IP de `x-forwarded-for`, user-agent); cria/reusa inscrição `kind='season'` com `amount_cents=fee`, `requested_category_id`; cria/reusa **um** pagamento `pending` (`provider='infinitepay'`, `order_nsu = payments.id`); se já tem `checkout_url` devolve ele; senão chama `createCheckoutLink` com descrição `"Inscrição Ultras do Kart 2027 · 1º semestre"`, `customer` do piloto (adulto) ou do responsável (menor), `redirectUrl = ${origin}/inscricao/retorno`, `webhookUrl = ${origin}/api/infinitepay/webhook`; salva `checkout_url`; inscrição `payment_pending`.
  - `confirmPayment(deps, { orderNsu, transactionNsu, slug, receiptUrl? }): Promise<"approved" | "already_approved" | "not_paid" | "unknown_order">` — chama `checkPayment`; se `!isConfirmedPayment(result, fee)` → `"not_paid"` sem escrever; senão RPC `confirm_registration_payment` com `paid_amount_cents = result.paidAmount`, `capture_method`, `receipt_url`, `provider_payload` = resultado.
  - Rotas: `estado` GET (auth) → `RegistrationState`; `checkout` POST (auth) → 200 `{url}` | 422 `{errors}` | 409 `{closed:true}`; `confirmar` POST (sem auth, corpo `{order_nsu, transaction_nsu, slug, receipt_url?}`) → 200 `{status}`; `webhook` POST → lê **só** `order_nsu`, `transaction_nsu`, `invoice_slug` do corpo, chama `confirmPayment`, responde 200 para `approved|already_approved|not_paid`, 400 para corpo inválido ou `unknown_order`. Todas `export const dynamic = "force-dynamic"`.
  - `origin`: `process.env.NEXT_PUBLIC_SITE_URL ?? new URL(request.url).origin`.

- [ ] **Step 1: Testes que falham** em `server.test.ts` com Supabase e fetch falsos (objeto em memória com `from().select/insert/update/upsert`, `rpc`):
  - `closed season returns closed` (status `draft`, não admin).
  - `admin can checkout while draft`.
  - `invalid body returns errors` (sem chamar InfinitePay).
  - `creates payment, link and payment_pending` — `createCheckoutLink` chamado uma vez com `priceCents:40000`.
  - `reuses pending payment and link` — segunda chamada não chama `createCheckoutLink`, mesmo `url`, um pagamento.
  - `minor uses guardian as customer`.
  - `returning 2026 driver keeps slug and gets new 2027 row`.
  - `webhook ignores body and rejects unpaid` — corpo diz pago, `payment_check` `paid:false` → `"not_paid"`, `rpc` não chamado.
  - `confirm twice` — primeira `"approved"`, segunda `"already_approved"` (RPC falso respeita estado).
  - `amount mismatch is not paid` — `amount:100`.
  - Rotas: `webhook returns 400 on missing fields`; `checkout requires session` → 401.

- [ ] **Step 2:** Run `pnpm --filter @udk/plataforma test -- lib/registration/server.test.ts` → FAIL.
- [ ] **Step 3:** Implementar `server.ts` e as quatro rotas (rotas finas: montam deps reais e chamam `server.ts`). Nunca logar corpo do webhook inteiro nem a chave.
- [ ] **Step 4:** Mesmo comando + `pnpm --filter @udk/plataforma typecheck` → PASS.
- [ ] **Step 5:** `git commit -m "feat(inscrição): rotas de checkout, confirmação e webhook InfinitePay"`

---

### Task 5: Login que volta para a inscrição

**Files:**
- Modify: `apps/plataforma/lib/auth-mode.ts`, `apps/plataforma/lib/auth-mode.test.ts`
- Modify: `apps/plataforma/components/auth-screen.tsx:56,134,139,149`

**Interfaces:**
- Produces: `safeNextPath(value: string | null): string | null` (aceita só caminhos que começam com `/` e não com `//` nem contêm `://`); `registrationDestination(hasSession)` passa a devolver `"/inscricao"` com sessão e `"/login?cadastro=1&proximo=/inscricao"` sem.

- [ ] **Step 1:** Atualizar teste existente: `registrationDestination(true) === "/inscricao"`, `(false) === "/login?cadastro=1&proximo=/inscricao"`; novos: `safeNextPath("/inscricao") === "/inscricao"`, `safeNextPath("//evil.com")`, `("https://evil.com")`, `(null)` → `null`.
- [ ] **Step 2:** Run `pnpm --filter @udk/plataforma test -- lib/auth-mode.test.ts` → FAIL.
- [ ] **Step 3:** Implementar; em `auth-screen.tsx` trocar os destinos `"/painel"` por `safeNextPath(searchParams.get("proximo")) ?? "/painel"` (inclusive `emailRedirectTo`, preservando `?proximo=`).
- [ ] **Step 4:** Mesmo comando → PASS.
- [ ] **Step 5:** `git commit -m "feat(auth): login e cadastro voltam para a inscrição"`

---

### Task 6: Wizard "Credencial 3D" em `/inscricao` e página de retorno

**Files:**
- Create: `docs/superpowers/specs/assets/credencial-v2.html` (cópia do protótipo)
- Create: `apps/plataforma/components/registration/registration-wizard.tsx` (estado e passos)
- Create: `apps/plataforma/components/registration/credential-3d.tsx` (credencial, mola, odômetro do ano, letras, carimbo, partículas)
- Create: `apps/plataforma/components/registration/use-spring-tilt.ts`
- Create: `apps/plataforma/components/registration/registration.css`
- Create: `apps/plataforma/components/registration/registration-wizard.test.tsx`
- Create: `apps/plataforma/app/inscricao/retorno/page.tsx`
- Modify: `apps/plataforma/app/inscricao/page.tsx` (usa o wizard no lugar de `RegistrationEntry`)
- Delete: `apps/plataforma/components/registration-entry.tsx` (após o wizard substituir; ajustar testes que o importam)

**Interfaces:**
- Consumes: `GET /api/inscricao/estado`, `POST /api/inscricao/checkout`, `POST /api/inscricao/confirmar` (Task 4); `validateRegistration` (Task 3) no cliente para erros imediatos; `registrationDestination` (Task 5).
- Produces: `<RegistrationWizard />` sem props; `<Credential3D name category paid sweep />` com `name: string`, `category: "Ultras Insanos" | "Ultras Rápidos" | null`, `paid: boolean`, `sweep: boolean` (varredura de espera).

Comportamento (fiel ao protótipo, que é a referência de movimento e layout):
- Sem sessão: escolha de categoria + botão "Entrar para continuar" → `registrationDestination(false)` com `&categoria=`.
- Com sessão: passos **Seus dados → Categoria → Termos → Pagamento → Confirmado**; barra de 4 segmentos; contador "Passo N de 4".
- Seus dados: campos da Task 3; quando `isMinor`, bloco "Responsável legal" aparece com entrada em cascata. Texto do passo: título "Como você aparece no grid?", subtítulo "Seu nome vai para a sua credencial do semestre. O kart de cada corrida é sorteado no dia."
- Termos: dois aceites com o texto em painel rolável (conteúdo vindo de `estado.terms`).
- Pagamento: resumo (Campeonato "Ultras do Kart 2027 · 1º sem.", Categoria, Total "R$ 400"), aviso "Pagamento pela InfinitePay. Pix ou cartão. Confirmação automática.", botão "Pagar R$ 400" → estado de carregamento "Abrindo pagamento seguro…" → `window.location.assign(url)`.
- Já pago (`registration.paymentStatus === 'approved'`): abre direto em Confirmado.
- Confirmado: título "Você está no grid.", subtítulo "Inscrição paga. A organização confirma sua categoria pelo painel.", botões "Baixar credencial" (Task 7 rota) e "Ir para o painel".
- Inscrições fechadas: mensagem "As inscrições do 1º semestre de 2027 ainda não abriram." sem formulário.
- `/inscricao/retorno`: lê `order_nsu, transaction_nsu, slug, receipt_url` da URL, chama `confirmar`, mostra varredura "Confirmando com a InfinitePay…" e depois Confirmado (com celebração) ou "Ainda não recebemos a confirmação do pagamento." + "Tentar de novo" (volta ao passo Pagamento, reaproveitando o link).
- Credencial: ano rola 2026→2027 na entrada, sem número de kart; carimbo "INSCRIÇÃO PAGA / R$ 400 · 2027.1"; partículas em `<canvas>`; tudo desligado com `prefers-reduced-motion`.

- [ ] **Step 1: Testes que falham** (o workspace não tem `@testing-library`; não adicionar). Extrair a lógica para `apps/plataforma/components/registration/wizard-logic.ts` — `initialStep(state: RegistrationState | null, hasSession: boolean): "entrada" | "fechado" | "dados" | "confirmado"` e `submitCheckout(body, token, fetchImpl): Promise<{ url: string } | { errors: Record<string,string> } | { closed: true }>` — e testar: `initialStep` devolve `"confirmado"` com `paymentStatus:'approved'`, `"fechado"` com `season.open:false`, `"entrada"` sem sessão; `submitCheckout` faz `POST /api/inscricao/checkout` com `Authorization: Bearer` e devolve `{url}`. Com `react-dom/server` `renderToString`: `closed season shows message` (texto exato acima) e `no kart number field` (HTML não contém "número do kart" nem "Número do kart").
- [ ] **Step 2:** Run `pnpm --filter @udk/plataforma test -- components/registration` → FAIL.
- [ ] **Step 3:** Implementar portando o protótipo para componentes; CSS escopado em `.udk-reg`; tokens de `DESIGN.md`.
- [ ] **Step 4:** Run testes + `pnpm --filter @udk/plataforma typecheck && pnpm --filter @udk/plataforma lint` → PASS.
- [ ] **Step 5: Verificar no navegador** — `preview_start` do dev server (porta 3001), percorrer o fluxo com usuário de teste local, celular (375px) e desktop, e com `prefers-reduced-motion`; screenshot de cada passo. Sem erros no console.
- [ ] **Step 6:** `git commit -m "feat(inscrição): wizard Credencial 3D e página de retorno"`

---

### Task 7: Credencial PNG e painel da organização

**Files:**
- Create: `apps/plataforma/app/api/inscricao/credencial/route.tsx` (GET, `next/og` `ImageResponse`, 1080×1350)
- Create: `apps/plataforma/app/api/inscricao/credencial/route.test.ts`
- Modify: `apps/plataforma/lib/module-config.ts` (módulos `inscricoes`, `financeiro`, `pilotos`)
- Modify: `apps/plataforma/lib/module-descriptions.ts`

**Interfaces:**
- Consumes: `requireUser`, `adminClient` (Task 4).
- Produces: `GET /api/inscricao/credencial` (Bearer) → PNG da inscrição 2027·1 paga do usuário; 404 se não paga. O wizard baixa via `fetch` com header e `URL.createObjectURL`, nome `credencial-udk-2027-1.png`.

- [ ] **Step 1: Testes que falham:** `401 without session`, `404 when not paid`, `200 image/png when paid`.
- [ ] **Step 2:** Run `pnpm --filter @udk/plataforma test -- app/api/inscricao/credencial` → FAIL.
- [ ] **Step 3:** Implementar o PNG (marca `public/brand/udk-wordmark-white.svg`, nome de piloto, categoria, "1º SEMESTRE 2027", carimbo). No painel: `financeiro` ganha colunas/campos somente leitura `capture_method` (Pix/Cartão), `paid_amount_cents` (moeda), `paid_at`, `receipt_url` (link), `order_nsu`; descrição vira "Pagamentos de inscrição: Pix e cartão pela InfinitePay, com comprovante."; `inscricoes` mantém fluxo e mostra a situação nova; `pilotos` mostra os cinco campos do responsável. Usar os `kind` de campo que `module-config.ts` já suporta; não criar tipo novo sem necessidade.
- [ ] **Step 4:** Run `pnpm --filter @udk/plataforma test && pnpm --filter @udk/plataforma typecheck` → PASS (inclui `module-config.test.ts`).
- [ ] **Step 5:** `git commit -m "feat(inscrição): credencial baixável e pagamentos InfinitePay no painel"`

---

### Task 8: Produção, teste real e abertura

**Files:** nenhum de código novo (só uma migração de abertura no Step 6).

- [ ] **Step 1: Checar termos em produção** — consultar `terms` da temporada 2026 (`kind in ('regulation','image_authorization')`, `status='published'`). Se faltar `image_authorization`: **parar e avisar o usuário** (bloqueia o lançamento; não inventar texto).
- [ ] **Step 2: Testar a migração em produção com rollback** — rodar o SQL da Task 1 dentro de `begin; … rollback;` via API do Supabase. Expected: sem erro.
- [ ] **Step 3: Aplicar** — `supabase db push --linked`. Expected: migração aplicada.
- [ ] **Step 4: Variáveis na Vercel** (Production e Preview, tipo sensível): `INFINITEPAY_API_KEY` = a chave do usuário, `INFINITEPAY_HANDLE=importcar10`. Conferir com `vercel env ls` que nenhuma começa com `NEXT_PUBLIC_`.
- [ ] **Step 5: Deploy e teste ponta a ponta** — push para `main` (deploy automático). Com conta de administrador (temporada ainda `draft`): fazer uma inscrição e **pedir ao usuário** que pague a taxa real (o assistente não paga). Conferir: webhook recebido (logs Vercel), `payments.approved` com `receipt_url`, inscrição `analysis`, tela Confirmado, PNG baixa, painel mostra Pix/cartão. Depois o usuário decide se estorna pela InfinitePay.
- [ ] **Step 6: Abrir inscrições** — com o "pode abrir" do usuário: migração `supabase/migrations/<timestamp>_open_2027_1_registration.sql` (`update seasons set status='registration' where year=2027 and semester=1`), testar com rollback, `db push`, commit.
- [ ] **Step 7: Conferir** `/inscricao` deslogado e logado em produção (celular e desktop).
