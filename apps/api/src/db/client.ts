import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

/**
 * Abre a conexão com o Postgres. Devolve o `db` (Drizzle) e o `client` (postgres.js),
 * que serve para fechar a conexão no fim de scripts e testes: `await client.end()`.
 */
export function createDb(url: string) {
  // onnotice silencia avisos do Postgres como "extension already exists, skipping".
  const client = postgres(url, { onnotice: () => {} });
  const db = drizzle({ client, schema });
  return { db, client };
}

export type Db = ReturnType<typeof createDb>["db"];

/** O `tx` recebido dentro de db.transaction(async (tx) => ...). */
export type Transaction = Parameters<Parameters<Db["transaction"]>[0]>[0];

/** Funções que rodam tanto direto no banco quanto dentro de uma transação. */
export type DbOrTransaction = Db | Transaction;
