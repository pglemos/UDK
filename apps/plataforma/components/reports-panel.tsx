"use client";

import { useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { Download, FileSpreadsheet, LoaderCircle } from "lucide-react";

type ReportsPanelProps = {
  client: SupabaseClient;
};

const PAGE_SIZE = 1000;

const reports = [
  { key: "drivers", label: "Pilotos", description: "Cadastro esportivo e homologação" },
  { key: "registrations", label: "Inscrições", description: "Protocolos, etapas, valores e situação" },
  { key: "payments", label: "Financeiro", description: "Cobranças PIX, análise e reembolsos" },
  { key: "documents", label: "Documentos", description: "Situação documental sem baixar arquivos privados" },
  { key: "results", label: "Resultados", description: "Versões, publicação e homologação" },
  { key: "standings", label: "Classificação", description: "Pontos e posições por versão" },
  { key: "penalties", label: "Penalidades", description: "Efeito, situação e visibilidade" },
  { key: "appeals", label: "Recursos", description: "Protocolos e decisões" },
  { key: "checkins", label: "Credenciamento", description: "Presença de cada piloto por etapa" },
  { key: "kart_assignments", label: "Karts", description: "Kart sorteado por piloto e corrida" },
  { key: "laps", label: "Voltas", description: "Volta a volta de todas as corridas" },
  { key: "audit_events", label: "Auditoria", description: "Histórico imutável de alterações" },
] as const;

const privateColumns = new Set([
  "deleted_at",
  "original_path",
  "proof_path",
  "file_path",
  "signature_path",
]);

function safeSpreadsheetValue(value: unknown): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "number" && !Number.isFinite(value)) return "";
  const normalized = typeof value === "object" ? JSON.stringify(value) : String(value);
  return /^[=+\-@\t\r\n]/.test(normalized) ? `'${normalized}` : normalized;
}

function escapeCsv(value: unknown): string {
  const normalized = safeSpreadsheetValue(value);
  return `"${normalized.replaceAll('"', '""')}"`;
}

export function sanitizeReportRows(
  table: string,
  rows: Record<string, unknown>[],
): Record<string, unknown>[] {
  return rows.map((row) =>
    Object.fromEntries(
      Object.entries(row).filter(([column]) => {
        if (privateColumns.has(column)) return false;
        if (table === "audit_events" && column === "actor_ip") return false;
        return true;
      }),
    ),
  );
}

export function createCsv(rows: Record<string, unknown>[]): string {
  if (rows.length === 0) return "";
  const columns = Array.from(new Set(rows.flatMap((row) => Object.keys(row))));
  const header = columns.map(escapeCsv).join(";");
  const body = rows.map((row) => columns.map((column) => escapeCsv(row[column])).join(";")).join("\n");
  return `\uFEFF${header}\n${body}`;
}

async function loadCompleteReport(
  client: SupabaseClient,
  table: string,
): Promise<Record<string, unknown>[]> {
  const rows: Record<string, unknown>[] = [];
  let offset = 0;

  while (true) {
    // Pilotos têm dados pessoais: a exportação sai das fichas que a conta pode ver.
    const source = table === "drivers" ? client.rpc("drivers_full").select("*") : client.from(table).select("*");
    let query = source
      .order("created_at", { ascending: true })
      .order("id", { ascending: true })
      .range(offset, offset + PAGE_SIZE - 1);

    if (table !== "audit_events") {
      query = query.is("deleted_at", null);
    }

    const { data, error } = await query;
    if (error) throw error;
    const page = (data ?? []) as Record<string, unknown>[];
    rows.push(...page);

    if (page.length < PAGE_SIZE) break;
    offset += PAGE_SIZE;
  }

  return rows;
}

export function ReportsPanel({ client }: ReportsPanelProps) {
  const [loading, setLoading] = useState<string>();
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function exportReport(table: string, label: string) {
    setLoading(table);
    setError("");
    setNotice("");

    try {
      const rows = sanitizeReportRows(table, await loadCompleteReport(client, table));
      if (rows.length === 0) {
        setNotice(`O relatório ${label} não possui registros no escopo atual.`);
        return;
      }

      const blob = new Blob([createCsv(rows)], { type: "text/csv;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `udk-${table}-${new Date().toISOString().slice(0, 10)}.csv`;
      anchor.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 0);

      setNotice(`${rows.length} registro(s) exportado(s) em ${label}.`);
    } catch (reportError) {
      setError(reportError instanceof Error ? reportError.message : "Não foi possível gerar o relatório.");
    } finally {
      setLoading(undefined);
    }
  }

  return (
    <section className="reports-workspace">
      {error ? <div className="alert alert-error" role="alert">{error}</div> : null}
      {notice ? <div className="alert alert-success" role="status">{notice}</div> : null}

      <div className="report-grid">
        {reports.map((report) => (
          <article key={report.key} className="report-card">
            <FileSpreadsheet />
            <div>
              <h2>{report.label}</h2>
              <p>{report.description}</p>
            </div>
            <button
              className="button-secondary"
              type="button"
              onClick={() => void exportReport(report.key, report.label)}
              disabled={Boolean(loading)}
              aria-label={`Exportar ${report.label} em CSV`}
            >
              {loading === report.key ? <LoaderCircle className="spin" size={17} /> : <Download size={17} />}
              Exportar CSV
            </button>
          </article>
        ))}
      </div>
    </section>
  );
}
