import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { DRIVER_PUBLIC_COLUMNS, mergeDriverDetails } from "./driver-access";

describe("acesso a pilotos", () => {
  it("lê direto da tabela exatamente as colunas liberadas no banco", () => {
    const sql = readFileSync(
      resolve(__dirname, "../../../supabase/migrations/20261210201000_drivers_pii_so_dono_e_equipe.sql"),
      "utf8",
    );
    const granted = /grant select \(([^)]*)\) on public\.drivers to authenticated/s.exec(sql)?.[1] ?? "";
    expect(granted.split(",").map((column) => column.trim()).sort()).toEqual(DRIVER_PUBLIC_COLUMNS.split(",").sort());
  });

  it("não pede nenhum dado pessoal direto", () => {
    const columns = DRIVER_PUBLIC_COLUMNS.split(",");
    for (const hidden of ["cpf", "whatsapp", "email", "birth_date", "emergency_contact_phone", "guardian_cpf", "allergies"]) {
      expect(columns).not.toContain(hidden);
    }
  });

  it("completa só as fichas que a conta recebeu", () => {
    const list: { id: string; name: string; cpf?: string }[] = [
      { id: "a", name: "Ana" },
      { id: "b", name: "Bia" },
    ];
    expect(mergeDriverDetails(list, [{ id: "b", name: "Bia", cpf: "123" }])).toEqual([
      { id: "a", name: "Ana" },
      { id: "b", name: "Bia", cpf: "123" },
    ]);
  });
});
