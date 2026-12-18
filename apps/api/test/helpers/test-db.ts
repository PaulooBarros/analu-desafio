// Banco de teste: um banco separado (analu_test) no mesmo Postgres do docker compose.
//
// - prepareTestDatabase(): cria o banco se não existir, apaga tudo e reaplica as migrations.
//   Roda uma vez por execução da suíte, então o banco de teste sempre reflete as migrations atuais.
// - truncateAll(): limpa os dados entre um teste e outro.
import { sql } from "drizzle-orm";
import postgres from "postgres";
import { createDb } from "../../src/db/client";
import { testDatabaseUrl } from "../../src/db/env";
import { postgresErrorCode } from "../../src/db/errors";
import { runMigrations } from "../../src/db/migrate";

export const { db: testDb, client: testClient } = createDb(testDatabaseUrl);

let prepared: Promise<void> | undefined;

export function prepareTestDatabase(): Promise<void> {
  prepared ??= recreateTestDatabase();
  return prepared;
}

async function recreateTestDatabase() {
  await createDatabaseIfMissing();
  // Apaga as tabelas e o histórico de migrations do Drizzle (schema "drizzle").
  await testDb.execute(sql`DROP SCHEMA IF EXISTS public CASCADE`);
  await testDb.execute(sql`DROP SCHEMA IF EXISTS drizzle CASCADE`);
  await testDb.execute(sql`CREATE SCHEMA public`);
  await runMigrations(testDb);
}

async function createDatabaseIfMissing() {
  const url = new URL(testDatabaseUrl);
  const databaseName = url.pathname.slice(1);
  // CREATE DATABASE precisa de uma conexão com outro banco: usa o "postgres", que sempre existe.
  url.pathname = "/postgres";
  const admin = postgres(url.toString(), { onnotice: () => {} });
  try {
    const rows = await admin`SELECT 1 FROM pg_database WHERE datname = ${databaseName}`;
    if (rows.length === 0) {
      await admin.unsafe(`CREATE DATABASE "${databaseName}"`);
    }
  } finally {
    await admin.end();
  }
}

export async function truncateAll() {
  await testDb.execute(sql`
    TRUNCATE appointments, audit_log, blocks, working_hours, professionals, services, clinics
    RESTART IDENTITY CASCADE
  `);
}

/** Espera que a promessa falhe com o código de erro do Postgres indicado. */
export async function expectPostgresError(promise: Promise<unknown>, code: string) {
  try {
    await promise;
  } catch (error) {
    if (postgresErrorCode(error) === code) return;
    throw new Error(`esperava erro ${code} do Postgres, veio: ${String(error)}`);
  }
  throw new Error(`esperava erro ${code} do Postgres, mas a operação deu certo`);
}
