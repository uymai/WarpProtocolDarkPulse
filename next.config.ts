import type { NextConfig } from 'next';

const isDev = process.env.NODE_ENV !== 'production';
// Local Firebase emulators (auth :9099, firestore :8080), only when enabled.
const emulatorHosts =
  process.env.NEXT_PUBLIC_USE_FIREBASE_EMULATOR === 'true'
    ? ' http://127.0.0.1:9099 http://127.0.0.1:8080 ws://127.0.0.1:8080'
    : '';

const securityHeaders = [
  // Prevent the page from being embedded in an iframe (clickjacking)
  { key: 'X-Frame-Options', value: 'DENY' },
  // Prevent MIME-type sniffing
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  // Only send referrer on same-origin requests
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  // Disable browser features not used by the app
  {
    key: 'Permissions-Policy',
    value: 'camera=(), microphone=(), geolocation=()',
  },
  // Force HTTPS for 1 year (only effective when deployed over HTTPS)
  {
    key: 'Strict-Transport-Security',
    value: 'max-age=31536000; includeSubDomains',
  },
  // Content Security Policy:
  // - default-src self
  // - Firebase SDK needs wss: for Firestore real-time and https: for auth/API
  // - Fonts loaded from fonts.gstatic.com
  {
    key: 'Content-Security-Policy',
    value: [
      "default-src 'self'",
      // Next.js inline scripts (strict-dynamic would be better but requires nonces)
      // `next dev` needs 'unsafe-eval' for React Refresh / source maps; never in production.
      `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ''}`,
      "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
      "font-src 'self' https://fonts.gstatic.com",
      // Firebase Firestore + Auth API calls
      `connect-src 'self' https://*.googleapis.com https://*.firebaseio.com wss://*.firebaseio.com${isDev ? ' ws:' : ''}${emulatorHosts}`,
      // Firebase Auth loads a helper iframe from the project's authDomain
      "frame-src 'self' https://*.firebaseapp.com",
      "img-src 'self' data:",
      "frame-ancestors 'none'",
    ].join('; '),
  },
];

const nextConfig: NextConfig = {
  reactStrictMode: true,
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: securityHeaders,
      },
    ];
  },
};

export default nextConfig;
