const NDA_FILES = ['./lib/nda/fonts/*', './lib/nda/oppo-logo.png', './node_modules/pdfkit/js/standard-fonts/**/*', './node_modules/pdfkit/js/data/*'];

/** @type {import('next').NextConfig} */
const nextConfig = {
  poweredByHeader: false,
  // The NDA PDF is built on the server with @react-pdf/renderer, which needs to run as a plain Node package.
  serverExternalPackages: ['@react-pdf/renderer'],
  // Files the NDA PDF reads at run time must ship with the server functions: our fonts and logo
  // (lib/nda/pdf.tsx), and pdfkit's built-in Helvetica, which it loads by a path the file tracer cannot see.
  outputFileTracingIncludes: {
    '/setkani/**': NDA_FILES,
    '/admin/setkani/**': NDA_FILES,
  },
};

export default nextConfig;
