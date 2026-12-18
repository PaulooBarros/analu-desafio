// URLs de conexão. O padrão bate com o docker-compose.yml, então funciona sem .env.
// O Bun carrega o .env da pasta automaticamente, se existir.

export const databaseUrl =
  process.env.DATABASE_URL ?? "postgres://analu:analu@localhost:5432/analu";

/** Banco separado para os testes de integração (é truncado entre testes). */
export const testDatabaseUrl =
  process.env.TEST_DATABASE_URL ?? "postgres://analu:analu@localhost:5432/analu_test";
