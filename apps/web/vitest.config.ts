import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [react()],
  resolve: {
    // Mesmo alias "@/..." do tsconfig. fileURLToPath lida com acentos e com o "C:" do Windows.
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  test: {
    environment: "jsdom",
    // globals: true expõe test/expect/afterEach; o Testing Library usa o afterEach global
    // para desmontar os componentes entre um teste e outro.
    globals: true,
    setupFiles: ["./vitest.setup.ts"],
    include: ["src/**/*.test.{ts,tsx}"],
  },
});
