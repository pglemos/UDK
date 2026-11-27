"use client";

import type { Form, TextKey } from "./wizard-logic";

/** Rótulos dos campos pessoais, na ordem da tela. Usados também pelos testes. */
export const DATA_FIELD_LABELS = [
  "Nome completo",
  "Nome de piloto (vai na credencial)",
  "CPF",
  "WhatsApp",
  "Data de nascimento",
  "Contato de emergência (nome)",
  "Telefone de emergência",
] as const;

export const GUARDIAN_FIELD_LABELS = [
  "Nome completo do responsável",
  "Data de nascimento",
  "CPF",
  "E-mail",
  "Telefone",
] as const;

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

export function Field({ id, label, value, error, type, inputMode, onChange, onBlur }: FieldProps) {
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

export function DataStep({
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
      <Field id="fullName" label={DATA_FIELD_LABELS[0]} {...text("fullName")} />
      <Field id="sportName" label={DATA_FIELD_LABELS[1]} {...text("sportName")} />
      <Field id="cpf" label={DATA_FIELD_LABELS[2]} inputMode="numeric" {...text("cpf")} />
      <Field id="whatsapp" label={DATA_FIELD_LABELS[3]} inputMode="tel" {...text("whatsapp")} />
      <Field id="birthDate" label={DATA_FIELD_LABELS[4]} type="date" {...text("birthDate")} />
      <Field id="emergencyName" label={DATA_FIELD_LABELS[5]} {...text("emergencyName")} />
      <Field id="emergencyPhone" label={DATA_FIELD_LABELS[6]} inputMode="tel" {...text("emergencyPhone")} />
      {minor && (
        <div className="udk-reg-group">
          <div className="udk-reg-group-title">Responsável legal</div>
          <p className="udk-reg-group-hint">Você tem menos de 18 anos. Precisamos dos dados de um responsável.</p>
          <div className="udk-reg-cascade" style={{ animationDelay: "0s" }}>
            <Field id="guardianName" label={GUARDIAN_FIELD_LABELS[0]} {...guardian("fullName")} />
          </div>
          <div className="udk-reg-cascade" style={{ animationDelay: "0.06s" }}>
            <Field id="guardianBirth" label={GUARDIAN_FIELD_LABELS[1]} type="date" {...guardian("birthDate")} />
          </div>
          <div className="udk-reg-cascade" style={{ animationDelay: "0.12s" }}>
            <Field id="guardianCpf" label={GUARDIAN_FIELD_LABELS[2]} inputMode="numeric" {...guardian("cpf")} />
          </div>
          <div className="udk-reg-cascade" style={{ animationDelay: "0.18s" }}>
            <Field id="guardianEmail" label={GUARDIAN_FIELD_LABELS[3]} type="email" {...guardian("email")} />
          </div>
          <div className="udk-reg-cascade" style={{ animationDelay: "0.24s" }}>
            <Field id="guardianPhone" label={GUARDIAN_FIELD_LABELS[4]} inputMode="tel" {...guardian("phone")} />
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
