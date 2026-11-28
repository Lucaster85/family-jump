import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // La imagen de Docker usa la salida autocontenida (docs/02, sección 7.2).
  output: "standalone",
  // Los temas de la ayuda son archivos Markdown que se leen en el servidor: tienen que viajar en la imagen.
  outputFileTracingIncludes: { "/admin/ayuda/[tema]": ["./src/content/help/**/*"] },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
