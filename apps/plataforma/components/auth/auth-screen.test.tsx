import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { AuthMode } from "../../lib/auth-mode";
import { AuthScreen } from "../auth-screen";
import { passwordStrength } from "./password-strength";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: vi.fn(), push: vi.fn(), refresh: vi.fn() }),
}));

const render = (mode: AuthMode) => renderToStaticMarkup(<AuthScreen initialMode={mode} />);

describe("AuthScreen", () => {
  it("renders the sign-in form with its visible labels", () => {
    const html = render("signin");
    expect(html).toContain("<h1>Entrar</h1>");
    expect(html).toContain(">E-mail</label>");
    expect(html).toContain(">Senha</label>");
    expect(html).not.toContain(">Nome completo</label>");
    expect(html).not.toContain(">Confirmar nova senha</label>");
  });

  it("adds the name fields in signup mode", () => {
    const html = render("signup");
    expect(html).toContain("<h1>Criar conta</h1>");
    expect(html).toContain(">Nome completo</label>");
    expect(html).toContain(">Nome esportivo</label>");
    expect(html).toContain(">E-mail</label>");
    expect(html).toContain(">Senha</label>");
  });

  it("asks only for the e-mail in reset mode", () => {
    const html = render("reset");
    expect(html).toContain("<h1>Recuperar senha</h1>");
    expect(html).toContain(">E-mail</label>");
    expect(html).not.toContain(">Senha</label>");
    expect(html).toContain('aria-label="Voltar para o login"');
  });

  it("asks for the new password twice in recovery mode", () => {
    const html = render("recovery");
    expect(html).toContain("<h1>Nova senha</h1>");
    expect(html).toContain(">Nova senha</label>");
    expect(html).toContain(">Confirmar nova senha</label>");
    expect(html).not.toContain(">E-mail</label>");
  });

  it("keeps the segmented switch in sign-in and signup only", () => {
    expect(render("signin")).toContain('aria-label="Tipo de acesso"');
    expect(render("signup")).toContain('aria-label="Tipo de acesso"');
    expect(render("reset")).not.toContain('aria-label="Tipo de acesso"');
  });

  it("points the video at the official night-race file with its poster", () => {
    const html = render("signin");
    expect(html).toContain("/media/official/auth/pista-noturna.mp4");
    expect(html).toContain("/media/official/auth/pista-noturna-poster.jpg");
  });
});

describe("passwordStrength", () => {
  it("is empty for an empty value and at least weak otherwise", () => {
    expect(passwordStrength("")).toBe(0);
    expect(passwordStrength("abc")).toBe(1);
    expect(passwordStrength("abcdefgh")).toBe(1);
  });

  it("rises with length and character variety", () => {
    expect(passwordStrength("Abcdefg1")).toBe(2);
    expect(passwordStrength("Abcdefgh1234!")).toBe(3);
    expect(passwordStrength("Abcdefgh1234!xy")).toBe(4);
  });
});
