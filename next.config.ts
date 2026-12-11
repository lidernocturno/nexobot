import type { NextConfig } from "next";
import { execFileSync } from "node:child_process";
import packageJson from "./package.json";

function buildCommit(): string {
  try {
    return execFileSync("git", ["rev-parse", "--short=12", "HEAD"], { encoding: "utf8" }).trim();
  } catch {
    return "unknown";
  }
}

const nextConfig: NextConfig = {
  env: {
    NEXOBOT_BUILD_COMMIT: buildCommit(),
    NEXOBOT_BUILD_VERSION: packageJson.version,
  },
  turbopack: {
    root: __dirname,
  },
  // pdfkit reads its .afm font metrics files from disk relative to its own
  // package directory at runtime. If Next bundles it into the server chunk,
  // that relative path breaks (ENOENT looking for node_modules/pdfkit/...
  // inside the bundle). Keeping it external makes it a normal require() so
  // its own path resolution works.
  serverExternalPackages: ["pdfkit"],
  experimental: {
    // Lets /admin/layout.tsx call forbidden() from next/navigation to
    // return a real HTTP 403 (rendered via app/admin/forbidden.tsx) for
    // authenticated-but-non-admin users, instead of a 200 with "denied" copy.
    authInterrupts: true,
  },
};

export default nextConfig;
