import { describe, expect, it } from "vitest";
import {
  authModeForPath,
  passwordRecoveryRedirect,
  registrationDestination,
  safeNextPath,
} from "./auth-mode";

describe("unified authentication routes", () => {
  it("maps dedicated routes to explicit authentication modes", () => {
    expect(authModeForPath("/login")).toBe("signin");
    expect(authModeForPath("/login?cadastro=1")).toBe("signup");
    expect(authModeForPath("/recuperar-senha")).toBe("reset");
    expect(authModeForPath("/nova-senha")).toBe("recovery");
  });

  it("keeps password recovery on the unified application origin", () => {
    expect(passwordRecoveryRedirect("https://udk-ultras-kart.vercel.app/"))
      .toBe("https://udk-ultras-kart.vercel.app/nova-senha");
  });

  it("sends registration visitors back to the registration page after login or signup", () => {
    expect(registrationDestination(true)).toBe("/inscricao");
    expect(registrationDestination(false)).toBe("/login?cadastro=1&proximo=/inscricao");
  });
});

describe("safeNextPath", () => {
  it("accepts same-origin absolute paths", () => {
    expect(safeNextPath("/inscricao")).toBe("/inscricao");
    expect(safeNextPath("/inscricao?categoria=insanos")).toBe("/inscricao?categoria=insanos");
    expect(safeNextPath("/")).toBe("/");
  });

  it("rejects missing values", () => {
    expect(safeNextPath(null)).toBeNull();
    expect(safeNextPath("")).toBeNull();
  });

  it("rejects absolute and protocol-relative URLs", () => {
    expect(safeNextPath("https://evil.com")).toBeNull();
    expect(safeNextPath("//evil.com")).toBeNull();
    expect(safeNextPath("/inscricao?to=https://evil.com")).toBeNull();
    expect(safeNextPath("inscricao")).toBeNull();
  });

  it("rejects backslashes that browsers may read as slashes", () => {
    expect(safeNextPath("/\\evil.com")).toBeNull();
    expect(safeNextPath("\\\\evil.com")).toBeNull();
  });

  it("rejects control characters that browsers strip from URLs", () => {
    expect(safeNextPath("/\t/evil.com")).toBeNull();
    expect(safeNextPath("/\n/evil.com")).toBeNull();
  });

  it("rejects values longer than 200 characters", () => {
    expect(safeNextPath(`/${"a".repeat(199)}`)).toHaveLength(200);
    expect(safeNextPath(`/${"a".repeat(200)}`)).toBeNull();
  });
});
