import createNextIntlPlugin from 'next-intl/plugin';

import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: '**',
      },
      {
        protocol: 'http',
        hostname: '**',
      },
    ],
  },
  /* config options here */
  experimental: {
    // The proxy (`src/proxy.ts`) runs on the reading materials upload too, to require a session there, and it cuts
    // a request body past this size (10 MB by default). An upload may carry a file of `DOCUMENT_MAX_BYTES` (10 MiB)
    // plus the multipart boundaries and text fields, so the limit leaves 1 MiB above it; a larger file reaches the
    // API whole up to here and answers `DOCUMENT_TOO_LARGE` instead of a cut body.
    proxyClientMaxBodySize: '11mb',
  },
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      '*.css': {
        loaders: ['@tailwindcss/turbopack'],
        as: '*.css',
      },
    },
  },
};

const withNextIntl = createNextIntlPlugin();

export default withNextIntl(nextConfig);
