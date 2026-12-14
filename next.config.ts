import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Docker builds opt in; ordinary/Vercel builds must not copy local env files.
  output: process.env.BUILD_STANDALONE === "1" ? "standalone" : undefined,
  poweredByHeader: false,
  productionBrowserSourceMaps: false,
  allowedDevOrigins: ["127.0.0.1"],
  images: {
    // Never let the public optimizer cache permission-checked API responses.
    localPatterns: [
      { pathname: "/images/**", search: "" },
      { pathname: "/branding/**", search: "" },
      { pathname: "/_next/static/media/**", search: "" },
    ],
  },
  serverExternalPackages: ['playwright-core'],
  outputFileTracingIncludes: {
    '/**': ['./node_modules/**/playwright-core/browsers.json'],
    '/api/admin/**/*': ['./public/branding/**/*', './public/images/**/*'],
    '/api/admin/{archive,workflows}/**': ['./.next/static/chunks/*.css', './.next/static/media/*.woff2'],
  },
  outputFileTracingExcludes:{'*':['./.onboarding/**/*','./backups/**/*','./.media/**/*']},
  async headers() {
    const preview = process.env.VERCEL_ENV === "preview"
      ? [
          {
            source: "/:path*",
            headers: [
              { key: "X-Robots-Tag", value: "noindex, nofollow, noarchive" },
            ],
          },
        ]
      : [];
    return [
      {source:'/:path*',headers:[
        {key:'X-Content-Type-Options',value:'nosniff'},
        {key:'X-Frame-Options',value:'DENY'},
        {key:'Referrer-Policy',value:'strict-origin-when-cross-origin'},
        {key:'Permissions-Policy',value:'camera=(), microphone=(), geolocation=()'},
        {key:'Content-Security-Policy',value:[
          "frame-ancestors 'none'",
          "base-uri 'self'",
          "object-src 'none'",
          "form-action 'self'",
          "frame-src 'self' blob: https://www.youtube-nocookie.com https://www.youtube.com https://maps.google.com https://www.google.com",
          // The App Router and theme initialization emit inline scripts.
          `script-src 'self' 'unsafe-inline' https://www.youtube.com https://s.ytimg.com${process.env.NODE_ENV === 'development' ? " 'unsafe-eval'" : ""}`,
        ].join('; ')},
        ...(process.env.VERCEL_ENV==='production'||(process.env.NODE_ENV==='production'&&process.env.VERCEL_ENV!=='preview')?[{key:'Strict-Transport-Security',value:'max-age=31536000'}]:[]),
      ]},
      ...preview,
      {
        source: "/api/media/:path*",
        headers: [
          { key: "Cache-Control", value: "private, no-store" },
          { key: "Content-Security-Policy", value: "default-src 'none'; sandbox; frame-ancestors 'none'; base-uri 'none'; form-action 'none'" },
        ],
      },
      ...["/account", "/admin/:path*", "/security/:path*", "/onboarding", "/admin-preview/:path*", "/en/account", "/bn/account", "/api/portal", "/en/admin/:path*", "/bn/admin/:path*", "/en/security", "/bn/security", "/en/security/:path*", "/bn/security/:path*", "/en/onboarding", "/bn/onboarding", "/api/auth/:path*", "/api/security/:path*", "/en/admin-preview/:path*", "/bn/admin-preview/:path*", "/api/admin/:path*"].map(source => ({
        source,
        headers: [
          { key: "X-Robots-Tag", value: "noindex, nofollow, noarchive" },
          { key: "Cache-Control", value: "private, no-store" },
        ],
      })),
      {
        source: "/branding/:asset([a-z0-9-]+\\.[a-f0-9]+\\.(?:png|webp))",
        headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }],
      },
    ];
  },
  experimental: {
    agentFeedback: true,
    agentUpgrade: "security",
  },
  cacheComponents: true,
  partialPrefetching: true,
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
