import { createApp } from "./app";

const app = createApp();
const port = Number(process.env.PORT ?? 3333);

console.log(`API ouvindo em http://localhost:${port}`);

// O Bun sobe o servidor HTTP a partir deste export default.
export default {
  port,
  fetch: app.fetch,
};
