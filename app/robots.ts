/**
 * 이 파일이 하는 일
 * 행사 운영 도구이므로 검색엔진 수집을 막습니다.
 * 필요한 환경변수: 없음
 */

import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: "*", disallow: "/" }],
  };
}
