import { JudgeBriefApp } from "@/components/JudgeBriefApp";
import { IconGithub } from "@/components/icons";

function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 border-b border-line/80 bg-white/85 backdrop-blur">
      <div className="mx-auto flex h-15 max-w-7xl items-center justify-between px-5 sm:px-6">
        <div className="flex items-center gap-2.5">
          <span className="grid h-8 w-8 place-items-center rounded-[10px] bg-ink text-white">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-4 w-4" aria-hidden="true">
              <path d="M5 18V9" strokeLinecap="round" />
              <path d="M12 18V5" strokeLinecap="round" />
              <path d="M19 18v-6" strokeLinecap="round" />
            </svg>
          </span>
          <div className="flex items-baseline gap-2">
            <span className="text-[15px] font-semibold tracking-tight">JudgeBrief</span>
            <span className="hidden text-[11px] text-muted sm:inline">심사 브리프 에이전트</span>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <span className="hidden text-[11px] text-muted sm:inline">v0.1</span>
          <a
            href="https://github.com/sungmin0225/judge-brief"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-white px-2.5 py-1.5 text-[11.5px] font-medium text-slate-600 transition hover:bg-slate-50"
          >
            <IconGithub className="h-3.5 w-3.5" />
            GitHub
          </a>
        </div>
      </div>
    </header>
  );
}

function SiteFooter() {
  return (
    <footer className="border-t border-line bg-white">
      <div className="mx-auto flex max-w-7xl flex-col gap-2 px-5 py-8 text-[11.5px] text-muted sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <p>
          JudgeBrief는 해커톤 운영자를 위한 심사 브리프 도구입니다. 화면의 샘플 데이터는 모두
          가상이며 실제 기업, 고객사, 참가팀과 무관합니다.
        </p>
        <p className="shrink-0">
          Next.js 16 / Tailwind CSS 4 / Claude API
        </p>
      </div>
    </footer>
  );
}

export default function Home() {
  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />
      <main className="flex-1">
        <JudgeBriefApp />
      </main>
      <SiteFooter />
    </div>
  );
}
