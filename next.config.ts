import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // E2E runs build into their own directory so they never share a cache with
  // (or get served by) a `next dev` session.
  distDir: process.env.NEXT_DIST_DIR || ".next",
};

export default nextConfig;
