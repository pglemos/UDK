"use client";

import { Check } from "lucide-react";
import { useId, type KeyboardEvent, type ReactNode } from "react";
import { PASSWORD_STRENGTH_LABELS, passwordStrength } from "./password-strength";

type AuthFieldProps = {
  label: string;
  icon: ReactNode;
  value: string;
  onChange: (value: string) => void;
  autoComplete: string;
  inputMode?: "numeric";
  type?: "text" | "email" | "password";
  required?: boolean;
  minLength?: number;
  valid?: boolean;
  shake?: boolean;
  onKeyState?: (event: KeyboardEvent<HTMLInputElement>) => void;
  trailing?: ReactNode;
};

/** Campo com rótulo visível acima, ícone dentro do contorno e marca de validação. */
export function AuthField({
  label,
  icon,
  value,
  onChange,
  autoComplete,
  inputMode,
  type = "text",
  required,
  minLength,
  valid,
  shake,
  onKeyState,
  trailing,
}: AuthFieldProps) {
  const id = useId();
  return (
    <div className={`udk-auth-field${valid ? " is-valid" : ""}${shake ? " is-shake" : ""}`}>
      <label className="udk-auth-field-label" htmlFor={id}>
        {label}
      </label>
      <div className="udk-auth-field-control">
        <span className="udk-auth-field-icon" aria-hidden="true">
          {icon}
        </span>
        <input
          id={id}
          type={type}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          autoComplete={autoComplete}
          inputMode={inputMode}
          required={required}
          minLength={minLength}
          onKeyDown={onKeyState}
          onKeyUp={onKeyState}
        />
        {valid ? <Check className="udk-auth-check" aria-hidden="true" /> : null}
        {trailing}
      </div>
    </div>
  );
}

/** Medidor de quatro segmentos com o nome da força (Fraca a Excelente). */
export function StrengthMeter({ value }: { value: string }) {
  if (!value) return null;
  const level = passwordStrength(value);
  return (
    <div className="udk-auth-meter" data-level={level}>
      <div className="udk-auth-meter-bars" aria-hidden="true">
        {[1, 2, 3, 4].map((segment) => (
          <span key={segment} className={segment <= level ? "is-on" : undefined} />
        ))}
      </div>
      <span className="udk-auth-meter-label" aria-live="polite">
        Força da senha: {PASSWORD_STRENGTH_LABELS[level]}
      </span>
    </div>
  );
}
