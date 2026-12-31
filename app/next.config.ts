import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // 教材はリポジトリ直下の content/ から読み込む
  outputFileTracingRoot: new URL("..", import.meta.url).pathname,
  // 以前のページ(テーマ別・ステータス)のブックマークから来た人は、ゲームへ案内する
  redirects: async () => [
    { source: "/topics/:path*", destination: "/", permanent: false },
    { source: "/status", destination: "/", permanent: false },
  ],
};

export default nextConfig;
