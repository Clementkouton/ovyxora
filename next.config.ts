import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // pdfjs-dist est chargé en runtime Node (extraction de texte des CV) :
  // il ne doit pas être empaqueté par Turbopack.
  serverExternalPackages: ["pdfjs-dist"],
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
