import { defineConfig } from "drizzle-kit";
import { databaseUrl } from "./src/db/env";

// Usado só pelo drizzle-kit (gerar migrations a partir do schema). Não roda em produção.
export default defineConfig({
  dialect: "postgresql",
  schema: "./src/db/schema.ts",
  out: "./drizzle",
  dbCredentials: { url: databaseUrl },
});
