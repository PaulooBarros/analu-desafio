import { createApp } from "./app";
import { systemClock } from "./clock";
import { createDb } from "./db/client";
import { databaseUrl } from "./db/env";

const { db } = createDb(databaseUrl);
const app = createApp({ db, clock: systemClock });
const port = Number(process.env.PORT ?? 3333);

console.log(`API ouvindo em http://localhost:${port} (docs em http://localhost:${port}/docs)`);

// O Bun sobe o servidor HTTP a partir deste export default.
export default {
  port,
  fetch: app.fetch,
};
