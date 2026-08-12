import js from "@eslint/js";
import tseslint from "typescript-eslint";
import { defineConfig, globalIgnores } from "eslint/config";

// Paquete compartido, sin Next.js — usamos las reglas base recomendadas
// de ESLint + typescript-eslint en vez de eslint-config-next (que
// asume convenciones de una app Next.js que este paquete no tiene).
export default defineConfig([
  js.configs.recommended,
  ...tseslint.configs.recommended,
  globalIgnores(["dist/**", "node_modules/**"]),
]);
