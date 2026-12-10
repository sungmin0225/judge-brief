"use client";

import { useMemo, useState } from "react";
import { buildBriefMarkdown, briefFileName } from "@/lib/markdown";
import { formatScore } from "@/lib/scoring";
import type { Aggregation, Analysis, AnalyzeMode } from "@/lib/types";
import { IconAlert, IconCheck, IconDownload, IconFile } from "./icons";
import { Badge, CopyButton, RankBadge } from "./ui";

const TABS = ["총평", "수상 사유서", "팀별 요약", "피드백 메일", "마크다운"] as const;
type Tab = (typeof TABS)[number];

export function BriefTabs({
  title,
  aggregation,
  analysis,
  mode,
  model,
  notice,
}: {
  title: string;
  aggregation: Aggregation;
  analysis: Analysis;
  mode: AnalyzeMode;
  model: string;
  notice?: string;
}) {
  const [tab, setTab] = useState<Tab>("총평");
  const [emailTeam, setEmailTeam] = useState<string>(analysis.emails[0]?.team ?? "");

  const markdown = useMemo(
    () => buildBriefMarkdown({ title, aggregation, analysis, mode, model }),
    [title, aggregation, analysis, mode, model],
  );

  const activeEmail =
    analysis.emails.find((email) => email.team === emailTeam) ?? analysis.emails[0];

  const downloadMarkdown = () => {
    const blob = new Blob([markdown], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = briefFileName(title);
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    URL.revokeObjectURL(url);
  };

  return (
    <section className="overflow-hidden rounded-2xl border border-line bg-surface">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3">
        <div className="flex items-center gap-2">
          <h2 className="text-sm font-semibold tracking-tight">심사 브리프</h2>
          <Badge tone={mode === "demo" ? "neutral" : "brand"}>
            {mode === "claude" ? `클로드 ${model}` : mode === "claude-pro" ? "클로드 Pro 응답" : "규칙 기반 데모"}
          </Badge>
        </div>
        <div className="flex items-center gap-2">
          <CopyButton text={markdown} label="브리프 전체 복사" />
          <button
            type="button"
            onClick={downloadMarkdown}
            className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 transition hover:bg-slate-50"
          >
            <IconDownload className="h-3.5 w-3.5" />
            .md 저장
          </button>
        </div>
      </div>

      {notice ? (
        <div className="flex items-start gap-2 border-b border-amber-200/70 bg-warn-soft px-4 py-2.5 text-[11.5px] leading-relaxed text-amber-900/80">
          <IconAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-warn" />
          <span>{notice}</span>
        </div>
      ) : null}

      <div className="border-b border-line px-2">
        <div className="flex gap-1 overflow-x-auto">
          {TABS.map((item) => (
            <button
              key={item}
              type="button"
              onClick={() => setTab(item)}
              className={`relative shrink-0 px-3 py-2.5 text-[12.5px] font-medium transition-colors ${
                tab === item ? "text-brand-ink" : "text-muted hover:text-slate-700"
              }`}
              aria-pressed={tab === item}
            >
              {item}
              {tab === item ? (
                <span className="absolute inset-x-2 bottom-0 h-0.5 rounded-full bg-brand" />
              ) : null}
            </button>
          ))}
        </div>
      </div>

      <div className="p-4 sm:p-5">
        {tab === "총평" ? (
          <div>
            <h3 className="text-lg font-semibold tracking-tight text-ink">
              {analysis.overall.headline}
            </h3>
            <p className="mt-2 text-[13.5px] leading-7 text-slate-600">
              {analysis.overall.summary}
            </p>
            <div className="mt-5 grid gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-line bg-slate-50/60 p-3.5">
                <div className="mb-2 text-[11px] font-semibold tracking-wide text-slate-500">
                  눈에 띈 점
                </div>
                <ul className="space-y-2">
                  {analysis.overall.highlights.map((item) => (
                    <li key={item} className="flex items-start gap-2 text-[12.5px] leading-6 text-slate-700">
                      <IconCheck className="mt-1 h-3.5 w-3.5 shrink-0 text-emerald-500" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="rounded-xl border border-amber-200 bg-warn-soft p-3.5">
                <div className="mb-2 text-[11px] font-semibold tracking-wide text-warn">
                  확인이 필요한 점
                </div>
                <ul className="space-y-2">
                  {analysis.overall.cautions.map((item) => (
                    <li key={item} className="flex items-start gap-2 text-[12.5px] leading-6 text-amber-900/85">
                      <IconAlert className="mt-1 h-3.5 w-3.5 shrink-0 text-warn" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        ) : null}

        {tab === "수상 사유서" ? (
          <div className="space-y-3">
            {analysis.awards.map((award) => {
              const team = aggregation.teams.find((entry) => entry.team === award.team);
              return (
                <article key={`${award.rank}-${award.team}`} className="rounded-xl border border-line p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <RankBadge rank={award.rank} />
                      <h3 className="text-sm font-semibold tracking-tight">{award.team}</h3>
                      {team ? (
                        <span className="tnum text-xs text-muted">
                          평균 {formatScore(team.average)}점
                        </span>
                      ) : null}
                    </div>
                    <CopyButton text={`${award.team} ${award.rank}위\n\n${award.citation}\n\n발표 멘트: ${award.announcement}`} label="복사" />
                  </div>
                  <p className="mt-2.5 text-[13px] leading-7 text-slate-700">{award.citation}</p>
                  <div className="mt-3 rounded-lg bg-slate-50 px-3.5 py-2.5">
                    <div className="mb-1 text-[10.5px] font-semibold tracking-wide text-slate-400">
                      사회자 멘트
                    </div>
                    <p className="text-[12.5px] leading-6 text-slate-700">{award.announcement}</p>
                  </div>
                </article>
              );
            })}
            {analysis.awards.length === 0 ? (
              <p className="text-sm text-muted">수상팀 정보가 없습니다.</p>
            ) : null}
          </div>
        ) : null}

        {tab === "팀별 요약" ? (
          <div className="divide-y divide-line/70">
            {analysis.teams.map((feedback, index) => {
              const team = aggregation.teams.find((entry) => entry.team === feedback.team);
              return (
                <details key={feedback.team} className="group py-3" open={index === 0}>
                  <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      {team ? <RankBadge rank={team.rank} /> : null}
                      <span className="text-sm font-semibold">{feedback.team}</span>
                      {team ? (
                        <span className="tnum text-xs text-muted">
                          평균 {formatScore(team.average)}점 / 폭 {formatScore(team.range)}점
                        </span>
                      ) : null}
                    </div>
                    <span className="text-[11px] text-muted group-open:hidden">펼치기</span>
                    <span className="hidden text-[11px] text-muted group-open:inline">접기</span>
                  </summary>
                  <p className="mt-2 text-[12.5px] leading-6 text-slate-600">{feedback.note}</p>
                  <div className="mt-2.5 grid gap-3 sm:grid-cols-2">
                    <div>
                      <div className="mb-1 text-[10.5px] font-semibold tracking-wide text-emerald-600">
                        강점
                      </div>
                      <ul className="space-y-1.5">
                        {feedback.strengths.map((item) => (
                          <li key={item} className="flex items-start gap-1.5 text-[12px] leading-5 text-slate-600">
                            <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-emerald-400" />
                            <span>{item}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                    <div>
                      <div className="mb-1 text-[10.5px] font-semibold tracking-wide text-warn">
                        보완점
                      </div>
                      <ul className="space-y-1.5">
                        {feedback.improvements.map((item) => (
                          <li key={item} className="flex items-start gap-1.5 text-[12px] leading-5 text-slate-600">
                            <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-amber-400" />
                            <span>{item}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                </details>
              );
            })}
          </div>
        ) : null}

        {tab === "피드백 메일" ? (
          <div className="grid gap-4 md:grid-cols-[11rem_1fr]">
            <div className="flex gap-1.5 overflow-x-auto md:flex-col md:overflow-visible">
              {analysis.emails.map((email) => (
                <button
                  key={email.team}
                  type="button"
                  onClick={() => setEmailTeam(email.team)}
                  className={`shrink-0 rounded-lg px-2.5 py-1.5 text-left text-[12px] transition ${
                    activeEmail?.team === email.team
                      ? "bg-brand-soft font-semibold text-brand-ink"
                      : "text-slate-600 hover:bg-slate-50"
                  }`}
                >
                  {email.team}
                </button>
              ))}
            </div>
            <div>
              {activeEmail ? (
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-t-xl border border-b-0 border-line bg-slate-50/70 px-3.5 py-2.5">
                    <div className="min-w-0">
                      <div className="text-[10.5px] font-semibold tracking-wide text-slate-400">
                        제목
                      </div>
                      <div className="truncate text-[12.5px] font-medium text-slate-700">
                        {activeEmail.subject}
                      </div>
                    </div>
                    <div className="flex gap-2">
                      <CopyButton text={activeEmail.body} label="본문 복사" />
                      <CopyButton
                        text={`${activeEmail.subject}\n\n${activeEmail.body}`}
                        label="제목 포함"
                        variant="outline"
                      />
                    </div>
                  </div>
                  <pre className="max-h-[26rem] overflow-auto rounded-b-xl border border-line bg-white px-3.5 py-3 font-sans text-[12.5px] leading-7 whitespace-pre-wrap text-slate-700">
                    {activeEmail.body}
                  </pre>
                  <p className="mt-2 flex items-center gap-1.5 text-[11px] text-muted">
                    <IconFile className="h-3.5 w-3.5" />
                    점수와 강점, 보완점을 그대로 담았습니다. 발송 전 팀 이름과 순위 공개 범위를 확인하세요.
                  </p>
                </div>
              ) : (
                <p className="text-sm text-muted">메일 초안이 없습니다.</p>
              )}
            </div>
          </div>
        ) : null}

        {tab === "마크다운" ? (
          <div>
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <p className="text-[11.5px] text-muted">
                노션, 워드, 사내 위키에 그대로 붙일 수 있습니다. {markdown.length.toLocaleString("ko-KR")}자
              </p>
              <div className="flex gap-2">
                <CopyButton text={markdown} label="복사" variant="outline" />
                <button
                  type="button"
                  onClick={downloadMarkdown}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 transition hover:bg-slate-50"
                >
                  <IconDownload className="h-3.5 w-3.5" />
                  .md 저장
                </button>
              </div>
            </div>
            <pre className="max-h-[32rem] overflow-auto rounded-xl border border-line bg-slate-50/70 p-3.5 font-mono text-[11.5px] leading-6 whitespace-pre-wrap text-slate-700">
              {markdown}
            </pre>
          </div>
        ) : null}
      </div>
    </section>
  );
}
