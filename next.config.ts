import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  devIndicators: false, // no floating "N" badge in dev — cleaner demo
  // read at runtime via fs: scheme rules / other-help JSON, and the seeded SQLite DB built in vercel-build
  outputFileTracingIncludes: {
    "/**/*": ["./data/schemes/**/*.json"],
  },
  // older browsers and link-preview bots ask for /favicon.ico directly
  async rewrites() {
    return [{ source: "/favicon.ico", destination: "/logo.png" }];
  },
};

export default nextConfig;
