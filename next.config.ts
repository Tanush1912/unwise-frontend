import type { NextConfig } from "next";

const originOf = (address?: string) => (address ? new URL(address).origin : "")
const SERVER = originOf(process.env.NEXT_PUBLIC_BACKEND_URL)
const STORE = originOf(process.env.NEXT_PUBLIC_SUPABASE_URL)

/**
 * Where the app may load from and send to. Next writes scripts into the pages, and phones keep those, so
 * 'unsafe-inline' has to stay. The emoji and PDF parts need blob: and WebAssembly.
 */
const policy = (canBeFramed: boolean) =>
  [
    "default-src 'self'",
    `script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'${process.env.NODE_ENV === "development" ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    "font-src 'self' data:",
    `img-src 'self' blob: data: ${STORE} https://*.googleusercontent.com`,
    `media-src 'self' blob: ${STORE}`,
    `connect-src 'self' blob: data: ${SERVER} ${STORE} ${STORE.replace(/^http/, "ws")}`,
    "worker-src 'self' blob:",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
    ...(canBeFramed ? [] : ["frame-ancestors 'none'"]),
  ].join("; ")

const nextConfig: NextConfig = {
  poweredByHeader: false,
  eslint: {
    ignoreDuringBuilds: true,
  },
  // Pages hold no data of their own, so one that was open a moment ago needs no trip to the server.
  experimental: { staleTimes: { dynamic: 300, static: 300 } },
  // Every release removes the previous one's scripts, so a phone must never reuse an old page
  // without asking.
  headers: async () => [
    {
      source: "/:path*",
      headers: [
        { key: "Content-Security-Policy", value: policy(false) },
        { key: "Strict-Transport-Security", value: "max-age=31536000" },
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        { key: "Permissions-Policy", value: "camera=(self), microphone=(self), geolocation=()" },
      ],
    },
    {
      // Other websites may show the demo, which has nobody's data.
      source: "/:path*",
      has: [{ type: "query", key: "demo", value: "true" }],
      headers: [{ key: "Content-Security-Policy", value: policy(true) }],
    },
    {
      source: "/((?!_next/|api/|.*\\..*).*)",
      headers: [{ key: "Cache-Control", value: "private, no-cache" }],
    },
  ],
};

export default nextConfig;
