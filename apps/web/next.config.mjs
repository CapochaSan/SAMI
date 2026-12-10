/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  transpilePackages: ["@sami/contracts"],
  distDir: process.env.NEXT_DIST_DIR || ".next"
};

export default nextConfig;
