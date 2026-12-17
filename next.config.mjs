/** @type {import('next').NextConfig} */
const nextConfig = {
  poweredByHeader: false,
  // The NDA PDF is built on the server with @react-pdf/renderer, which needs to run as a plain Node package.
  serverExternalPackages: ['@react-pdf/renderer'],
  // Fonts and logo the NDA PDF reads from disk (lib/nda/pdf.tsx) must ship with the server functions.
  outputFileTracingIncludes: {
    '/setkani/**': ['./lib/nda/fonts/*', './lib/nda/oppo-logo.png'],
    '/admin/setkani/**': ['./lib/nda/fonts/*', './lib/nda/oppo-logo.png'],
  },
};

export default nextConfig;
