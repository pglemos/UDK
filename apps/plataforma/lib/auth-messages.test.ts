import { describe, expect, it } from "vitest";
import { authErrorMessage, confirmationSentMessage, isEmailNotConfirmed } from "./auth-messages";

describe("authErrorMessage", () => {
  it("não chama e-mail sem confirmação de senha errada", () => {
    const error = { code: "email_not_confirmed", message: "Email not confirmed" };
    expect(isEmailNotConfirmed(error)).toBe(true);
    expect(authErrorMessage(error)).toContain("Falta confirmar o seu e-mail");
    expect(authErrorMessage(error)).toContain("Spam");
  });

  it("manda criar conta quando as credenciais não conferem", () => {
    expect(authErrorMessage({ code: "invalid_credentials", message: "Invalid login credentials" })).toContain("Criar conta");
  });

  it("traduz limite de envio, senha fraca e conta existente", () => {
    expect(authErrorMessage({ code: "over_email_send_rate_limit", message: "email rate limit exceeded" })).toContain("Espere um minuto");
    expect(authErrorMessage({ message: "For security purposes, you can only request this after 42 seconds." })).toContain("Espere um minuto");
    expect(authErrorMessage({ code: "weak_password", message: "Password should be at least 6 characters." })).toContain("8 caracteres");
    expect(authErrorMessage({ code: "user_already_exists", message: "User already registered" })).toContain("já tem conta");
  });

  it("nunca mostra texto em inglês para erro desconhecido", () => {
    expect(authErrorMessage({ message: "Database error saving new user" })).toBe(
      "Não foi possível concluir agora. Tente de novo em instantes.",
    );
  });

  it("diz para onde o link foi", () => {
    expect(confirmationSentMessage("piloto@example.com")).toContain("piloto@example.com");
  });
});
