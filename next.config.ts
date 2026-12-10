/**
 * 이 파일이 하는 일
 * Next.js 보안 헤더를 설정합니다.
 * 모든 경로에 iframe 삽입 금지, 리퍼러 제한, MIME 스니핑 차단을 걸고
 * 검색엔진 수집도 막습니다. 화면이 하나뿐이라 예외 경로는 두지 않습니다.
 * 필요한 환경변수: 없음
 */

import type { NextConfig } from "next";

const securityHeaders = [
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "same-origin" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Robots-Tag", value: "noindex, nofollow" },
];

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;
