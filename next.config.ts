import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  allowedDevOrigins: ["thryeveos.thryeve.com", "127.0.0.1", "localhost"],
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
