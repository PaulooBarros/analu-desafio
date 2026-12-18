// Config oficial do Next (React, hooks, acessibilidade, Core Web Vitals) + TypeScript.
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTypescript from "eslint-config-next/typescript";
import prettier from "eslint-config-prettier";
import { defineConfig, globalIgnores } from "eslint/config";

export default defineConfig([
  globalIgnores([".next/", "next-env.d.ts"]),
  ...nextVitals,
  ...nextTypescript,
  prettier,
]);
