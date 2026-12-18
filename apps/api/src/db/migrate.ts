// Aplica as migrations SQL da pasta drizzle/ (as que ainda não foram aplicadas).
// Uso: bun run db:migrate
import { fileURLToPath } from "node:url";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import { createDb, type Db } from "./client";
import { databaseUrl } from "./env";

// fileURLToPath em vez de .pathname: lida com o "C:" do Windows e com acentos no caminho.
const migrationsFolder = fileURLToPath(new URL("../../drizzle", import.meta.url));

export async function runMigrations(db: Db) {
  await migrate(db, { migrationsFolder });
}

// Só executa quando o arquivo é rodado direto (não quando é importado pelos testes).
if (import.meta.main) {
  const { db, client } = createDb(databaseUrl);
  await runMigrations(db);
  await client.end();
  console.log("Migrations aplicadas.");
}
