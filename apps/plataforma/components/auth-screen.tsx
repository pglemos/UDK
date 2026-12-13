"use client";

import { useRouter } from "next/navigation";
import { type FormEvent, useEffect, useRef, useState } from "react";
import {
  authErrorMessage,
  confirmationSentMessage,
  EXISTING_ACCOUNT_MESSAGE,
  isEmailNotConfirmed,
} from "../lib/auth-messages";
import { passwordRecoveryRedirect, safeNextPath, type AuthMode } from "../lib/auth-mode";
import { isExpiredLinkHash, recoveryTokenFromSearch, setNewPassword } from "../lib/password-recovery";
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
  /** Oferece criar senha nova quando o login falha ou a conta já existe. */
  const [offerReset, setOfferReset] = useState(false);
  const [code, setCode] = useState("");
  /** Troca de senha pelo código do e-mail (mostra e-mail e código). */
  const [codeFlow, setCodeFlow] = useState(false);
  const tokenHash = useRef<string | null>(null);
  const invite = useRef(false);
  const verifying = useRef(false);

  const setters: Record<AuthFieldName, (value: string) => void> = {
    fullName: setFullName,
    sportName: setSportName,
    email: setEmail,
    password: setPassword,
    passwordConfirmation: setPasswordConfirmation,
    code: setCode,
  };
  const values: AuthValues = { fullName, sportName, email, password, passwordConfirmation, code };

  useEffect(() => {
    const client = supabase();
    if (!client) return;

    let active = true;
    const hash = window.location.hash;
    const invited = hash.includes("type=invite");
    const recoveryRequested = initialMode === "recovery" || hash.includes("type=recovery") || invited;
    if (invited) {
      invite.current = true;
      setNotice("Convite confirmado. Crie sua senha para entrar no painel do UDK.");
    }

    const fromEmail = initialMode === "recovery" ? recoveryTokenFromSearch(window.location.search) : null;
    if (fromEmail) {
      tokenHash.current = fromEmail;
      setNotice("Digite a nova senha duas vezes e salve.");
    }
    if (initialMode === "recovery" && isExpiredLinkHash(hash)) {
      setMode("reset");
      setError("Esse link já foi usado ou venceu. Informe seu e-mail para receber outro.");
    }

    if (new URLSearchParams(window.location.search).get("senha") === "alterada") {
      setNotice("Senha alterada. Entre novamente com a nova senha.");
    }

    void client.auth.getSession().then(({ data, error: sessionError }) => {
      if (!active || sessionError) return;
      if (data.session && recoveryRequested) {
        setMode("recovery");
        return;
      }
      if (
        !data.session &&
        recoveryRequested &&
        initialMode === "recovery" &&
        !fromEmail &&
        !hash.includes("access_token") &&
        !isExpiredLinkHash(hash)
      ) {
        setNotice("Abra esta página pelo link do e-mail (convite ou nova senha) para criar sua senha.");
      }
      if (data.session && !fromEmail) router.replace(nextPath());
    });

    const { data: subscription } = client.auth.onAuthStateChange((event) => {
      if (!active) return;
      // Durante o envio do formulário quem conduz é o submit; navegar aqui perderia o estado.
      if (event === "PASSWORD_RECOVERY" && !verifying.current) {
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
    setOfferReset(false);
    setCode("");
    setCodeFlow(false);
    tokenHash.current = null;
  }

  function openCodeForm() {
    changeMode("recovery");
    setCodeFlow(true);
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
    setOfferReset(false);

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

        const proof = tokenHash.current
          ? { tokenHash: tokenHash.current }
          : codeFlow
            ? { email, code }
            : null;
        verifying.current = true;
        const result = await setNewPassword(client.auth, password, proof);

        if (result.ok) {
          router.replace(invite.current ? "/painel" : nextPath("/inscricao"));
          return;
        }
        if (result.stage === "proof") {
          if (codeFlow) {
            fail("Código errado ou vencido. Confira o último e-mail que chegou ou peça outro.", ["code"]);
          } else {
            changeMode("reset");
            setError("Esse link já foi usado ou venceu. Informe seu e-mail para receber outro.");
          }
          return;
        }
        // A prova já foi aceita: daqui em diante só falta uma senha que o banco aceite.
        tokenHash.current = null;
        setCodeFlow(false);
        if (/session/i.test(result.error.message)) {
          changeMode("reset");
          setError("Peça um novo código para criar a senha.");
          return;
        }
        fail(authErrorMessage(result.error), ["password"]);
        return;
      }

      if (mode === "reset") {
        const redirectTo = passwordRecoveryRedirect(window.location.origin);
        const { error: resetError } = await client.auth.resetPasswordForEmail(email, {
          redirectTo,
        });
        if (resetError) fail(authErrorMessage(resetError), ["email"]);
        else {
          openCodeForm();
          setNotice(`Se ${email} tiver conta, o código chega em instantes (olhe também o Spam). Digite o código e a senha nova.`);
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

        if (signupError) {
          setOfferReset(authErrorMessage(signupError) === EXISTING_ACCOUNT_MESSAGE);
          fail(authErrorMessage(signupError), signupErrorFields(signupError.message));
        }
        else if (data.session) router.replace(nextPath("/inscricao"));
        else if (data.user?.identities?.length === 0) {
          // O Supabase finge sucesso quando o e-mail já tem conta confirmada.
          setMode("signin");
          setOfferReset(true);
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
        setOfferReset(!isEmailNotConfirmed(signinError));
        fail(authErrorMessage(signinError), ["email", "password"]);
      } else router.replace(nextPath());
    } finally {
      verifying.current = false;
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
          ? "Enviar código"
          : "Salvar nova senha";
  const description =
    mode === "signin"
      ? "Use sua conta para acompanhar sua participação no campeonato."
      : mode === "signup"
        ? "Crie sua conta para se inscrever no campeonato."
        : mode === "reset"
          ? "Enviaremos um código para o e-mail cadastrado."
          : codeFlow
            ? "Digite o código que chegou no seu e-mail e a nova senha."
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
        onForgot={offerReset ? () => changeMode("reset") : undefined}
        onHaveCode={mode === "reset" ? openCodeForm : undefined}
        codeFlow={codeFlow}
      />
    </main>
  );
}
