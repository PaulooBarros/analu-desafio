// Operações destrutivas usadas por seed, reset e testes. Nunca chamar em produção.
import { sql } from "drizzle-orm";
import type { Db, DbOrTransaction } from "./client";

/** Apaga todos os dados, mantendo as tabelas. */
export async function truncateAllTables(db: DbOrTransaction) {
  await db.execute(sql`
    TRUNCATE appointments, audit_log, blocks, working_hours, professionals, services, clinics
    RESTART IDENTITY CASCADE
  `);
}

/** Apaga todas as tabelas e o histórico de migrations do Drizzle (fica um banco vazio). */
export async function dropAllTables(db: Db) {
  await db.execute(sql`DROP SCHEMA IF EXISTS public CASCADE`);
  await db.execute(sql`DROP SCHEMA IF EXISTS drizzle CASCADE`);
  await db.execute(sql`CREATE SCHEMA public`);
}

/** Trava para scripts destrutivos: recusa rodar com NODE_ENV=production. */
export function assertNotProduction(scriptName: string) {
  if (process.env.NODE_ENV === "production") {
    throw new Error(`${scriptName} apaga dados e não roda com NODE_ENV=production`);
  }
}
