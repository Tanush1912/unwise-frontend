import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  eslint: {
    ignoreDuringBuilds: true,
  },
  // Pages hold no data of their own, so one that was open a moment ago needs no trip to the server.
  experimental: { staleTimes: { dynamic: 300, static: 300 } },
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
