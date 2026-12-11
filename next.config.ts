import type { NextConfig } from 'next'

// Safe browser protections for every page: HTTPS only, no file-type guessing, less address leakage.
// Stricter ones (Content-Security-Policy, framing limits) can break embeds and widgets, so the Cyber Center
// reports them as advice instead of switching them on blindly.
const nextConfig: NextConfig = {
  output: 'standalone',
  poweredByHeader: false,
  async headers() {
    return [{
      source: '/:path*',
      headers: [
        { key: 'Strict-Transport-Security', value: 'max-age=31536000' },
        { key: 'X-Content-Type-Options', value: 'nosniff' },
        { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
      ],
    }]
  },
}

export default nextConfig
