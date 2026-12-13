/** @type {import('next').NextConfig} */
const securityHeaders = [
  // RSVP tokens live in the URL: never leak them via Referer to Waze/Maps/fonts.
  { key: 'Referrer-Policy', value: 'no-referrer' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
  { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains' },
  { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
];
export default {
  transpilePackages: ['@wedo/shared'],
  serverExternalPackages: ['pg'],
  // shared package uses NodeNext-style '.js' specifiers that point at .ts sources
  webpack: (config) => {
    config.resolve.extensionAlias = { '.js': ['.ts', '.tsx', '.js'] };
    return config;
  },
  async headers() {
    return [
      { source: '/:path*', headers: securityHeaders },
      { source: '/r/:token*', headers: [{ key: 'Cache-Control', value: 'private, no-store' }] },
    ];
  },
};
