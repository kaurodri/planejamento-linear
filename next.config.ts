import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  headers: async () => [
    {
      source: "/:path*",
      headers: [
        // Nenhum outro site pode pôr o app em uma moldura para enganar cliques.
        {
          key: "Content-Security-Policy",
          value: "frame-ancestors 'self'; base-uri 'self'; object-src 'none'; form-action 'self'",
        },
        { key: "X-Content-Type-Options", value: "nosniff" },
        // Os filtros dos relatórios ficam no endereço, que não deve ir para outros sites.
        { key: "Referrer-Policy", value: "same-origin" },
      ],
    },
  ],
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
