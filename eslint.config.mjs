// Config base do ESLint (flat config), usada por packages/shared e apps/api.
// O apps/web tem a própria config, que acrescenta as regras do Next/React.
import js from "@eslint/js";
import prettier from "eslint-config-prettier";
import { defineConfig, globalIgnores } from "eslint/config";
import tseslint from "typescript-eslint";

export default defineConfig([
  globalIgnores(["**/node_modules/", "**/.next/", "**/dist/", "**/.turbo/", "**/next-env.d.ts"]),
  js.configs.recommended,
  tseslint.configs.recommended,
  // Desliga regras de estilo que brigariam com o Prettier (o Prettier cuida da formatação).
  prettier,
]);
