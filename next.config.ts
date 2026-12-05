import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["bullmq", "ioredis"],
  // PDF uploads go through a server action; allow up to 10 MB plus form overhead.
  experimental: { serverActions: { bodySizeLimit: "11mb" } },
};

export default nextConfig;
