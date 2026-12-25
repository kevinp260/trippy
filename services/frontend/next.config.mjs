/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  distDir: process.env.NODE_ENV === "development" ? ".next-dev" : ".next",
  output: "standalone",
  // Addresses under /api/proxy end in a slash, like Django's. Next would answer
  // each with a redirect to the one without, so every read went twice.
  skipTrailingSlashRedirect: true,
};

export default nextConfig;
