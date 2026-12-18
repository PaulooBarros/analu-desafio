// Preload dos testes (bunfig.toml). Todos os arquivos de teste rodam no mesmo processo e
// compartilham a conexão com o banco de teste: ela é fechada uma vez só, depois de todos.
import { afterAll } from "bun:test";
import { testClient } from "./helpers/test-db";

afterAll(() => testClient.end());
