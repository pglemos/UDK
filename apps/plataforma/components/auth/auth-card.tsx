"use client";

import { ArrowLeft, CheckCircle2, CircleAlert, Eye, EyeOff, KeyRound, LockKeyhole, Mail, UserRound } from "lucide-react";
import { useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode } from "react";
import type { AuthMode } from "../../lib/auth-mode";
import { useSpringRig } from "../registration/use-spring-tilt";
import { AuthField, StrengthMeter } from "./auth-fields";
import { AuthSubmit } from "./auth-submit";
import { useMediaQuery, useReducedMotion } from "./use-reduced-motion";

export type AuthFieldName = "fullName" | "sportName" | "email" | "password" | "passwordConfirmation" | "code";
export type AuthValues = Record<AuthFieldName, string>;

type AuthCardProps = {
  mode: AuthMode;
  title: string;
  description: string;
  submitLabel: string;
  configured: boolean;
  loading: boolean;
  done: boolean;
  error: string;
  notice: string;
  shakeFields: AuthFieldName[];
  showPassword: boolean;
  values: AuthValues;
  onFieldChange: (field: AuthFieldName, value: string) => void;
  onTogglePassword: () => void;
  onModeChange: (mode: AuthMode) => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  /** Presente quando há um e-mail esperando confirmação. */
  onResend?: (() => void) | undefined;
  /** Presente quando vale oferecer a criação de uma senha nova. */
  onForgot?: (() => void) | undefined;
  onHaveCode?: (() => void) | undefined;
  /** Troca de senha pelo código: pede e-mail e código além da senha. */
  codeFlow?: boolean;
};

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function Alert({
  tone,
  role,
  children,
}: {
  tone: "warning" | "error" | "success";
  role: "alert" | "status";
  children: ReactNode;
}) {
  const Icon = tone === "success" ? CheckCircle2 : CircleAlert;
  return (
    <div className={`udk-auth-alert is-${tone}`} role={role}>
      <Icon aria-hidden="true" />
      <span>{children}</span>
    </div>
  );
}

/**
 * Cartão 3D do acesso: segmento Entrar/Criar conta, campos com validação,
 * medidor de senha, aviso de Caps Lock e botão principal.
 * A inclinação segue o ponteiro com amplitude reduzida e pausa com um campo em foco.
 */
export function AuthCard({
  mode,
  title,
  description,
  submitLabel,
  configured,
  loading,
  done,
  error,
  notice,
  shakeFields,
  showPassword,
  values,
  onFieldChange,
  onTogglePassword,
  onModeChange,
  onSubmit,
  onResend,
  onForgot,
  onHaveCode,
  codeFlow = false,
}: AuthCardProps) {
  const reduced = useReducedMotion();
  // Celular e toque: sem inclinação nem balanço, o cartão fica reto no fluxo.
  const tiltOff = useMediaQuery("(max-width: 959px), (hover: none)");
  const stageRef = useRef<HTMLElement>(null);
  const rigRef = useRef<HTMLDivElement>(null);
  const specRef = useRef<HTMLDivElement>(null);
  const foilRef = useRef<HTMLDivElement>(null);
  const shadowRef = useRef<HTMLDivElement>(null);
  const focusRef = useRef(false);
  useSpringRig({ stageRef, rigRef, specRef, foilRef, shadowRef }, reduced || tiltOff, {
    amplitude: 0.3,
    paused: focusRef,
    entry: { offset: 100, rx: 6, ry: -4 },
  });

  const [capsLock, setCapsLock] = useState(false);
  const trackCapsLock = (event: KeyboardEvent<HTMLInputElement>) =>
    setCapsLock(event.getModifierState("CapsLock"));

  const showsSignupFields = mode === "signup";
  const showsCode = mode === "recovery" && codeFlow;
  const showsEmail = mode !== "recovery" || codeFlow;
  const showsPassword = mode !== "reset";
  const showsConfirmation = mode === "recovery";
  const showsStrength = mode === "signup" || mode === "recovery";
  const passwordValid = showsStrength && values.password.length >= 8;
  const confirmationValid =
    showsConfirmation && values.passwordConfirmation.length >= 8 && values.passwordConfirmation === values.password;
  const isSwitchMode = mode === "signin" || mode === "signup";

  return (
    <section className="udk-auth-panel" ref={stageRef} onFocus={() => (focusRef.current = true)} onBlur={(event) => (focusRef.current = event.currentTarget.contains(event.relatedTarget as Node | null))}>
      <div className="udk-auth-floor" aria-hidden="true" />
      <div className="udk-auth-shadow" ref={shadowRef} aria-hidden="true" />

      <div className="udk-auth-rig" ref={rigRef}>
        <div className="udk-auth-card">
          <div className="udk-auth-spec" ref={specRef} aria-hidden="true" />
          <div className="udk-auth-foil" ref={foilRef} aria-hidden="true" />

          {isSwitchMode ? (
            <div className="udk-auth-switch" role="group" aria-label="Tipo de acesso">
              <span className="udk-auth-switch-pill" data-side={mode} aria-hidden="true" />
              <button
                type="button"
                className="udk-auth-switch-btn"
                aria-pressed={mode === "signin"}
                onClick={() => onModeChange("signin")}
              >
                Entrar
              </button>
              <button
                type="button"
                className="udk-auth-switch-btn"
                aria-pressed={mode === "signup"}
                onClick={() => onModeChange("signup")}
              >
                Criar conta
              </button>
            </div>
          ) : (
            <button
              type="button"
              className="udk-auth-back"
              aria-label="Voltar para o login"
              onClick={() => onModeChange("signin")}
            >
              <ArrowLeft aria-hidden="true" />
            </button>
          )}

          <form className="udk-auth-form" onSubmit={onSubmit}>
            <h1>{title}</h1>
            <p className="udk-auth-desc">{description}</p>

            {!configured ? (
              <Alert tone="warning" role="status">
                O acesso está temporariamente indisponível porque a conexão da plataforma não foi
                configurada.
              </Alert>
            ) : null}
            {error ? (
              <Alert key={error} tone="error" role="alert">
                {error}
              </Alert>
            ) : null}
            {notice ? (
              <Alert key={notice} tone="success" role="status">
                {notice}
              </Alert>
            ) : null}
            {onResend ? (
              <button type="button" className="udk-auth-link udk-auth-resend" onClick={onResend}>
                Reenviar e-mail de confirmação
              </button>
            ) : null}
            {onForgot ? (
              <button type="button" className="udk-auth-link udk-auth-resend" onClick={onForgot}>
                Criar uma nova senha
              </button>
            ) : null}

            <div className="udk-auth-fields">
              {showsSignupFields ? (
                <>
                  <AuthField
                    label="Nome completo"
                    icon={<UserRound />}
                    value={values.fullName}
                    onChange={(value) => onFieldChange("fullName", value)}
                    autoComplete="name"
                    required
                    valid={values.fullName.trim().split(/\s+/).length >= 2}
                    shake={shakeFields.includes("fullName")}
                  />
                  <AuthField
                    label="Nome esportivo"
                    icon={<UserRound />}
                    value={values.sportName}
                    onChange={(value) => onFieldChange("sportName", value)}
                    autoComplete="nickname"
                    shake={shakeFields.includes("sportName")}
                  />
                </>
              ) : null}

              {showsEmail ? (
                <AuthField
                  label="E-mail"
                  type="email"
                  icon={<Mail />}
                  value={values.email}
                  onChange={(value) => onFieldChange("email", value)}
                  autoComplete="email"
                  required
                  valid={EMAIL_PATTERN.test(values.email)}
                  shake={shakeFields.includes("email")}
                />
              ) : null}

              {showsCode ? (
                <AuthField
                  label="Código do e-mail"
                  icon={<KeyRound />}
                  value={values.code}
                  onChange={(value) => onFieldChange("code", value)}
                  autoComplete="one-time-code"
                  inputMode="numeric"
                  required
                  valid={values.code.replace(/\D/g, "").length >= 6}
                  shake={shakeFields.includes("code")}
                />
              ) : null}

              {showsPassword ? (
                <div className="udk-auth-password">
                  <AuthField
                    label={mode === "recovery" ? "Nova senha" : "Senha"}
                    type={showPassword ? "text" : "password"}
                    icon={<LockKeyhole />}
                    value={values.password}
                    onChange={(value) => onFieldChange("password", value)}
                    autoComplete={mode === "signin" ? "current-password" : "new-password"}
                    required
                    {...(showsStrength ? { minLength: 8 } : {})}
                    valid={passwordValid}
                    shake={shakeFields.includes("password")}
                    onKeyState={trackCapsLock}
                    trailing={
                      <button
                        className="udk-auth-eye"
                        type="button"
                        aria-label={showPassword ? "Ocultar senha" : "Mostrar senha"}
                        onClick={onTogglePassword}
                      >
                        {showPassword ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
                      </button>
                    }
                  />
                  {showsStrength ? <StrengthMeter value={values.password} /> : null}
                  {capsLock ? (
                    <p className="udk-auth-caps" role="status">
                      Caps Lock ligado
                    </p>
                  ) : null}
                </div>
              ) : null}

              {showsConfirmation ? (
                <AuthField
                  label="Confirmar nova senha"
                  type={showPassword ? "text" : "password"}
                  icon={<LockKeyhole />}
                  value={values.passwordConfirmation}
                  onChange={(value) => onFieldChange("passwordConfirmation", value)}
                  autoComplete="new-password"
                  required
                  minLength={8}
                  valid={confirmationValid}
                  shake={shakeFields.includes("passwordConfirmation")}
                  onKeyState={trackCapsLock}
                />
              ) : null}
            </div>

            <AuthSubmit
              label={submitLabel}
              loading={loading}
              done={done}
              disabled={loading || !configured}
            />

            <div className="udk-auth-links">
              {mode === "signin" ? (
                <button type="button" className="udk-auth-link" onClick={() => onModeChange("reset")}>
                  Esqueci a senha
                </button>
              ) : null}
              {onHaveCode ? (
                <button type="button" className="udk-auth-link" onClick={onHaveCode}>
                  Já tenho o código
                </button>
              ) : null}
              {mode === "reset" || mode === "recovery" ? (
                <button type="button" className="udk-auth-link" onClick={() => onModeChange("signin")}>
                  Voltar para o login
                </button>
              ) : null}
            </div>
          </form>
        </div>
      </div>
    </section>
  );
}
