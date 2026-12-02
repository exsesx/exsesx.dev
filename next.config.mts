import { join } from "node:path";
import createMDX from "@next/mdx";
import type { NextConfig } from "next";
import { graphiteCodeThemes } from "./src/lib/blog-code-theme.mts";
import { buildContentSecurityPolicy } from "./src/lib/content-security-policy.mts";

const withMDX = createMDX({
  options: {
    remarkPlugins: ["remark-gfm"],
    rehypePlugins: [
      "rehype-slug",
      ["rehype-autolink-headings", { behavior: "wrap", properties: { className: ["heading-anchor"] } }],
      join(import.meta.dirname, "src/lib/rehype-diagrams.mts"),
      [
        "rehype-pretty-code",
        {
          keepBackground: false,
          theme: graphiteCodeThemes,
        },
      ],
    ],
  },
});

const nextConfig: NextConfig = {
  reactStrictMode: true,
  reactCompiler: true,
  typedRoutes: true,
  poweredByHeader: false,
  pageExtensions: ["js", "jsx", "mdx", "ts", "tsx"],
  experimental: {
    goRoutes: true,
    // On by default; kept explicit because it shipped a stale globals.css on Vercel in July 2026 (16.3 preview).
    // Re-tested on 16.5 Vercel previews with CSS-only and markup-only edits: both served fresh CSS.
    // If a deploy ever serves old styles, redeploy without the build cache, then set this to false.
    turbopackFileSystemCacheForBuild: true,
    useTypeScriptCli: true,
  },
  turbopack: {
    root: import.meta.dirname,
  },
  images: {
    formats: ["image/avif", "image/webp"],
  },
  allowedDevOrigins: ["[::1]", "127.0.0.1"],
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          {
            key: "Content-Security-Policy",
            value: buildContentSecurityPolicy(process.env),
          },
        ],
      },
      {
        source: "/fonts/:path*",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=31536000, immutable",
          },
        ],
      },
    ];
  },
};

export default withMDX(nextConfig);
