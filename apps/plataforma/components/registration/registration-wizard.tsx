"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { registrationDestination } from "../../lib/auth-mode";
import { isMinor, validateRegistration } from "../../lib/registration/rules";
import type { RegistrationState } from "../../lib/registration/server";
import { supabase } from "../../lib/supabase";
import { Credential3D, type CredentialCategory } from "./credential-3d";
import { formatBrl, initialStep, submitCheckout } from "./wizard-logic";
import "./registration.css";

type Slug = "insanos" | "rapidos";
type Step = "entrada" | "fechado" | "dados" | "categoria" | "termos" | "pagamento" | "confirmado";

const FLOW: Step[] = ["dados", "categoria", "termos", "pagamento", "confirmado"];
const CATEGORIES: { slug: Slug; label: "Ultras Insanos" | "Ultras Rápidos"; description: string }[] = [
  { slug: "insanos", label: "Ultras Insanos", description: "Para pilotos que estão começando no campeonato." },
  { slug: "rapidos", label: "Ultras Rápidos", description: "Para pilotos com experiência e desempenho consolidado." },
];

type Form = {
  fullName: string;
  sportName: string;
  cpf: string;
  whatsapp: string;
  birthDate: string;
  emergencyName: string;
  emergencyPhone: string;
  guardian: { fullName: string; birthDate: string; cpf: string; email: string; phone: string };
  categorySlug: Slug | "";
  acceptedTermIds: string[];
};

const EMPTY_FORM: Form = {
  fullName: "",
  sportName: "",
  cpf: "",
  whatsapp: "",
  birthDate: "",
  emergencyName: "",
  emergencyPhone: "",
  guardian: { fullName: "", birthDate: "", cpf: "", email: "", phone: "" },
  categorySlug: "",
  acceptedTermIds: [],
};

type TextKey = "fullName" | "sportName" | "cpf" | "whatsapp" | "birthDate" | "emergencyName" | "emergencyPhone";

type Session = {
  phase: "loading" | "ready" | "error";
  hasSession: boolean;
  token: string | null;
  state: RegistrationState | null;
};

function asSlug(value: unknown): Slug | "" {
  return value === "insanos" || value === "rapidos" ? value : "";
}

function categoryName(slug: Slug | ""): CredentialCategory {
  return CATEGORIES.find((c) => c.slug === slug)?.label ?? null;
}

function formFrom(state: RegistrationState): Form {
  const p = state.prefill;
  return {
    ...EMPTY_FORM,
    fullName: p.fullName ?? "",
    sportName: p.sportName ?? "",
    cpf: p.cpf ?? "",
    whatsapp: p.whatsapp ?? "",
    birthDate: p.birthDate ?? "",
    emergencyName: p.emergencyName ?? "",
    emergencyPhone: p.emergencyPhone ?? "",
    guardian: { ...EMPTY_FORM.guardian, ...p.guardian },
    categorySlug: asSlug(state.registration?.categorySlug ?? p.categorySlug),
  };
}

/** Erros dos dados pessoais (sem categoria e termos, que são passos seguintes). */
function dataErrors(form: Form, today: Date): Partial<Record<string, string>> {
  const result = validateRegistration(form, today, []);
  if (result.ok) return {};
  return Object.fromEntries(Object.entries(result.errors).filter(([key]) => key !== "categorySlug" && key !== "terms"));
}

/** Carrega sessão e estado da inscrição. Sem sessão, `hasSession` é falso e o estado fica nulo. */
function useRegistrationSession(): { session: Session; reload: () => Promise<void> } {
  const [session, setSession] = useState<Session>({ phase: "loading", hasSession: false, token: null, state: null });

  const load = useCallback(async () => {
    const client = supabase();
    const token = client ? ((await client.auth.getSession()).data.session?.access_token ?? null) : null;
    if (!token) {
      setSession({ phase: "ready", hasSession: false, token: null, state: null });
      return;
    }
    try {
      const response = await fetch("/api/inscricao/estado", { headers: { authorization: `Bearer ${token}` } });
      if (!response.ok) throw new Error(`estado ${response.status}`);
      const state = (await response.json()) as RegistrationState;
      setSession({ phase: "ready", hasSession: true, token, state });
    } catch {
      setSession({ phase: "error", hasSession: true, token, state: null });
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return { session, reload: load };
}

export function RegistrationWizard() {
  const { session, reload } = useRegistrationSession();
  const [today] = useState(() => new Date());
  const [step, setStep] = useState<Step | null>(null);
  const [form, setForm] = useState<Form>(EMPTY_FORM);
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [entryCategory, setEntryCategory] = useState<Slug | "">("");
  const [paying, setPaying] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  // Primeira carga: escolhe o passo inicial e preenche com o que já sabemos.
  useEffect(() => {
    if (session.phase !== "ready" || step !== null) return;
    if (session.state) setForm(formFrom(session.state));
    setStep(initialStep(session.state, session.hasSession));
  }, [session, step]);

  const state = session.state;
  const errors = dataErrors(form, today);
  const dataValid = Object.keys(errors).length === 0;
  const minor = isMinor(form.birthDate, today);
  const paid = state?.registration?.paymentStatus === "approved";
  const feeCents = state?.season?.feeCents ?? 0;
  const terms = state?.terms ?? [];
  const regulation = terms.find((t) => t.kind === "regulation");
  const imageTerm = terms.find((t) => t.kind === "image_authorization");
  const termsReady = Boolean(regulation && imageTerm) && terms.every((t) => form.acceptedTermIds.includes(t.id));
  const shownError = (key: string) => (touched[key] ? errors[key] : undefined);

  const setText = (key: TextKey, value: string) => setForm((f) => ({ ...f, [key]: value }));
  const setCategory = (slug: Slug) => setForm((f) => ({ ...f, categorySlug: slug }));
  const setGuardian = (key: keyof Form["guardian"], value: string) =>
    setForm((f) => ({ ...f, guardian: { ...f.guardian, [key]: value } }));
  const touch = (key: string) => setTouched((t) => ({ ...t, [key]: true }));
  const go = (next: Step) => {
    setMessage(null);
    setStep(next);
  };
  const toggleTerm = (id: string) =>
    setForm((f) => ({
      ...f,
      acceptedTermIds: f.acceptedTermIds.includes(id)
        ? f.acceptedTermIds.filter((x) => x !== id)
        : [...f.acceptedTermIds, id],
    }));

  async function pay() {
    if (!session.token) return;
    setPaying(true);
    setMessage(null);
    const outcome = await submitCheckout(form, session.token);
    if ("url" in outcome) {
      window.location.assign(outcome.url);
      return;
    }
    setPaying(false);
    if ("alreadyPaid" in outcome) {
      await reload();
      go("confirmado");
    } else if ("closed" in outcome) {
      go("fechado");
    } else if ("errors" in outcome) {
      const keys = Object.keys(outcome.errors);
      setTouched(Object.fromEntries(keys.map((k) => [k, true])));
      go(keys.includes("terms") ? "termos" : keys.includes("categorySlug") ? "categoria" : "dados");
      setMessage(Object.values(outcome.errors).join(" "));
    } else {
      setMessage(outcome.error);
    }
  }

  const stepIndex = step ? FLOW.indexOf(step) : -1;
  const paneClass = (n: number) =>
    `udk-reg-pane${stepIndex === n ? " on" : ""}${stepIndex > n ? " gone" : ""}`;
  const cardCategory = categoryName(step === "entrada" ? entryCategory : form.categorySlug);

  const credential = (
    <Credential3D
      name={form.sportName.trim()}
      category={cardCategory}
      paid={paid}
      sweep={false}
      stampLabel={`${formatBrl(feeCents)} · 2027.1`}
    />
  );

  if (session.phase === "error") {
    return (
      <Layout credential={credential}>
        <div className="udk-reg-standalone">
          <h2 className="udk-reg-title">Não foi possível carregar sua inscrição.</h2>
          <p className="udk-reg-sub">Tente de novo em instantes.</p>
          <div className="udk-reg-foot">
            <button className="udk-reg-btn" type="button" onClick={() => void reload()}>
              Tentar de novo
            </button>
          </div>
        </div>
      </Layout>
    );
  }

  if (session.phase === "loading" || step === null) {
    return (
      <Layout credential={credential}>
        <div className="udk-reg-standalone">
          <p className="udk-reg-sub">Carregando sua inscrição…</p>
        </div>
      </Layout>
    );
  }

  if (step === "entrada") {
    const destination = `${registrationDestination(false)}&categoria=${entryCategory}`;
    return (
      <Layout credential={credential}>
        <div className="udk-reg-standalone">
          <h2 className="udk-reg-title">Em qual categoria você vai correr?</h2>
          <p className="udk-reg-sub">A organização confirma a categoria conforme o regulamento.</p>
          <CategoryOptions value={entryCategory} onSelect={setEntryCategory} />
          <div className="udk-reg-foot">
            {entryCategory ? (
              <Link className="udk-reg-btn" href={destination}>
                Entrar para continuar
              </Link>
            ) : (
              <button className="udk-reg-btn" type="button" disabled>
                Entrar para continuar
              </button>
            )}
          </div>
        </div>
      </Layout>
    );
  }

  if (step === "fechado") {
    return (
      <Layout credential={credential}>
        <ClosedNotice />
      </Layout>
    );
  }

  return (
    <Layout credential={credential}>
      <div className="udk-reg-bar" aria-hidden="true">
        {[0, 1, 2, 3].map((n) => (
          <i key={n} className={stepIndex > n || stepIndex === 4 ? "f" : undefined} />
        ))}
      </div>
      <div className="udk-reg-count" aria-live="polite">
        {stepIndex < 4 ? `Passo ${stepIndex + 1} de 4` : "Inscrição concluída"}
      </div>
      <div className="udk-reg-panes">
        <div className={paneClass(0)} inert={stepIndex !== 0}>
          <h2 className="udk-reg-title">Como você aparece no grid?</h2>
          <p className="udk-reg-sub">
            Seu nome vai para a sua credencial do semestre. O kart de cada corrida é sorteado no dia.
          </p>
          <DataFields
            form={form}
            minor={minor}
            shownError={shownError}
            onText={setText}
            onGuardian={setGuardian}
            onTouch={touch}
          />
          <div className="udk-reg-foot">
            <button className="udk-reg-btn" type="button" disabled={!dataValid} onClick={() => go("categoria")}>
              Continuar
            </button>
          </div>
        </div>

        <div className={paneClass(1)} inert={stepIndex !== 1}>
          <h2 className="udk-reg-title">Em qual categoria você vai correr?</h2>
          <p className="udk-reg-sub">A organização confirma a categoria conforme o regulamento.</p>
          <CategoryOptions value={form.categorySlug} onSelect={setCategory} />
          <div className="udk-reg-foot">
            <button className="udk-reg-btn ghost" type="button" onClick={() => go("dados")}>
              Voltar
            </button>
            <button
              className="udk-reg-btn"
              type="button"
              disabled={!form.categorySlug}
              onClick={() => go("termos")}
            >
              Continuar
            </button>
          </div>
        </div>

        <div className={paneClass(2)} inert={stepIndex !== 2}>
          <h2 className="udk-reg-title">Regulamento</h2>
          <p className="udk-reg-sub">
            Leia antes de pagar. Cada corrida é paga direto ao kartódromo, na locação do kart.
          </p>
          <div className="udk-reg-terms-panel" tabIndex={0} aria-label="Textos do regulamento e da autorização de imagem">
            {terms.length === 0 && <p>Textos indisponíveis no momento.</p>}
            {terms.map((term) => (
              <div key={term.id}>
                <h3>{term.title}</h3>
                <p>{term.content}</p>
              </div>
            ))}
          </div>
          <TermCheck
            term={regulation}
            checked={regulation ? form.acceptedTermIds.includes(regulation.id) : false}
            onToggle={toggleTerm}
            label="Li e aceito o regulamento esportivo UDK do 1º semestre de 2027."
          />
          <TermCheck
            term={imageTerm}
            checked={imageTerm ? form.acceptedTermIds.includes(imageTerm.id) : false}
            onToggle={toggleTerm}
            label="Autorizo o uso da minha imagem conforme o termo."
          />
          <div className="udk-reg-foot">
            <button className="udk-reg-btn ghost" type="button" onClick={() => go("categoria")}>
              Voltar
            </button>
            <button className="udk-reg-btn" type="button" disabled={!termsReady} onClick={() => go("pagamento")}>
              Ir para o pagamento
            </button>
          </div>
        </div>

        <div className={paneClass(3)} inert={stepIndex !== 3}>
          <h2 className="udk-reg-title">Pagamento da inscrição</h2>
          <p className="udk-reg-sub">Taxa única do semestre. As corridas são pagas ao kartódromo.</p>
          <div className="udk-reg-sum">
            <div>
              <span>Campeonato</span>
              <b>Ultras do Kart 2027 · 1º sem.</b>
            </div>
            <div>
              <span>Categoria</span>
              <b>{cardCategory ?? "—"}</b>
            </div>
            <div className="tot">
              <span>Total</span>
              <b>{formatBrl(feeCents)}</b>
            </div>
          </div>
          <p className="udk-reg-safe">Pagamento pela InfinitePay. Pix ou cartão. Confirmação automática.</p>
          {message && (
            <p className="udk-reg-error" role="alert">
              {message}
            </p>
          )}
          <div className="udk-reg-foot">
            <button className="udk-reg-btn ghost" type="button" disabled={paying} onClick={() => go("termos")}>
              Voltar
            </button>
            <button
              className={`udk-reg-btn${paying ? " loading" : ""}`}
              type="button"
              disabled={paying}
              onClick={() => void pay()}
            >
              {paying ? "Abrindo pagamento seguro…" : `Pagar ${formatBrl(feeCents)}`}
            </button>
          </div>
        </div>

        <div className={paneClass(4)} inert={stepIndex !== 4}>
          <ConfirmedPane token={session.token} />
        </div>
      </div>
    </Layout>
  );
}

/** Página de retorno da InfinitePay: confere o pagamento e mostra a confirmação. */
export function RegistrationReturn() {
  const { session } = useRegistrationSession();
  const [outcome, setOutcome] = useState<"checking" | "paid" | "pending">("checking");

  useEffect(() => {
    const query = new URLSearchParams(window.location.search);
    const body = {
      order_nsu: query.get("order_nsu"),
      transaction_nsu: query.get("transaction_nsu"),
      slug: query.get("slug"),
      receipt_url: query.get("receipt_url"),
    };
    if (!body.order_nsu || !body.transaction_nsu || !body.slug) {
      setOutcome("pending");
      return;
    }
    fetch("/api/inscricao/confirmar", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    })
      .then((response) => (response.ok ? response.json() : null))
      .then((data: { status?: string } | null) =>
        setOutcome(data?.status === "approved" || data?.status === "already_approved" ? "paid" : "pending"),
      )
      .catch(() => setOutcome("pending"));
  }, []);

  const state = session.state;
  const name = state?.prefill.sportName?.trim() ?? "";
  const category = categoryName(asSlug(state?.registration?.categorySlug ?? state?.prefill.categorySlug));
  const feeCents = state?.season?.feeCents ?? 0;

  return (
    <Layout
      credential={
        <Credential3D
          name={name}
          category={category}
          paid={outcome === "paid"}
          sweep={outcome === "checking"}
          stampLabel={`${formatBrl(feeCents)} · 2027.1`}
        />
      }
    >
      {outcome === "checking" && (
        <div className="udk-reg-standalone">
          <h2 className="udk-reg-title">Confirmando com a InfinitePay…</h2>
          <p className="udk-reg-sub">Isso leva alguns segundos. Não feche esta página.</p>
        </div>
      )}
      {outcome === "paid" && (
        <div className="udk-reg-standalone">
          <ConfirmedPane token={session.token} />
        </div>
      )}
      {outcome === "pending" && (
        <div className="udk-reg-standalone">
          <h2 className="udk-reg-title">Ainda não recebemos a confirmação do pagamento.</h2>
          <p className="udk-reg-sub">Se você já pagou, aguarde alguns minutos e tente de novo.</p>
          <div className="udk-reg-foot">
            <Link className="udk-reg-btn" href="/inscricao">
              Tentar de novo
            </Link>
          </div>
        </div>
      )}
    </Layout>
  );
}

function Layout({ children, credential }: { children: ReactNode; credential: ReactNode }) {
  return (
    <div className="udk-reg">
      <div className="udk-reg-layout">
        <section className="udk-reg-form">{children}</section>
        {credential}
      </div>
    </div>
  );
}

export function ClosedNotice() {
  return (
    <div className="udk-reg-standalone">
      <h2 className="udk-reg-title">Inscrições fechadas</h2>
      <p className="udk-reg-sub">As inscrições do 1º semestre de 2027 ainda não abriram.</p>
    </div>
  );
}

function ConfirmedPane({ token }: { token: string | null }) {
  const [error, setError] = useState<string | null>(null);

  async function download() {
    setError(null);
    if (!token) return;
    const response = await fetch("/api/inscricao/credencial", { headers: { authorization: `Bearer ${token}` } });
    if (!response.ok) {
      setError("Não foi possível baixar a credencial agora. Tente de novo.");
      return;
    }
    const url = URL.createObjectURL(await response.blob());
    const link = document.createElement("a");
    link.href = url;
    link.download = "credencial-udk-2027-1.png";
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <>
      <h2 className="udk-reg-title">Você está no grid.</h2>
      <p className="udk-reg-sub">Inscrição paga. A organização confirma sua categoria pelo painel.</p>
      <div className="udk-reg-done">
        <span>
          <i>✓</i>Pagamento confirmado
        </span>
        <span>
          <i>✓</i>Regulamento aceito
        </span>
        <span>
          <i>✓</i>Credencial pronta
        </span>
      </div>
      {error && (
        <p className="udk-reg-error" role="alert">
          {error}
        </p>
      )}
      <div className="udk-reg-foot">
        <Link className="udk-reg-btn ghost" href="/painel">
          Ir para o painel
        </Link>
        <button className="udk-reg-btn" type="button" onClick={() => void download()}>
          Baixar credencial
        </button>
      </div>
    </>
  );
}

function CategoryOptions({ value, onSelect }: { value: Slug | ""; onSelect: (slug: Slug) => void }) {
  return (
    <div className="udk-reg-cats" role="radiogroup" aria-label="Categoria">
      {CATEGORIES.map((category) => {
        const selected = value === category.slug;
        return (
          <button
            key={category.slug}
            type="button"
            role="radio"
            aria-checked={selected}
            className={`udk-reg-cat${selected ? " sel" : ""}`}
            onClick={() => onSelect(category.slug)}
          >
            <div>
              <b>{category.label}</b>
              <small>{category.description}</small>
            </div>
            <span className="udk-reg-radio">
              <svg viewBox="0 0 16 16" className="udk-reg-check-svg" aria-hidden="true">
                <path d="M3 8.5l3.2 3L13 4.5" />
              </svg>
            </span>
          </button>
        );
      })}
    </div>
  );
}

function TermCheck({
  term,
  checked,
  label,
  onToggle,
}: {
  term: { id: string } | undefined;
  checked: boolean;
  label: string;
  onToggle: (id: string) => void;
}) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      disabled={!term}
      className={`udk-reg-term${checked ? " sel" : ""}`}
      onClick={() => term && onToggle(term.id)}
    >
      <span className="udk-reg-box">
        <svg viewBox="0 0 16 16" className="udk-reg-check-svg" aria-hidden="true">
          <path d="M3 8.5l3.2 3L13 4.5" />
        </svg>
      </span>
      <span>{label}</span>
    </button>
  );
}

type FieldProps = {
  id: string;
  label: string;
  value: string;
  error?: string | undefined;
  type?: string | undefined;
  inputMode?: "numeric" | "tel" | "text" | "email" | undefined;
  onChange: (value: string) => void;
  onBlur: () => void;
};

function Field({ id, label, value, error, type, inputMode, onChange, onBlur }: FieldProps) {
  return (
    <div>
      <label className="udk-reg-label" htmlFor={id}>
        {label}
      </label>
      <div className="udk-reg-field">
        <input
          id={id}
          className="udk-reg-input small"
          type={type ?? "text"}
          inputMode={inputMode}
          autoComplete="off"
          value={value}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-erro` : undefined}
          onChange={(event) => onChange(event.target.value)}
          onBlur={onBlur}
        />
        <span className="udk-reg-ul" aria-hidden="true" />
      </div>
      <div id={`${id}-erro`} className={`udk-reg-hint${error ? " bad" : ""}`} role={error ? "alert" : undefined}>
        {error ?? ""}
      </div>
    </div>
  );
}

function DataFields({
  form,
  minor,
  shownError,
  onText,
  onGuardian,
  onTouch,
}: {
  form: Form;
  minor: boolean;
  shownError: (key: string) => string | undefined;
  onText: (key: TextKey, value: string) => void;
  onGuardian: (key: keyof Form["guardian"], value: string) => void;
  onTouch: (key: string) => void;
}) {
  const text = (key: TextKey) => ({
    value: form[key],
    error: shownError(key),
    onChange: (value: string) => onText(key, value),
    onBlur: () => onTouch(key),
  });
  const guardian = (key: keyof Form["guardian"]) => ({
    value: form.guardian[key],
    onChange: (value: string) => onGuardian(key, value),
    onBlur: () => onTouch("guardian"),
  });
  return (
    <div>
      <Field id="fullName" label="Nome completo" {...text("fullName")} />
      <Field id="sportName" label="Nome de piloto (vai na credencial)" {...text("sportName")} />
      <Field id="cpf" label="CPF" inputMode="numeric" {...text("cpf")} />
      <Field id="whatsapp" label="WhatsApp" inputMode="tel" {...text("whatsapp")} />
      <Field id="birthDate" label="Data de nascimento" type="date" {...text("birthDate")} />
      <Field id="emergencyName" label="Contato de emergência (nome)" {...text("emergencyName")} />
      <Field id="emergencyPhone" label="Telefone de emergência" inputMode="tel" {...text("emergencyPhone")} />
      {minor && (
        <div className="udk-reg-group">
          <div className="udk-reg-group-title">Responsável legal</div>
          <p className="udk-reg-group-hint">
            Você tem menos de 18 anos. Precisamos dos dados de um responsável.
          </p>
          <div className="udk-reg-cascade" style={{ animationDelay: "0s" }}>
            <Field id="guardianName" label="Nome completo do responsável" {...guardian("fullName")} />
          </div>
          <div className="udk-reg-cascade" style={{ animationDelay: "0.06s" }}>
            <Field id="guardianBirth" label="Data de nascimento" type="date" {...guardian("birthDate")} />
          </div>
          <div className="udk-reg-cascade" style={{ animationDelay: "0.12s" }}>
            <Field id="guardianCpf" label="CPF" inputMode="numeric" {...guardian("cpf")} />
          </div>
          <div className="udk-reg-cascade" style={{ animationDelay: "0.18s" }}>
            <Field id="guardianEmail" label="E-mail" type="email" {...guardian("email")} />
          </div>
          <div className="udk-reg-cascade" style={{ animationDelay: "0.24s" }}>
            <Field id="guardianPhone" label="Telefone" inputMode="tel" {...guardian("phone")} />
          </div>
          {shownError("guardian") && (
            <div className="udk-reg-hint bad" role="alert">
              {shownError("guardian")}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
