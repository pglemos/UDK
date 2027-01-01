import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { publicRegistrationHref, type Role } from "../lib/painel-structure";
import { ModuleCrudByKey } from "./module-crud-by-key";
import { describe, expect, it } from "vitest";

const source = readFileSync(new URL("./module-crud.tsx", import.meta.url), "utf8");

describe("module CRUD accessibility and sync resilience", () => {
  it("manages modal focus and exposes an accessible close control", () => {
    expect(source).toContain("const modalRef = useRef<HTMLElement>(null);");
    expect(source).toContain("previousFocusRef.current?.focus();");
    expect(source).toContain('aria-label="Fechar modal"');
    expect(source).toContain("event.key === 'Escape'");
    expect(source).toContain("event.key !== 'Tab'");
  });

  it("handles offline synchronization errors and dead letters", () => {
    expect(source).toContain("try {");
    expect(source).toContain("catch (syncError)");
    expect(source).toContain("result.deadLettered > 0");
    expect(source).toContain("quarentena offline");
  });
});

describe("criação de inscrições no painel", () => {
  const projectUrl = "http://127.0.0.1:54321";
  const client = createClient(projectUrl, "test-key");

  function renderRegistration(role: Role, readOnly = false) {
    return renderToStaticMarkup(createElement(ModuleCrudByKey, {
      client,
      owner: { userId: "test-user", projectUrl },
      moduleKey: "inscricoes",
      readOnly,
      createHref: publicRegistrationHref("inscricoes", [role]),
    }));
  }

  it.each(["driver", "guardian"] as const)("mostra o link público para %s", (role) => {
    const html = renderRegistration(role);
    expect(html).toContain('href="/inscricao"');
    expect(html).toContain("Inscrever-se pelo site");
    expect(html).not.toContain("Nova inscrição");
    expect(html).not.toContain('aria-keyshortcuts="N"');
    expect(html).not.toContain("<kbd>N</kbd>");
  });

  it("mantém o botão e o atalho para a organização com acesso de escrita", () => {
    const html = renderRegistration("organization");
    expect(html).toContain("Nova inscrição");
    expect(html).toContain('aria-keyshortcuts="N"');
    expect(html).not.toContain('href="/inscricao"');
  });

  it("respeita o acesso somente leitura da organização", () => {
    const html = renderRegistration("organization", true);
    expect(html).not.toContain("Nova inscrição");
    expect(html).not.toContain('href="/inscricao"');
  });
});
