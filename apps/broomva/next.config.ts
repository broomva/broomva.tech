import type { NextConfig } from "next";
import { withSentryConfig } from "@sentry/nextjs";

import { buildContentSecurityPolicy } from "./lib/security/content-security-policy";
import {
  AGENT_WORKSPACES_DECK_SOURCE,
  agentWorkspacesFrameHeaders,
} from "./lib/security/agent-workspaces-framing";

const contentSecurityPolicy = buildContentSecurityPolicy();

const nextConfig: NextConfig = {
  typedRoutes: true,
  cacheComponents: true,
  skipTrailingSlashRedirect: true,
  transpilePackages: [
    "@broomva/billing",
    "@broomva/conformance",
    "@broomva/database",
    "@broomva/deploy",
    "@broomva/tenant",
  ],

  async rewrites() {
    return [
      { source: "/llms.txt", destination: "/api/llms" },
      { source: "/llms-full.txt", destination: "/api/llms-full" },
      // Stainless-style: append .md to any content URL to get the raw markdown.
      { source: "/writing/:slug.md", destination: "/api/md/writing/:slug" },
      { source: "/projects/:slug.md", destination: "/api/md/projects/:slug" },
      { source: "/notes/:slug.md", destination: "/api/md/notes/:slug" },
      { source: "/prompts/:slug.md", destination: "/api/md/prompts/:slug" },
      // lifegw's default `auth.jwks_url` points at `/api/auth/jwks.json`
      // (see `core/life/crates/life-runtime/lifegw/src/config.rs`). The
      // Neon Auth catch-all `[...path]` ate the literal-folder version
      // because Next.js routes folders-with-dots through the catch-all,
      // so we serve the JWKS from `/api/auth/jwks` and rewrite the
      // canonical `.json` URL in.
      { source: "/api/auth/jwks.json", destination: "/api/auth/jwks" },
      // Blog media is committed under public/ and served by the Vercel CDN at
      // /images/..., /audio/..., and /video/.... Do not rewrite those paths
      // to /api/assets — a rewrite would send them through a function instead
      // of the CDN, and that function used to proxy the retired Lago service.
    ];
  },

  async redirects() {
    return [
      // Profile aliases — single canonical /profile
      { source: "/cv", destination: "/profile", permanent: true },
      { source: "/resume", destination: "/profile", permanent: true },
      { source: "/about", destination: "/profile", permanent: true },
      { source: "/carlos", destination: "/profile", permanent: true },
      // Writing canonicalization — /blog folds into /writing
      { source: "/blog", destination: "/writing", permanent: true },
      { source: "/blog/:slug", destination: "/writing/:slug", permanent: true },
      // Renamed post — the "hawthorne" codename was dropped
      {
        source: "/writing/forking-houston-into-hawthorne",
        destination: "/writing/forking-houston",
        permanent: true,
      },
    ];
  },

  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          {
            key: "Strict-Transport-Security",
            value: "max-age=31536000; includeSubDomains",
          },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(self), geolocation=()",
          },
          {
            key: "Referrer-Policy",
            value: "strict-origin-when-cross-origin",
          },
          {
            key: "Content-Security-Policy",
            value: contentSecurityPolicy,
          },
        ],
      },
      {
        source: AGENT_WORKSPACES_DECK_SOURCE,
        headers: agentWorkspacesFrameHeaders,
      },
      {
        // Static file response served by the Vercel CDN from public/.
        // A day of fresh cache plus a week of stale-while-revalidate keeps
        // large media on the CDN. The URL is not content-hashed, so this is
        // revalidatable rather than immutable: replacing a file in a later
        // deploy can update. The proxy matcher skips these extensions, so an
        // auth redirect is not what gets cached.
        source: "/images/:path*",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=86400, stale-while-revalidate=604800",
          },
        ],
      },
      {
        // Narration files are large (10+ MB). Same CDN policy as images.
        source: "/audio/:path*",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=86400, stale-while-revalidate=604800",
          },
        ],
      },
      {
        // Video parallels audio.
        source: "/video/:path*",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=86400, stale-while-revalidate=604800",
          },
        ],
      },
      // CORS on /api/* is now handled by `middleware.ts` (dynamic Origin
      // echo against an allowlist). Static headers can only emit a single
      // `Access-Control-Allow-Origin` value, which can't serve both
      // broomva.tech and additional first-party callers like the
      // broomva.github.io OSS demos.
    ];
  },

  outputFileTracingExcludes: {
    // Keep blog media out of every serverless bundle. Vercel still deploys
    // public/ as static CDN assets; tracing would copy hundreds of MiB of
    // audio, images, and video into each function.
    "*": ["./public/audio/**", "./public/images/**", "./public/video/**"],
  },
  // /api/ask (the "Ask Carlos" double, BRO-3994) reads the build-generated
  // public/agent-knowledge.json from disk (lib/twin/knowledge.ts). The file
  // is generated outside the module graph, so list it explicitly rather
  // than rely on the tracer; a self-fetch fallback would hit Bot Protection.
  outputFileTracingIncludes: {
    "/api/ask": ["./public/agent-knowledge.json"],
  },
  experimental: {
    optimizePackageImports: [
      "react-tweet",
      "echarts-for-react",
      "lucide-react",
      "motion",
      "recharts",
      "sonner",
      "cmdk",
      "date-fns",
      "fuse.js",
      "shiki",
      "streamdown",
      "@streamdown/code",
      "@streamdown/math",
      "@streamdown/mermaid",
      "@radix-ui/react-accordion",
      "@radix-ui/react-alert-dialog",
      "@radix-ui/react-avatar",
      "@radix-ui/react-checkbox",
      "@radix-ui/react-collapsible",
      "@radix-ui/react-dialog",
      "@radix-ui/react-dropdown-menu",
      "@radix-ui/react-hover-card",
      "@radix-ui/react-icons",
      "@radix-ui/react-label",
      "@radix-ui/react-popover",
      "@radix-ui/react-progress",
      "@radix-ui/react-scroll-area",
      "@radix-ui/react-select",
      "@radix-ui/react-separator",
      "@radix-ui/react-slider",
      "@radix-ui/react-slot",
      "@radix-ui/react-switch",
      "@radix-ui/react-tabs",
      "@radix-ui/react-toggle",
      "@radix-ui/react-toggle-group",
      "@radix-ui/react-tooltip",
      "@dnd-kit/core",
      "@dnd-kit/modifiers",
      "@dnd-kit/sortable",
      "@dnd-kit/utilities",
      "lexical",
      "@lexical/code",
      "@lexical/link",
      "@lexical/list",
      "@lexical/markdown",
      "@lexical/react",
      "@lexical/rich-text",
      "codemirror",
      "@codemirror/lang-javascript",
      "@codemirror/lang-python",
      "@codemirror/state",
      "@codemirror/view",
      "@codemirror/theme-one-dark",
    ],
  },
  serverExternalPackages: ["pino", "pino-pretty"],
  images: {
    formats: ["image/avif", "image/webp"],
    // Next.js 16 requires explicit qualities; default is [75].
    // optimizeProseImages in lib/content.ts emits q=80 URLs, which would
    // otherwise be rejected by Vercel with INVALID_IMAGE_OPTIMIZE_REQUEST.
    qualities: [75, 80],
    remotePatterns: [
      {
        hostname: "avatar.vercel.sh",
      },
      {
        protocol: "https",
        hostname: "*.googleusercontent.com",
        pathname: "**",
      },
      {
        hostname: "avatars.githubusercontent.com",
      },
      {
        hostname: "*.public.blob.vercel-storage.com",
      },
      { hostname: "www.google.com" },
      {
        hostname: "models.dev",
      },
    ],
  },
};

export default withSentryConfig(nextConfig, {
  // Source map upload — reads SENTRY_AUTH_TOKEN, SENTRY_ORG, SENTRY_PROJECT from env
  silent: !process.env.CI,
  widenClientFileUpload: true,
  sourcemaps: {
    deleteSourcemapsAfterUpload: true,
  },
  disableLogger: true,
  automaticVercelMonitors: true,
});
