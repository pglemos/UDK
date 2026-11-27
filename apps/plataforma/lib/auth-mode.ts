export type AuthMode = "signin" | "signup" | "reset" | "recovery";

export function authModeForPath(value: string): AuthMode {
  const url = new URL(value, "https://udk.local");

  if (url.pathname === "/nova-senha") return "recovery";
  if (url.pathname === "/recuperar-senha") return "reset";
  if (url.pathname === "/login" && url.searchParams.get("cadastro") === "1") return "signup";
  return "signin";
}

export function passwordRecoveryRedirect(origin: string): string {
  return new URL("/nova-senha", origin).toString();
}

export function registrationDestination(hasSession: boolean): string {
  return hasSession ? "/inscricao" : "/login?cadastro=1&proximo=/inscricao";
}

const MAX_NEXT_PATH_LENGTH = 200;

// Accepts only same-origin relative paths. Backslashes and control characters
// are rejected because browsers normalize them into "//host" style redirects.
export function safeNextPath(value: string | null): string | null {
  if (!value || value.length > MAX_NEXT_PATH_LENGTH) return null;
  if (!value.startsWith("/") || value.startsWith("//")) return null;
  if (value.includes("\\") || value.includes("://")) return null;
  if (/[\u0000-\u001f\u007f]/.test(value)) return null;
  return value;
}
