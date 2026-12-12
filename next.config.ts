import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  reactCompiler: true,
  serverExternalPackages: ['pdfmake', 'exceljs'],
  experimental: {
    turbopackRustReactCompiler: true,
    turbopackGc: true,
  },
};

export default nextConfig;
