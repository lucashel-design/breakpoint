import type { NextConfig } from "next";

const dev = process.env.NODE_ENV !== "production";

// Content Security Policy (ADR 015). The browser only runs and loads what
// comes from our own origin. Trade-off: Next.js and React inline small
// scripts and styles; nonces would allow them one by one, but a nonce makes
// every page dynamic and switches off the static shells of Cache Components.
// React escapes all output and the app never injects raw HTML, so
// 'unsafe-inline' is the accepted cost.
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${dev ? " 'unsafe-eval'" : ""}`, // dev: React debugging needs eval
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self'",
  `connect-src 'self'${dev ? " ws:" : ""}`, // dev: hot reload websocket
  "worker-src 'self' blob:", // the upload preparation Web Worker
  "object-src 'none'",
  "base-uri 'self'",
  // The sign-in form posts to our Server Action, which redirects to GitHub.
  "form-action 'self' https://github.com",
  "frame-ancestors 'none'",
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: csp },
  // Older browsers that ignore frame-ancestors: never inside an iframe.
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()" },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
];

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  poweredByHeader: false,
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
  turbopack: {
    // This folder is the project root. Without it, Next.js looks upward and
    // finds an unrelated package-lock.json in the home folder.
    root: import.meta.dirname,
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
