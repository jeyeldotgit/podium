import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  devIndicators: false,
  serverExternalPackages: ["@lmnr-ai/lmnr"],
  cacheComponents: true,
  partialPrefetching: true,
};

export default nextConfig;
