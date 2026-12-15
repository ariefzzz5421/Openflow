import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  async redirects() {
    return [
      // Danger Scanner page retired 2026-12-16 — Profile Search replaces it.
      { source: "/scanner", destination: "/profile-search", permanent: false },
    ];
  },
};

export default nextConfig;
