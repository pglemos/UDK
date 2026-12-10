"use client";

import { useRouter } from "next/navigation";
import { type FormEvent, useEffect, useState } from "react";
import {
  authErrorMessage,
  confirmationSentMessage,
  EXISTING_ACCOUNT_MESSAGE,
  isEmailNotConfirmed,
} from "../lib/auth-messages";
import { passwordRecoveryRedirect, safeNextPath, type AuthMode } from "../lib/auth-mode";
import { isSupabaseConfigured, supabase } from "../lib/supabase";
import { AuthCard, type AuthFieldName, type AuthValues } from "./auth/auth-card";
import { AuthStage } from "./auth/auth-stage";
import "./auth/auth-stage.css";
import "./auth/auth-card.css";
import "./auth/auth-fields.css";

/** Qual campo o erro do Supabase aponta: senha, ou e-mail por padrão. */
function signupErrorFields(message: string): AuthFieldName[] {
  return /senha|password/i.test(message) ? ["password"] : ["email"];
}

function nextPath(fallback = "/painel"): string {
  return safeNextPath(new URLSearchParams(window.location.search).get("proximo")) ?? fallback;
}

/** Conta nova sem destino definido vai para a inscrição. O link do e-mail volta para lá. */
function confirmationRedirect(): string {
  return `${window.location.origin}${nextPath("/inscricao")}`;
}

export function AuthScreen({ initialMode }: { initialMode: AuthMode }) {
  const router = useRouter();
  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [fullName, setFullName] = useState("");
  const [sportName, setSportName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [passwordConfirmation, setPasswordConfirmation] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);
  const [shakeFields, setShakeFields] = useState<AuthFieldName[]>([]);
  const [shakeTick, setShakeTick] = useState(0);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  /** E-mail esperando confirmação: mostra o botão de reenviar. */
  const [unconfirmedEmail, setUnconfirmedEmail] = useState("");

  const setters: Record<AuthFieldName, (value: string) => void> = {
    fullName: setFullName,
    sportName: setSportName,
    email: setEmail,
    password: setPassword,
    passwordConfirmation: setPasswordConfirmation,
  };
  const values: AuthValues = { fullName, sportName, email, password, passwordConfirmation };

  useEffect(() => {
    const client = supabase();
    if (!client) return;

    let active = true;
    const hash = window.location.hash;
    const invited = hash.includes("type=invite");
    const recoveryRequested = initialMode === "recovery" || hash.includes("type=recovery") || invited;
    if (invited) setNotice("Convite confirmado. Crie sua senha para entrar no painel do UDK.");

    if (new URLSearchParams(window.location.search).get("senha") === "alterada") {
      setNotice("Senha alterada. Entre novamente com a nova senha.");
    }

    void client.auth.getSession().then(({ data, error: sessionError }) => {
      if (!active || sessionError) return;
      if (data.session && recoveryRequested) {
        setMode("recovery");
        return;
      }
      if (!data.session && recoveryRequested && initialMode === "recovery" && !hash.includes("access_token")) {
        setNotice("Abra esta página pelo link do e-mail (convite ou nova senha) para criar sua senha.");
      }
      if (data.session) router.replace(nextPath());
    });

    const { data: subscription } = client.auth.onAuthStateChange((event) => {
      if (!active) return;
      if (event === "PASSWORD_RECOVERY") {
        setMode("recovery");
        setError("");
        setNotice("Link validado. Defina uma nova senha para concluir a recuperação.");
        if (window.location.pathname !== "/nova-senha") router.replace("/nova-senha");
      }
    });

    return () => {
      active = false;
      subscription.subscription.unsubscribe();
    };
  }, [initialMode, router]);

  // Treme só os campos que falharam, por um instante.
  useEffect(() => {
    if (!shakeTick) return;
    const timer = window.setTimeout(() => setShakeFields([]), 480);
    return () => window.clearTimeout(timer);
  }, [shakeTick]);

  function fail(message: string, fields: AuthFieldName[]) {
    setError(message);
    setShakeFields(fields);
    setShakeTick((tick) => tick + 1);
  }

  function changeMode(nextMode: AuthMode) {
    setMode(nextMode);
    setPassword("");
    setPasswordConfirmation("");
    setError("");
    setNotice("");
    setShowPassword(false);
    setDone(false);
    setShakeFields([]);
    setUnconfirmedEmail("");
  }

  async function resendConfirmation() {
    const client = supabase();
    if (!client || !unconfirmedEmail) return;
    setError("");
    setNotice("");
    const { error: resendError } = await client.auth.resend({
      type: "signup",
      email: unconfirmedEmail,
      options: { emailRedirectTo: confirmationRedirect() },
    });
    if (resendError) setError(authErrorMessage(resendError));
    else setNotice(confirmationSentMessage(unconfirmedEmail));
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setNotice("");
    setDone(false);

    const client = supabase();
    if (!client) {
      setError("A plataforma está temporariamente indisponível. Tente novamente em instantes.");
      return;
    }

    setLoading(true);

    try {
      if (mode === "recovery") {
        if (password !== passwordConfirmation) {
          fail("As senhas não coincidem.", ["passwordConfirmation"]);
          return;
        }

        const { error: updateError } = await client.auth.updateUser({ password });
        if (updateError) {
          fail(authErrorMessage(updateError), ["password"]);
          return;
        }

        await client.auth.signOut();
        router.replace("/login?senha=alterada");
        return;
      }

      if (mode === "reset") {
        const redirectTo = passwordRecoveryRedirect(window.location.origin);
        const { error: resetError } = await client.auth.resetPasswordForEmail(email, {
          redirectTo,
        });
        if (resetError) fail(authErrorMessage(resetError), ["email"]);
        else {
          setDone(true);
          setNotice("Se esse e-mail tiver conta, o link chega em instantes. Olhe também a caixa de Spam.");
        }
        return;
      }

      if (mode === "signup") {
        const { data, error: signupError } = await client.auth.signUp({
          email,
          password,
          options: {
            data: {
              full_name: fullName,
              sport_name: sportName || fullName,
            },
            emailRedirectTo: confirmationRedirect(),
          },
        });

        if (signupError) fail(authErrorMessage(signupError), signupErrorFields(signupError.message));
        else if (data.session) router.replace(nextPath("/inscricao"));
        else if (data.user?.identities?.length === 0) {
          // O Supabase finge sucesso quando o e-mail já tem conta confirmada.
          setMode("signin");
          fail(EXISTING_ACCOUNT_MESSAGE, ["email"]);
        } else {
          setDone(true);
          setUnconfirmedEmail(email);
          setNotice(confirmationSentMessage(email));
          setMode("signin");
        }
        return;
      }

      const { error: signinError } = await client.auth.signInWithPassword({ email, password });
      if (signinError) {
        setUnconfirmedEmail(isEmailNotConfirmed(signinError) ? email : "");
        fail(authErrorMessage(signinError), ["email", "password"]);
      } else router.replace(nextPath());
    } finally {
      setLoading(false);
    }
  }

  const configured = isSupabaseConfigured();
  const title =
    mode === "signin"
      ? "Entrar"
      : mode === "signup"
        ? "Criar conta"
        : mode === "reset"
          ? "Recuperar senha"
          : "Nova senha";
  const submitLabel =
    mode === "signin"
      ? "Entrar na plataforma"
      : mode === "signup"
        ? "Criar conta"
        : mode === "reset"
          ? "Enviar link"
          : "Salvar nova senha";
  const description =
    mode === "signin"
      ? "Use sua conta para acompanhar sua participação no campeonato."
      : mode === "signup"
        ? "Crie sua conta para se inscrever no campeonato."
        : mode === "reset"
          ? "Enviaremos um link seguro para o e-mail cadastrado."
          : "Defina uma nova senha com pelo menos oito caracteres.";

  return (
    <main className="udk-auth">
      <AuthStage />
      <AuthCard
        mode={mode}
        title={title}
        description={description}
        submitLabel={submitLabel}
        configured={configured}
        loading={loading}
        done={done}
        error={error}
        notice={notice}
        shakeFields={shakeFields}
        showPassword={showPassword}
        values={values}
        onFieldChange={(field, value) => setters[field](value)}
        onTogglePassword={() => setShowPassword((current) => !current)}
        onModeChange={changeMode}
        onSubmit={submit}
        onResend={unconfirmedEmail ? () => void resendConfirmation() : undefined}
      />
    </main>
  );
}
