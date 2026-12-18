import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // O pacote shared é publicado como TypeScript cru; o Next precisa compilá-lo.
  transpilePackages: ["@analu/shared"],
};

export default nextConfig;
