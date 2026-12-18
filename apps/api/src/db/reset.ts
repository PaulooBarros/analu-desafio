// Recria o banco de desenvolvimento do zero: apaga as tabelas, aplica as migrations e o seed.
// Uso: bun run db:reset
import { systemClock } from "../clock";
import { createDb } from "./client";
import { databaseUrl } from "./env";
import { assertNotProduction, dropAllTables } from "./maintenance";
import { runMigrations } from "./migrate";
import { seed } from "./seed";

assertNotProduction("db:reset");

const { db, client } = createDb(databaseUrl);
await dropAllTables(db);
await runMigrations(db);
await seed(db, systemClock);
await client.end();

console.log("Banco recriado: migrations e seed aplicados.");
