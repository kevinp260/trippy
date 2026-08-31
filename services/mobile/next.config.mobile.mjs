/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  // No Node server ships with the app, so every route is emitted as static
  // HTML and Capacitor serves it from the device. The bundle lands in `out/`.
  output: "export",

  // The optimizer is a server feature. Only three files use next/image.
  images: { unoptimized: true },

  // Capacitor's local server resolves a directory to its index.html, so
  // directory-style URLs are what the WebView can actually serve.
  trailingSlash: true,
};

export default nextConfig;
