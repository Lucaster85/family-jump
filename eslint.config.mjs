import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "dist/**",
    "playwright-report/**",
    "test-results/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
  ]),
  // src/core es lógica de negocio pura: no importa Next, React ni la interfaz.
  {
    files: ["src/core/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: ["next", "next/*", "next-*", "next-*/*"],
              message: "src/core no puede importar Next: es lógica pura (docs/02, sección 2).",
            },
            {
              group: ["react", "react/*", "react-dom", "react-dom/*"],
              message: "src/core no puede importar React: es lógica pura.",
            },
            {
              group: ["@/ui", "@/ui/*", "@/modules", "@/modules/*", "@/app", "@/app/*"],
              message: "src/core no puede importar de src/ui, src/modules ni src/app.",
            },
            {
              group: ["**/ui", "**/ui/*", "**/modules", "**/modules/*", "**/app", "**/app/*"],
              message: "src/core no puede importar de src/ui, src/modules ni src/app.",
            },
          ],
        },
      ],
    },
  },
  // Las piezas básicas de shadcn/ui (Radix, cva, íconos) solo se importan dentro de src/ui:
  // las pantallas usan los componentes de `@/ui`, nunca arman los suyos.
  {
    files: ["src/**/*.{ts,tsx}"],
    ignores: ["src/ui/**"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: [
                "radix-ui",
                "radix-ui/*",
                "@radix-ui/*",
                "class-variance-authority",
                "lucide-react",
              ],
              message:
                "Las piezas básicas de la interfaz solo se importan dentro de src/ui. Usá los componentes de @/ui (los íconos, con icons).",
            },
            {
              group: [
                "@/ui/primitives",
                "@/ui/primitives/*",
                "**/ui/primitives",
                "**/ui/primitives/*",
              ],
              message:
                "Las piezas básicas de shadcn/ui solo se importan dentro de src/ui. Usá el componente de @/ui.",
            },
          ],
        },
      ],
    },
  },
  // withTransaction es la única forma de abrir una transacción (D16).
  {
    files: ["src/**/*.{ts,tsx}", "scripts/**/*.ts"],
    ignores: ["src/core/db/transaction.ts"],
    rules: {
      "no-restricted-properties": [
        "error",
        {
          property: "transaction",
          message:
            "Abrí las transacciones con withTransaction (src/core/db/transaction.ts): es la única forma.",
        },
      ],
    },
  },
  // Solo src/core/env.ts lee process.env.
  {
    files: ["**/*.{ts,tsx,js,mjs}"],
    ignores: ["src/core/env.ts", "tests/**", "*.config.*"],
    rules: {
      "no-restricted-syntax": [
        "error",
        {
          selector: "MemberExpression[object.name='process'][property.name='env']",
          message:
            "No leas process.env: usá getEnv() de src/core/env.ts, el único lugar que lo lee.",
        },
      ],
    },
  },
]);

export default eslintConfig;
