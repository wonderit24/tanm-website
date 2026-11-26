import type { NextConfig } from "next";

// Browser calls go to /backend/* on the web origin and are proxied to the API.
// This keeps the refresh-token cookie first-party (same site) and avoids CORS for normal requests.
const API_URL = process.env.API_URL ?? "http://localhost:4000/api/v1";

// Baseline browser protections for every page. A full Content-Security-Policy is intentionally NOT set here:
// Next.js needs per-request nonces for it to work with inline scripts. See docs/SECURITY.md "Unresolved".
const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
  { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" },
];

const nextConfig: NextConfig = {
  // Keep generated Next.js agent instructions out of this small preview source tree.
  agentRules: false,
  poweredByHeader: false,
  async rewrites() {
    return [{ source: "/backend/:path*", destination: `${API_URL}/:path*` }];
  },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;
