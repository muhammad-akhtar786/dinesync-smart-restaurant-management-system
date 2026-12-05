import type { NextConfig } from "next";
import type { RemotePattern } from "next/dist/shared/lib/image-config";

const remotePatterns: RemotePattern[] = [
  {
    protocol: "http",
    hostname: "localhost",
    port: "3001",
  },
  {
    protocol: "https",
    hostname: "lh3.googleusercontent.com",
  },
];

const configuredApiUrl = process.env.NEXT_PUBLIC_API_URL;
if (configuredApiUrl) {
  try {
    const parsed = new URL(configuredApiUrl);
    const protocol = parsed.protocol.replace(":", "");
    if (
      (protocol === "http" || protocol === "https") &&
      parsed.hostname !== "localhost"
    ) {
      remotePatterns.push({
        protocol,
        hostname: parsed.hostname,
        ...(parsed.port ? { port: parsed.port } : {}),
      });
    }
  } catch {
    // Ignore malformed NEXT_PUBLIC_API_URL during config load.
  }
}

const nextConfig: NextConfig = {
  turbopack: {
    root: process.cwd(),
  },
  images: {
    remotePatterns,
  },
};

export default nextConfig;
