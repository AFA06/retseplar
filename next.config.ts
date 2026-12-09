import type { NextConfig } from "next";
import { ADMIN_LOGIN_ROUTE, adminLoginPath } from "./src/lib/admin-entry";

const isDev = process.env.NODE_ENV === "development";

/**
 * What the browser may load on our pages. Next.js needs inline scripts for hydration (and eval in
 * development), the rest is closed down: no plugins, no foreign forms, no framing of our pages, and
 * iframes only for the two video hosts creators can link.
 */
// The browser sends uploads straight to file storage, so that one origin is allowed for requests.
const storageOrigin = process.env.R2_ENDPOINT?.trim() || (process.env.R2_ACCOUNT_ID?.trim() ? `https://${process.env.R2_ACCOUNT_ID.trim()}.r2.cloudflarestorage.com` : "");

const csp = [
  "default-src 'self'",
  // 'wasm-unsafe-eval' lets the voice recogniser in cooking mode compile its WebAssembly; it does not allow eval().
  `script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'${isDev ? " 'unsafe-eval'" : ""}`,
  "worker-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  "media-src 'self' https:",
  "font-src 'self' data:",
  // Storage also serves the voice model to cooking mode, through a short-lived link.
  `connect-src 'self'${storageOrigin ? ` ${storageOrigin}` : ""}${isDev ? " ws: wss:" : ""}`,
  "frame-src https://www.youtube-nocookie.com https://player.vimeo.com",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  ...(isDev ? [] : ["upgrade-insecure-requests"]),
].join("; ");

/**
 * The voice recogniser's worker (cooking mode) runs on its own policy: a worker follows the headers of its own
 * script, not the page's. Its WebAssembly glue builds small call wrappers with new Function(), so it needs
 * 'unsafe-eval', which the pages never get. It has no DOM, loads nothing but its own WebAssembly, and talks
 * only to us and to file storage, where the model is.
 */
const voiceWorkerCsp = [
  "default-src 'none'",
  "script-src 'self' 'wasm-unsafe-eval' 'unsafe-eval'",
  `connect-src 'self'${storageOrigin ? ` ${storageOrigin}` : ""}`,
].join("; ");

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(self), geolocation=(), payment=(), usb=(), interest-cohort=()" },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  { key: "X-DNS-Prefetch-Control", value: "off" },
];

// Read at build time: changing ADMIN_LOGIN_PATH needs a new deploy.
const adminPath = adminLoginPath();
const privatePage = [
  { key: "Cache-Control", value: "no-store" },
  { key: "Referrer-Policy", value: "no-referrer" },
  { key: "X-Robots-Tag", value: "noindex, nofollow" },
];

const nextConfig: NextConfig = {
  async rewrites() {
    // The secret address shows the admin sign-in; the page checks the key again.
    return adminPath ? [{ source: `/${adminPath}`, destination: `${ADMIN_LOGIN_ROUTE}/${adminPath}` }] : [];
  },
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      // Every address but the voice recogniser's files gets the page policy. Two rules setting the same header do
      // not reliably override each other, so the two policies cover paths that never overlap.
      { source: "/((?!vosk/).*)", headers: [{ key: "Content-Security-Policy", value: csp }] },
      {
        source: "/vosk/:file*",
        headers: [
          { key: "Content-Security-Policy", value: voiceWorkerCsp },
          // These files change only with the package version; a day of caching is plenty.
          { key: "Cache-Control", value: "public, max-age=86400" },
        ],
      },
      {
        // Sign-in and recovery pages carry codes and ids in their URLs: never cache them or leak them in a Referer.
        source: "/auth/:path*",
        headers: [
          { key: "Cache-Control", value: "no-store" },
          { key: "Referrer-Policy", value: "no-referrer" },
        ],
      },
      // The secret address must never leak through a cache, a Referer or a search engine.
      ...(adminPath ? [{ source: `/${adminPath}`, headers: privatePage }] : []),
      { source: `${ADMIN_LOGIN_ROUTE}/:path*`, headers: privatePage },
      { source: "/admin/:path*", headers: privatePage },
    ];
  },
  poweredByHeader: false,
  // Lets a second browser origin (a separate cookie jar) be used against the dev server.
  allowedDevOrigins: ["127.0.0.1"],
  /* config options here */
  images: {
    // Creators link cover images from any https host.
    remotePatterns: [{ protocol: "https", hostname: "**" }],
    // Many visitors are on slow links to Vercel, so photos are kept small: AVIF where the browser takes it
    // (about half the size of WebP), and one quality for every image. Every requested quality is served as 60.
    formats: ["image/avif", "image/webp"],
    qualities: [60],
    // Uploads have their own ids and never change, so optimized copies can be kept for a month.
    minimumCacheTTL: 2678400,
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
