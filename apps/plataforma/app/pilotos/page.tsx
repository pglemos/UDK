import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Download } from "lucide-react";
import { DriverPoster, EditorialEmpty } from "../../components/race/editorial-primitives";
import { RaceShell } from "../../components/race/race-shell";
import { PageHero, RacePagination, SearchField } from "../../components/race/ui";
import { getCategories, getDriversPage, parsePositiveInt } from "../../lib/public-data";
import { officialResultPdf } from "../../lib/official-result-links";

export const metadata: Metadata = {
  title: "Pilotos",
  description: "Pilotos da temporada UDK 2026.",
  alternates: { canonical: "/pilotos" },
};

function param(value: string | string[] | undefined, fallback = ""): string {
  return Array.isArray(value) ? (value[0] ?? fallback) : (value ?? fallback);
}

export default async function DriversPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const page = parsePositiveInt(params.page, 1, 500);
  const category = param(params.categoria, "geral");
  const query = param(params.q);
  const order = param(params.ordem, "points");
  const sort = order === "name" ? "name" : order === "position" ? "position" : "points";
  const [drivers, categories] = await Promise.all([
    getDriversPage({ page, pageSize: 12, category, query, sort }),
    getCategories(),
  ]);

  return (
    <RaceShell showMobileCta={false}>
      <main id="conteudo" tabIndex={-1} className="udk-page tg-internal-page">
        <PageHero
          index="04"
          eyebrow="Quem constrói o grid"
          title="Pilotos"
          description="Conheça os pilotos e acompanhe o desempenho na temporada."
          compact
        />

        <section className="tg-drivers-directory">
          <div className="race-container">
            <h2 className="sr-only">Encontre seu piloto</h2>

            <p className="tg-directory-count" aria-live="polite">
              {drivers.meta.totalItems}{" "}
              {drivers.meta.totalItems === 1 ? "piloto publicado" : "pilotos publicados"}
            </p>

            <form
              className="udk-toolbar tg-toolbar"
              action="/pilotos"
              aria-label="Filtros de pilotos"
            >
              <SearchField defaultValue={query} placeholder="Buscar piloto" />
              <select name="categoria" defaultValue={category} aria-label="Categoria">
                <option value="geral">Todas as categorias</option>
                {categories.map((item) => (
                  <option value={item.slug} key={item.slug}>
                    {item.name}
                  </option>
                ))}
              </select>
              <select name="ordem" defaultValue={order} aria-label="Ordenação">
                <option value="points">Mais pontos</option>
                <option value="position">Classificação</option>
                <option value="name">Nome</option>
              </select>
              <button className="race-button race-button-primary" type="submit">
                Aplicar filtros
              </button>
            </form>

            {drivers.items.length ? (
              <section className="tg-driver-directory-grid" aria-label="Pilotos">
                {drivers.items.map((driver, index) => (
                  <DriverPoster driver={driver} index={index} key={driver.slug} />
                ))}
              </section>
            ) : (
              <EditorialEmpty
                index="04"
                title="Nenhum piloto corresponde à busca."
                description="Ajuste o nome, categoria ou ordenação para voltar ao grid publicado."
                action={{ href: "/pilotos", label: "Ver todos os pilotos" }}
              />
            )}

            <RacePagination
              meta={drivers.meta}
              basePath="/pilotos"
              params={{
                categoria: category,
                ordem: order,
                q: query || undefined,
                page: String(page),
              }}
            />
            <section className="tg-driver-documents" aria-label="Documentos oficiais">
              <h2>Documentos oficiais</h2>
              <div className="tg-official-pdf-links" aria-label="PDFs oficiais por corrida">
                {[
                  { href: officialResultPdf.etapa5Endurance, label: "5ª etapa · Final Endurance" },
                  { href: officialResultPdf.etapa4Corrida1, label: "4ª etapa · Corrida 1" },
                  { href: officialResultPdf.etapa4Corrida2, label: "4ª etapa · Corrida 2" },
                  { href: officialResultPdf.etapa3Corrida1, label: "3ª etapa · Corrida 1" },
                  { href: officialResultPdf.etapa3Corrida2, label: "3ª etapa · Corrida 2" },
                ].map(({ href, label }) => (
                  <a
                    className="race-button race-button-outline is-light"
                    href={href}
                    download
                    key={href}
                  >
                    {label} <Download aria-hidden="true" />
                  </a>
                ))}
                <a
                  className="race-button race-button-outline is-light"
                  href={officialResultPdf.endurance}
                  download
                >
                  1ª etapa · Endurance <Download aria-hidden="true" />
                </a>
                <a
                  className="race-button race-button-outline is-light"
                  href={officialResultPdf.corrida1}
                  download
                >
                  2ª etapa · Corrida 1 <Download aria-hidden="true" />
                </a>
                <a
                  className="race-button race-button-outline is-light"
                  href={officialResultPdf.corrida2}
                  download
                >
                  2ª etapa · Corrida 2 <Download aria-hidden="true" />
                </a>
              </div>
            </section>
          </div>
        </section>
      </main>
    </RaceShell>
  );
}
