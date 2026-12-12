import type { NextConfig } from "next";

// STATIC_EXPORT=1 produces a fully static site for GitHub Pages.
// SITE_BASE_PATH sets the subpath for project Pages sites (e.g. /repo-name).
const isExport = process.env.STATIC_EXPORT === "1";
const basePath = isExport ? process.env.SITE_BASE_PATH || undefined : undefined;

const nextConfig: NextConfig = {
  ...(isExport ? { output: "export" as const } : {}),
  ...(basePath ? { basePath } : {}),
  distDir: process.env.NEXT_DIST_DIR || ".next",
  transpilePackages: ["@avigenx/shared"],
  images: {
    unoptimized: isExport,
    remotePatterns: [
      { protocol: "https", hostname: "**" },
      { protocol: "http", hostname: "localhost" },
    ],
  },
};

export default nextConfig;
