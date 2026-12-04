import type { NextConfig } from "next";

const maxMb = Number(process.env.MAX_UPLOAD_MB || 15);

const config: NextConfig = {
  serverExternalPackages: ["exceljs", "mammoth", "unpdf", "pdf-lib"],
  experimental: { serverActions: { bodySizeLimit: `${maxMb + 1}mb` } },
  outputFileTracingIncludes: { "/api/versions/[id]/export": ["./assets/**"] },
  async headers() {
    return [{ source: "/(.*)", headers: [
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "X-Frame-Options", value: "DENY" },
      { key: "Referrer-Policy", value: "same-origin" },
    ] }];
  },
};
export default config;
