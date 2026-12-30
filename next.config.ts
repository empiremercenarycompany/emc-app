import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  experimental: {
    serverActions: {
      bodySizeLimit: "4.5mb",
    },
  },
  poweredByHeader: false,
  allowedDevOrigins: ["127.0.0.1"],
  async redirects() {
    return [
      { source: "/calendar", destination: "/schedule", permanent: true },
      { source: "/world/sirath", destination: "/sirath", permanent: false },
      { source: "/world/gazette", destination: "/gazette", permanent: false },
      { source: "/privacy", destination: "https://empiremercenarycompany.com/privacy", permanent: true },
      { source: "/terms", destination: "https://empiremercenarycompany.com/terms", permanent: true },
    ];
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }],
      },
      {
        source: "/sirath",
        headers: [{ key: "Cache-Control", value: "no-store" }],
      },
      {
        source: "/sirath/:path*",
        headers: [{ key: "Cache-Control", value: "no-store" }],
      },
      {
        source: "/dm/sirath",
        headers: [{ key: "Cache-Control", value: "no-store" }],
      },
      {
        source: "/dm/live",
        headers: [{ key: "Cache-Control", value: "no-store" }],
      },
      {
        source: "/dm/live/:path*",
        headers: [{ key: "Cache-Control", value: "no-store" }],
      },
      {
        source: "/api/dm/:path*",
        headers: [{ key: "Cache-Control", value: "no-store" }],
      },
      {
        source: "/images/:path*",
        headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }],
      },
      {
        source: "/fonts/:path*",
        headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }],
      },
      {
        source: "/brand/:path*",
        headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }],
      },
      {
        source: "/sw.js",
        headers: [
          { key: "Cache-Control", value: "no-cache" },
          { key: "Service-Worker-Allowed", value: "/" },
        ],
      },
    ];
  },
};

export default nextConfig;
