import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // La imagen de Docker usa la salida autocontenida (docs/02, sección 7.2).
  output: "standalone",
  cacheComponents: true,
  partialPrefetching: true,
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
