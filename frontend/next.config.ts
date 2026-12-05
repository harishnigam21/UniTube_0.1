import type { NextConfig } from "next";
import { PHASE_PRODUCTION_BUILD } from "next/constants";

const config: NextConfig = {
  reactStrictMode: false,
  poweredByHeader: false,
  // Media is served directly or through UniTube's still-thumbnail route.
  images: { unoptimized: true },
  async headers() {
    return [{
      source: "/:path*",
      headers: [
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        { key: "X-Frame-Options", value: "SAMEORIGIN" },
        { key: "Content-Security-Policy", value: "frame-ancestors 'self'" },
      ],
    }];
  },
};

export default function nextConfig(phase: string): NextConfig {
  if (phase === PHASE_PRODUCTION_BUILD) {
    const value = process.env.NEXT_PUBLIC_BACKEND_HOST;
    const url = value && value === value.trim() && URL.canParse(value) ? new URL(value) : null;
    if (!url || !["http:", "https:"].includes(url.protocol) ||
        url.username || url.password || url.search || url.hash) {
      throw new Error("Set NEXT_PUBLIC_BACKEND_HOST to the browser-facing HTTP(S) API base URL before building.");
    }
  }

  return config;
}
