// Códigos de erro do Postgres que a aplicação trata.
// Lista completa: https://www.postgresql.org/docs/16/errcodes-appendix.html
export const PG_EXCLUSION_VIOLATION = "23P01";
export const PG_CHECK_VIOLATION = "23514";

/**
 * Extrai o código de erro do Postgres (ex.: "23P01") de um erro lançado numa query.
 * O Drizzle embrulha o erro do driver; o original fica em `cause`, por isso a busca na cadeia.
 */
export function postgresErrorCode(error: unknown): string | undefined {
  let current: unknown = error;
  while (current instanceof Error) {
    if ("code" in current && typeof current.code === "string") {
      return current.code;
    }
    current = current.cause;
  }
  return undefined;
}
