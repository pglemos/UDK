"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { isMinor } from "../../lib/registration/rules";
import { ChoiceIcon } from "./choice-icon";
import { ConfirmedPane } from "./confirmed-pane";
import { Credential3D } from "./credential-3d";
import { DataStep } from "./data-step";
import { rippleOnPress } from "./ripple";
import { ClosedNotice, Layout } from "./registration-layout";
import { useRegistrationSession } from "./use-registration-session";
import {
  CATEGORIES,
  EMPTY_FORM,
  categoryFromSearch,
  categoryName,
  dataErrors,
  formFrom,
  formatBrl,
  initialStep,
  orderedTerms,
  submitCheckout,
  termsReady,
  type Form,
  type Slug,
  type TextKey,
  promoLastMinute,
} from "./wizard-logic";
import "./registration.css";

type Step = "entrada" | "fechado" | "dados" | "categoria" | "termos" | "pagamento" | "confirmado";
const FLOW: Step[] = ["dados", "categoria", "termos", "pagamento", "confirmado"];

const REGULATION_LABEL = "Li e aceito o regulamento esportivo UDK do 1º semestre de 2027.";
const TERM_LABELS: Record<string, string> = {
  regulation: REGULATION_LABEL,
  image_authorization: "Autorizo o uso da minha imagem conforme o termo.",
};

export function RegistrationWizard() {
  const { session, reload } = useRegistrationSession();
  const [today] = useState(() => new Date());
  const [step, setStep] = useState<Step | null>(null);
  const [form, setForm] = useState<Form>(EMPTY_FORM);
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [entryCategory, setEntryCategory] = useState<Slug | "">("");
  const [paying, setPaying] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const formRef = useRef<HTMLElement>(null);
  const lastStep = useRef<Step | null>(null);

  // Primeira carga: escolhe o passo inicial e preenche com o que já sabemos.
  // `?categoria=` da URL (vinda da escolha na entrada) tem prioridade sobre o estado salvo.
  useEffect(() => {
    if (session.phase !== "ready" || step !== null) return;
    const fromUrl = categoryFromSearch(window.location.search);
    const base = session.state ? formFrom(session.state) : EMPTY_FORM;
    setForm({ ...base, categorySlug: fromUrl ?? base.categorySlug });
    setEntryCategory(fromUrl ?? "");
    setStep(initialStep(session.state, session.hasSession));
  }, [session, step]);

  // Ao trocar de passo: volta ao topo do formulário e leva o foco ao título do novo passo.
  useEffect(() => {
    if (step === null) return;
    const previous = lastStep.current;
    lastStep.current = step;
    if (previous === null || previous === step) return;
    const form = formRef.current;
    if (!form) return;
    form.querySelectorAll<HTMLElement>(".udk-reg-pane-body").forEach((body) => {
      body.scrollTop = 0;
    });
    form.scrollTop = 0;
    form.querySelector<HTMLElement>(".udk-reg-pane.on h2, .udk-reg-standalone h2")?.focus({ preventScroll: true });
  }, [step]);

  const state = session.state;
  const errors = dataErrors(form, today);
  const dataValid = Object.keys(errors).length === 0;
  const minor = isMinor(form.birthDate, today);
  const paid = state?.registration?.paymentStatus === "approved";
  const feeCents = state?.season?.feeCents ?? 0;
  const nextFee = state?.season?.nextFee ?? null;
  // Credencial paga mostra o que foi pago; antes disso, a taxa do momento.
  const stampCents = (paid ? state?.registration?.paidAmountCents : null) ?? feeCents;
  const terms = state?.terms ?? [];
  const regulation = terms.find((t) => t.kind === "regulation");
  const readyTerms = termsReady(terms, form.acceptedTermIds);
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
    if (!session.token || feeCents <= 0) return;
    setPaying(true);
    setMessage(null);
    const outcome = await submitCheckout({ ...form, expectedFeeCents: feeCents }, session.token);
    if ("url" in outcome) {
      window.location.assign(outcome.url);
      return;
    }
    setPaying(false);
    if ("alreadyPaid" in outcome) {
      await reload();
      go("confirmado");
    } else if ("closed" in outcome) {
      // Recarrega para a tela saber se fechou por data ou por grid lotado.
      await reload();
      go("fechado");
    } else if ("errors" in outcome && outcome.errors.fee) {
      // A taxa virou com a tela aberta: recarrega o valor e fica no pagamento.
      await reload();
      setMessage(outcome.errors.fee);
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
  const cardCategory = categoryName(step === "entrada" ? entryCategory : form.categorySlug);
  const paneGone = (n: number) => stepIndex > n;
  const retry = (
    <button className="udk-reg-btn" type="button" onPointerDown={rippleOnPress} onClick={() => void reload()}>
      Tentar de novo
    </button>
  );

  const credential = (
    <Credential3D
      name={form.sportName.trim()}
      category={cardCategory}
      paid={paid}
      sweep={false}
      stampFee={stampCents > 0 ? formatBrl(stampCents) : undefined}
    />
  );

  if (session.phase === "error") {
    return (
      <Layout credential={credential} formRef={formRef}>
        <div className="udk-reg-standalone">
          <h2 className="udk-reg-title" tabIndex={-1}>
            Não foi possível carregar sua inscrição.
          </h2>
          <p className="udk-reg-sub">Tente de novo em instantes.</p>
          <div className="udk-reg-foot">{retry}</div>
        </div>
      </Layout>
    );
  }

  if (session.phase === "loading" || step === null) {
    return (
      <Layout credential={credential} formRef={formRef}>
        <div className="udk-reg-standalone">
          <p className="udk-reg-sub">Carregando sua inscrição…</p>
        </div>
      </Layout>
    );
  }

  if (step === "entrada") {
    const loginHref = `/login?cadastro=1&proximo=${encodeURIComponent(`/inscricao?categoria=${entryCategory}`)}`;
    return (
      <Layout credential={credential} formRef={formRef}>
        <div className="udk-reg-standalone">
          <h2 className="udk-reg-title" tabIndex={-1}>
            Em qual categoria você vai correr?
          </h2>
          <p className="udk-reg-sub">A organização confirma a categoria conforme o regulamento.</p>
          <CategoryOptions value={entryCategory} onSelect={setEntryCategory} />
          <div className="udk-reg-foot">
            {entryCategory ? (
              <Link className="udk-reg-btn" href={loginHref} onPointerDown={rippleOnPress}>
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
      <Layout credential={credential} formRef={formRef}>
        <ClosedNotice opensAt={state?.season?.opensAt ?? null} full={state?.season?.full === true} />
      </Layout>
    );
  }

  return (
    <Layout credential={credential} formRef={formRef}>
      <div className="udk-reg-bar" aria-hidden="true">
        {[0, 1, 2, 3].map((n) => (
          <i key={n} className={stepIndex > n || stepIndex === 4 ? "f" : undefined} />
        ))}
      </div>
      <div className="udk-reg-count" aria-live="polite">
        {stepIndex < 4 ? `Passo ${stepIndex + 1} de 4` : "Inscrição concluída"}
      </div>
      <div className="udk-reg-panes">
        <Pane
          active={stepIndex === 0}
          gone={paneGone(0)}
          body={
            <>
              <h2 className="udk-reg-title" tabIndex={-1}>
                Como você aparece no grid?
              </h2>
              <p className="udk-reg-sub">
                Seu nome vai para a sua credencial do semestre. O kart de cada corrida é sorteado no dia.
              </p>
              <DataStep
                form={form}
                minor={minor}
                shownError={shownError}
                onText={setText}
                onGuardian={setGuardian}
                onTouch={touch}
              />
            </>
          }
          foot={
            <button
              className="udk-reg-btn"
              type="button"
              disabled={!dataValid}
              onPointerDown={rippleOnPress}
              onClick={() => go("categoria")}
            >
              Continuar
            </button>
          }
        />

        <Pane
          active={stepIndex === 1}
          gone={paneGone(1)}
          body={
            <>
              <h2 className="udk-reg-title" tabIndex={-1}>
                Em qual categoria você vai correr?
              </h2>
              <p className="udk-reg-sub">A organização confirma a categoria conforme o regulamento.</p>
              <CategoryOptions value={form.categorySlug} onSelect={setCategory} />
            </>
          }
          foot={
            <>
              <button className="udk-reg-btn ghost" type="button" onPointerDown={rippleOnPress} onClick={() => go("dados")}>
                Voltar
              </button>
              <button
                className="udk-reg-btn"
                type="button"
                disabled={!form.categorySlug}
                onPointerDown={rippleOnPress}
                onClick={() => go("termos")}
              >
                Continuar
              </button>
            </>
          }
        />

        <Pane
          active={stepIndex === 2}
          gone={paneGone(2)}
          body={
            <>
              <h2 className="udk-reg-title" tabIndex={-1}>
                Regulamento
              </h2>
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
              {!regulation && <TermCheck term={undefined} checked={false} onToggle={toggleTerm} label={REGULATION_LABEL} />}
              {orderedTerms(terms).map((term) => (
                <TermCheck
                  key={term.id}
                  term={term}
                  checked={form.acceptedTermIds.includes(term.id)}
                  onToggle={toggleTerm}
                  label={TERM_LABELS[term.kind] ?? `Li e aceito: ${term.title}.`}
                />
              ))}
            </>
          }
          foot={
            <>
              <button className="udk-reg-btn ghost" type="button" onPointerDown={rippleOnPress} onClick={() => go("categoria")}>
                Voltar
              </button>
              <button
                className="udk-reg-btn"
                type="button"
                disabled={!readyTerms}
                onPointerDown={rippleOnPress}
                onClick={() => go("pagamento")}
              >
                Ir para o pagamento
              </button>
            </>
          }
        />

        <Pane
          active={stepIndex === 3}
          gone={paneGone(3)}
          body={
            <>
              <h2 className="udk-reg-title" tabIndex={-1}>
                Pagamento da inscrição
              </h2>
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
                  <b>{feeCents > 0 ? formatBrl(feeCents) : "—"}</b>
                </div>
              </div>
              {nextFee && (
                <p className="udk-reg-safe">
                  Valor promocional até {promoLastMinute(nextFee.from)}. Depois, {formatBrl(nextFee.cents)}.
                </p>
              )}
              <p className="udk-reg-safe">Pagamento pela InfinitePay. Pix ou cartão. Confirmação automática.</p>
              {message && (
                <p className="udk-reg-error" role="alert">
                  {message}
                </p>
              )}
            </>
          }
          foot={
            <>
              <button
                className="udk-reg-btn ghost"
                type="button"
                disabled={paying}
                onPointerDown={rippleOnPress}
                onClick={() => go("termos")}
              >
                Voltar
              </button>
              <button
                className={`udk-reg-btn${paying ? " loading" : ""}`}
                type="button"
                disabled={paying || feeCents <= 0}
                onPointerDown={rippleOnPress}
                onClick={() => void pay()}
              >
                {paying ? "Abrindo pagamento seguro…" : feeCents > 0 ? `Pagar ${formatBrl(feeCents)}` : "Pagar"}
              </button>
            </>
          }
        />

        <Pane active={stepIndex === 4} gone={paneGone(4)} body={<ConfirmedPane token={session.token} />} foot={null} />
      </div>
    </Layout>
  );
}

/** Pane de um passo: corpo rolável e rodapé de botões sempre visível. Inativo = inerte e fora da árvore de acessibilidade. */
function Pane({
  active,
  gone,
  body,
  foot,
}: {
  active: boolean;
  gone: boolean;
  body: ReactNode;
  foot: ReactNode;
}) {
  return (
    <div
      className={`udk-reg-pane${active ? " on" : ""}${gone ? " gone" : ""}`}
      inert={!active}
      aria-hidden={!active || undefined}
    >
      <div className="udk-reg-pane-body">{body}</div>
      {foot && <div className="udk-reg-foot">{foot}</div>}
    </div>
  );
}

function CategoryOptions({ value, onSelect }: { value: Slug | ""; onSelect: (slug: Slug) => void }) {
  const idBase = useId();
  return (
    <div className="udk-reg-cats" role="radiogroup" aria-label="Categoria">
      {CATEGORIES.map((category) => {
        const selected = value === category.slug;
        const labelId = `${idBase}-${category.slug}`;
        return (
          <button
            key={category.slug}
            type="button"
            role="radio"
            aria-checked={selected}
            aria-labelledby={labelId}
            className={`udk-reg-cat${selected ? " sel" : ""}`}
            onClick={() => onSelect(category.slug)}
          >
            <div>
              <b id={labelId}>{category.label}</b>
              <small>{category.description}</small>
            </div>
            <span className="udk-reg-radio">
              <ChoiceIcon className="udk-reg-check-svg" />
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
  const labelId = useId();
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      aria-labelledby={labelId}
      disabled={!term}
      className={`udk-reg-term${checked ? " sel" : ""}`}
      onPointerDown={rippleOnPress}
      onClick={() => term && onToggle(term.id)}
    >
      <span className="udk-reg-box">
        <ChoiceIcon className="udk-reg-check-svg" />
      </span>
      <span id={labelId}>{label}</span>
    </button>
  );
}
