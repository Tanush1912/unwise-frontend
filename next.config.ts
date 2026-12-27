import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  eslint: {
    ignoreDuringBuilds: true,
  },
  // Every release removes the previous one's scripts, so a phone must never reuse an old page
  // without asking.
  headers: async () => [
    {
      source: "/((?!_next/|api/|.*\\..*).*)",
      headers: [{ key: "Cache-Control", value: "private, no-cache" }],
    },
  ],
};

export default nextConfig;
