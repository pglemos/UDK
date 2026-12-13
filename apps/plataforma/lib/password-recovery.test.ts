import { describe, expect, it, vi } from "vitest";
import { isExpiredLinkHash, recoveryTokenFromSearch, setNewPassword } from "./password-recovery";

function fakeAuth(errors: { verify?: { code?: string; message: string }; update?: { code?: string; message: string } } = {}) {
  const calls: string[] = [];
  return {
    calls,
    verifyOtp: vi.fn(async () => {
      calls.push("verify");
      return { error: errors.verify ?? null };
    }),
    updateUser: vi.fn(async () => {
      calls.push("update");
      return { error: errors.update ?? null };
    }),
  };
}

describe("setNewPassword", () => {
  it("valida o link antes de trocar a senha", async () => {
    const auth = fakeAuth();
    expect(await setNewPassword(auth, "senha-nova-1", { tokenHash: "abc" })).toEqual({ ok: true });
    expect(auth.calls).toEqual(["verify", "update"]);
    expect(auth.verifyOtp).toHaveBeenCalledWith({ token_hash: "abc", type: "recovery" });
  });

  it("aceita o código digitado com espaços", async () => {
    const auth = fakeAuth();
    await setNewPassword(auth, "senha-nova-1", { email: " piloto@example.com ", code: "1234 5678" });
    expect(auth.verifyOtp).toHaveBeenCalledWith({ email: "piloto@example.com", token: "12345678", type: "recovery" });
  });

  it("não troca senha nenhuma quando o link ou o código não valem", async () => {
    const auth = fakeAuth({ verify: { code: "otp_expired", message: "Token has expired or is invalid" } });
    expect(await setNewPassword(auth, "senha-nova-1", { tokenHash: "usado" })).toMatchObject({ ok: false, stage: "proof" });
    expect(auth.updateUser).not.toHaveBeenCalled();
  });

  it("com a sessão já aberta só troca a senha", async () => {
    const auth = fakeAuth();
    await setNewPassword(auth, "senha-nova-1", null);
    expect(auth.calls).toEqual(["update"]);
  });

  it("senha igual à atual conta como sucesso; senha recusada não", async () => {
    expect(await setNewPassword(fakeAuth({ update: { code: "same_password", message: "x" } }), "s", null)).toEqual({ ok: true });
    expect(await setNewPassword(fakeAuth({ update: { code: "weak_password", message: "x" } }), "s", null)).toMatchObject({
      ok: false,
      stage: "password",
    });
  });
});

describe("link do e-mail", () => {
  it("lê o token do endereço", () => {
    expect(recoveryTokenFromSearch("?token_hash=abc123")).toBe("abc123");
    expect(recoveryTokenFromSearch("?x=1")).toBeNull();
  });

  it("reconhece o link já usado", () => {
    expect(isExpiredLinkHash("#error=access_denied&error_code=otp_expired")).toBe(true);
    expect(isExpiredLinkHash("#access_token=x&type=recovery")).toBe(false);
  });
});
