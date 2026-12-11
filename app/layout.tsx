import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "JudgeBrief | 해커톤 심사 브리프 에이전트",
  description:
    "심사 점수 표를 올리면 팀별 집계, 심사위원 편차 점검, 수상 사유서, 참가팀 피드백 메일 초안까지 자동으로 만듭니다.",
  keywords: ["해커톤", "심사", "브리프", "Claude API", "Next.js", "JudgeBrief"],
  authors: [{ name: "sungmin0225" }],
  robots: { index: false, follow: false },
  openGraph: {
    title: "JudgeBrief | 해커톤 심사 브리프 에이전트",
    description:
      "심사 점수 표를 올리면 발표용 브리프와 피드백 메일 초안을 만들어 줍니다.",
    type: "website",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ko">
      <body className="min-h-screen font-sans">
        <link rel="preconnect" href="https://cdn.jsdelivr.net" crossOrigin="anonymous" />
        <link
          rel="stylesheet"
          precedence="default"
          href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css"
        />
        {children}
      </body>
    </html>
  );
}
