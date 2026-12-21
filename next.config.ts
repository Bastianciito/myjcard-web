import type { NextConfig } from "next";

import { apiInternalUrl } from "./src/lib/env";

const nextConfig: NextConfig = {
  output: "standalone",
  poweredByHeader: false,
  reactStrictMode: true,
  images: { unoptimized: true },
  outputFileTracingExcludes: {
    "*": [
      "**/node_modules/sharp/**",
      "**/node_modules/@img/**",
      "**/node_modules/.pnpm/sharp@*/**",
      "**/node_modules/.pnpm/@img+*/**",
    ],
  },
  agentRules: false,
  experimental: { agentUpgrade: false },
  async rewrites() {
    if (process.env.NODE_ENV !== "development") {
      return [];
    }
    return [
      {
        source: "/api/:path*",
        destination: `${apiInternalUrl(process.env)}/api/:path*`,
      },
    ];
  },
};

export default nextConfig;
