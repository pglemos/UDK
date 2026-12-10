/**
 * Acesso à tabela `drivers`. Conta logada só lê direto as colunas públicas; CPF, contato,
 * nascimento e saúde vêm de `rpc("drivers_full")`, que devolve apenas as fichas do próprio
 * piloto ou, para a equipe, as da temporada que ela administra.
 */

/** Mesma lista do GRANT em supabase/migrations/20261210201000_drivers_pii_so_dono_e_equipe.sql. */
export const DRIVER_PUBLIC_COLUMNS = [
  "id",
  "profile_id",
  "season_id",
  "category_id",
  "slug",
  "full_name",
  "sport_name",
  "number",
  "avatar_url",
  "hero_image_url",
  "team_name",
  "city",
  "bio",
  "previous_position",
  "public_profile",
  "status",
  "created_at",
  "updated_at",
  "deleted_at",
].join(",");

/** Completa cada piloto da lista com a ficha completa, quando a conta tem direito a ela. */
export function mergeDriverDetails<T extends { id?: unknown }>(list: T[], details: T[]): T[] {
  const byId = new Map(details.map((row) => [row.id, row]));
  return list.map((row) => ({ ...row, ...byId.get(row.id) }));
}
