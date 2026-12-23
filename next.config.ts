import type { NextConfig } from 'next';
import { LOCALES } from './src/i18n/locales.ts';

const prefixes = LOCALES.filter((locale) => locale !== 'en').join('|');

const config: NextConfig = {
  poweredByHeader: false,
  outputFileTracingRoot: import.meta.dirname,
  serverExternalPackages: ['@electric-sql/pglite', 'pg'],
  // Each page exists once. /fr/parts shows /parts, and src/proxy.ts tells it which language to speak.
  rewrites: async () => ({
    beforeFiles: [{ source: `/:language(${prefixes})/:path*`, destination: '/:path*' }], afterFiles: [], fallback: [],
  }),
  typescript: { ignoreBuildErrors: false },
};
export default config;
