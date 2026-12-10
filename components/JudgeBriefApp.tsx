"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { parseScoreTable } from "@/lib/parse";
import { aggregateRows, formatScore } from "@/lib/scoring";
import { EXAMPLE_TABLE, SAMPLE_CSV, SAMPLE_TITLE } from "@/lib/sample-data";
import type { Analysis, AnalyzePayload, AnalyzeResponse } from "@/lib/types";
import { BriefTabs } from "./BriefTabs";
import { ClaudeProPanel } from "./ClaudeProPanel";
import { DataInputPanel, type ParseStatus } from "./DataInputPanel";
import { JudgeTable, RankingTable, StatCards } from "./Overview";
import { TeamCards } from "./TeamCards";
import { IconAlert, IconArrow, IconKey, IconSparkle, IconSpinner } from "./icons";
import { Badge, SectionTitle } from "./ui";

type ServerStatus = {
  serverKeyConfigured: boolean;
  model: string;
};

const HERO_PREVIEW = [
  { team: "팀 루프", average: 90.5, width: 90.5 },
  { team: "팀 백지", average: 89.5, width: 89.5 },
  { team: "팀 온도", average: 83, width: 83 },
  { team: "팀 나침반", average: 78.8, width: 78.8, warn: true },
];

export function JudgeBriefApp() {
  const [title, setTitle] = useState(SAMPLE_TITLE);
  const [rawText, setRawText] = useState("");
  const [fileName, setFileName] = useState<string | null>(null);
  const [apiKey, setApiKey] = useState("");
  const [result, setResult] = useState<AnalyzeResponse | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [analyzeError, setAnalyzeError] = useState<string | null>(null);
  const [serverStatus, setServerStatus] = useState<ServerStatus | null>(null);

  const inputSectionRef = useRef<HTMLDivElement>(null);
  const resultRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/analyze")
      .then((response) => (response.ok ? response.json() : null))
      .then((data: ServerStatus | null) => {
        if (!cancelled && data) setServerStatus(data);
      })
      .catch(() => {
        /* 상태 확인은 실패해도 기능에 영향이 없습니다. */
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const status: ParseStatus = useMemo(() => {
    if (!rawText.trim()) return { kind: "empty" };
    try {
      const table = parseScoreTable(rawText);
      const aggregation = aggregateRows(table.rows);
      return { kind: "ok", table, aggregation };
    } catch (error) {
      return {
        kind: "error",
        message: error instanceof Error ? error.message : "표를 읽지 못했습니다.",
      };
    }
  }, [rawText]);

  const aggregation = status.kind === "ok" ? status.aggregation : null;

  /** 클로드 Pro 프롬프트와 API 요청이 같은 입력을 쓰도록 한 곳에서 만듭니다. */
  const payload = useMemo<AnalyzePayload | null>(() => {
    if (!aggregation) return null;
    return {
      title: title.trim() || "해커톤 본선 심사",
      scale: aggregation.scale,
      thresholds: aggregation.thresholds,
      judgeNames: aggregation.judgeNames,
      teams: aggregation.teams.map((team) => ({
        team: team.team,
        rank: team.rank,
        average: team.average,
        total: team.total,
        min: team.min,
        max: team.max,
        range: team.range,
        stdev: team.stdev,
        deviation: team.deviation,
        judgeCount: team.judgeCount,
        scores: team.scores,
      })),
      judges: aggregation.judges,
      overall: aggregation.overall,
    };
  }, [aggregation, title]);

  const resetResult = () => {
    setResult(null);
    setAnalyzeError(null);
  };

  const handleTextChange = (text: string) => {
    setRawText(text);
    if (fileName) setFileName(null);
    resetResult();
  };

  const handleFile = async (file: File) => {
    try {
      const text = await file.text();
      setRawText(text);
      setFileName(file.name);
      resetResult();
    } catch {
      setAnalyzeError("파일을 읽지 못했습니다. 다른 파일로 시도해 주세요.");
    }
  };

  const handleLoadSample = () => {
    setRawText(SAMPLE_CSV);
    setFileName("sample-scores.csv");
    setTitle(SAMPLE_TITLE);
    resetResult();
    window.setTimeout(() => {
      inputSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 30);
  };

  const handleClear = () => {
    setRawText("");
    setFileName(null);
    resetResult();
  };

  const runAnalyze = useCallback(
    async (demo = false) => {
      if (!payload) return;
      setAnalyzing(true);
      setAnalyzeError(null);
      try {
        const body: AnalyzePayload = {
          ...payload,
          demo,
          apiKey: apiKey.trim() ? apiKey.trim() : undefined,
        };

        const response = await fetch("/api/analyze", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(body),
        });

        const data = (await response.json()) as AnalyzeResponse & { error?: string };

        if (!response.ok || data.error) {
          setAnalyzeError(data.error ?? "브리프를 만들지 못했습니다.");
          return;
        }

        setResult(data);
        window.setTimeout(() => {
          resultRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
        }, 60);
      } catch {
        setAnalyzeError("네트워크 오류로 브리프를 만들지 못했습니다. 잠시 후 다시 시도해 주세요.");
      } finally {
        setAnalyzing(false);
      }
    },
    [payload, apiKey],
  );

  /** 클로드 Pro 답변을 붙여넣어 받은 결과를 대시보드에 반영합니다. */
  const handleApplyPro = useCallback((analysis: Analysis, warnings: string[]) => {
    setAnalyzeError(null);
    setResult({
      mode: "claude-pro",
      model: "",
      notice:
        warnings.length > 0
          ? `${warnings.join(" ")} 빠진 항목은 집계 값으로 다시 쓴 규칙 기반 문장입니다.`
          : undefined,
      analysis,
    });
    window.setTimeout(() => {
      resultRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 60);
  }, []);

  const hasServerKey = serverStatus?.serverKeyConfigured ?? false;
  const modeLabel = hasServerKey
    ? "서버 키 연결됨"
    : apiKey.trim()
      ? "브라우저 키 사용"
      : "Pro 복붙 사용 가능";

  return (
    <div>
      <section className="hero-glow relative overflow-hidden border-b border-line">
        <div className="grid-pattern absolute inset-0 opacity-50" aria-hidden="true" />
        <div className="relative mx-auto max-w-7xl px-5 pt-14 pb-12 sm:px-6 sm:pt-16">
          <div className="grid items-center gap-10 lg:grid-cols-[1.05fr_0.95fr]">
            <div>
              <div className="inline-flex items-center gap-2 rounded-full border border-line bg-white/80 px-3 py-1 text-[11px] font-medium text-slate-600 backdrop-blur">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                클로드 API / 클로드 Pro 복붙 지원
              </div>
              <h1 className="mt-5 text-[2.1rem] leading-[1.22] font-semibold tracking-tight sm:text-[2.9rem]">
                심사 점수는 표로,
                <br />
                브리프는 <span className="text-brand">3분</span> 만에.
              </h1>
              <p className="mt-5 max-w-xl text-[14.5px] leading-7 text-slate-600">
                해커톤 심사 표를 올리면 팀별 집계와 순위, 심사위원 간 편차 점검을 바로 계산합니다.
                이어서 클로드가 총평, 수상 사유서, 참가팀 피드백 메일 초안까지 작성합니다.
              </p>
              <p className="mt-2.5 max-w-xl text-[13px] leading-7 text-slate-600">
                API 키가 없어도 됩니다. 클로드 Pro 구독 중이라면 프롬프트를 복사해 붙여넣고, 받은
                답변을 다시 붙여넣는 방식으로 바로 쓸 수 있습니다.
              </p>
              <div className="mt-7 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={handleLoadSample}
                  className="inline-flex items-center gap-2 rounded-xl bg-ink px-4 py-2.5 text-sm font-medium text-white transition hover:bg-slate-800"
                >
                  <IconSparkle className="h-4 w-4" />
                  샘플 데이터로 체험하기
                </button>
                <button
                  type="button"
                  onClick={() =>
                    inputSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })
                  }
                  className="inline-flex items-center gap-2 rounded-xl border border-line bg-white px-4 py-2.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
                >
                  내 CSV 넣기
                  <IconArrow className="h-4 w-4" />
                </button>
              </div>
              <div className="mt-6 flex flex-wrap gap-x-5 gap-y-2 text-[11.5px] text-slate-500">
                <span>CSV 업로드 / 표 붙여넣기</span>
                <span>편차 자동 점검</span>
                <span>클로드 Pro 붙여넣기 지원</span>
                <span>수상 사유서와 메일 초안</span>
              </div>
            </div>

            <div className="hidden lg:block">
              <div className="rotate-[0.6deg] rounded-2xl border border-line bg-white/90 p-4 shadow-[0_18px_50px_-24px_rgba(20,22,31,0.35)] backdrop-blur">
                <div className="flex items-center justify-between border-b border-line pb-3">
                  <div>
                    <div className="text-[10.5px] font-medium text-slate-400">샘플 미리보기</div>
                    <div className="mt-0.5 text-[13px] font-semibold">2026 대학생 AI 서비스 해커톤 본선</div>
                  </div>
                  <Badge tone="brand">6팀 / 4명</Badge>
                </div>
                <div className="mt-3 space-y-2.5">
                  {HERO_PREVIEW.map((row, index) => (
                    <div key={row.team} className="flex items-center gap-2">
                      <span className="tnum w-4 text-[11px] text-slate-400">{index + 1}</span>
                      <span className="w-16 shrink-0 truncate text-[12px] font-medium text-slate-700">
                        {row.team}
                      </span>
                      <div className="h-1.5 flex-1 rounded-full bg-slate-100">
                        <div
                          className={`h-full rounded-full ${row.warn ? "bg-amber-400" : "bg-brand/80"}`}
                          style={{ width: `${row.width}%` }}
                        />
                      </div>
                      <span className="tnum w-9 text-right text-[11.5px] font-semibold text-slate-700">
                        {formatScore(row.average)}
                      </span>
                    </div>
                  ))}
                </div>
                <div className="mt-3 flex items-center justify-between border-t border-line pt-2.5 text-[11px]">
                  <span className="text-slate-500">편차 주의 2팀</span>
                  <span className="inline-flex items-center gap-1 font-medium text-warn">
                    <IconAlert className="h-3.5 w-3.5" />
                    확인 권장
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-7xl px-5 pb-20 sm:px-6">
        <div className="grid items-start gap-6 pt-8 lg:grid-cols-12">
          <div ref={inputSectionRef} className="space-y-4 lg:col-span-4 xl:col-span-3">
            <DataInputPanel
              rawText={rawText}
              fileName={fileName}
              title={title}
              status={status}
              onTextChange={handleTextChange}
              onFile={handleFile}
              onLoadSample={handleLoadSample}
              onClear={handleClear}
              onTitleChange={setTitle}
            />

            <section className="rounded-2xl border border-line bg-surface p-5">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-[11px] font-semibold tracking-[0.14em] text-brand">STEP 2</div>
                  <h2 className="mt-1 text-base font-semibold tracking-tight">브리프 만들기</h2>
                </div>
                <Badge tone={hasServerKey || apiKey.trim() ? "brand" : "neutral"}>{modeLabel}</Badge>
              </div>

              <p className="mt-2 text-[11.5px] leading-relaxed text-muted">
                API 키가 없어도 클로드 Pro 구독만으로 브리프를 만들 수 있습니다. 키가 있으면 아래에서
                한 번에 생성해도 됩니다.
              </p>

              <ClaudeProPanel payload={payload} onApply={handleApplyPro} />

              <div className="mt-4 border-t border-line/80 pt-3">
                <div className="text-[11px] font-semibold tracking-wide text-slate-500">
                  API 키로 바로 생성
                </div>
              </div>

              <details className="group mt-2 rounded-lg border border-line/80">
                <summary className="flex cursor-pointer list-none items-center justify-between px-3 py-2 text-[11.5px] font-medium text-slate-600">
                  <span className="inline-flex items-center gap-1.5">
                    <IconKey className="h-3.5 w-3.5" />
                    API 키 직접 입력
                  </span>
                  <span className="text-[10.5px] text-slate-400">선택</span>
                </summary>
                <div className="border-t border-line/80 px-3 py-2.5">
                  <input
                    type="password"
                    value={apiKey}
                    onChange={(event) => setApiKey(event.target.value)}
                    placeholder="sk-ant-..."
                    autoComplete="off"
                    className="w-full rounded-md border border-line bg-white px-2.5 py-1.5 font-mono text-[11.5px] outline-none focus:border-brand/50 focus:ring-2 focus:ring-brand/15"
                  />
                  <p className="mt-1.5 text-[10.5px] leading-relaxed text-muted">
                    키는 이 요청에만 쓰고 저장하지 않습니다. 서버에 키가 있으면 서버 키를 먼저 씁니다.
                  </p>
                </div>
              </details>

              <button
                type="button"
                onClick={() => void runAnalyze(false)}
                disabled={!aggregation || analyzing}
                className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-brand px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-brand-ink disabled:cursor-not-allowed disabled:bg-slate-300"
              >
                {analyzing ? <IconSpinner className="h-4 w-4" /> : <IconSparkle className="h-4 w-4" />}
                {analyzing ? "브리프 작성 중" : "브리프 생성"}
              </button>
              <button
                type="button"
                onClick={() => void runAnalyze(true)}
                disabled={!aggregation || analyzing}
                className="mt-2 inline-flex w-full items-center justify-center gap-2 rounded-xl border border-line bg-white px-4 py-2 text-[12.5px] font-medium text-slate-600 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
              >
                키 없이 데모로 보기
              </button>

              {!aggregation ? (
                <p className="mt-2 text-[10.5px] text-muted">점수 표를 먼저 넣어 주세요.</p>
              ) : null}

              {analyzing ? (
                <p className="mt-2.5 text-[10.5px] leading-relaxed text-muted">
                  심사 코멘트를 읽고 문장을 다듬는 중입니다. 20초에서 60초 정도 걸립니다.
                </p>
              ) : null}

              {analyzeError ? (
                <div className="mt-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2.5">
                  <p className="flex items-start gap-1.5 text-[11px] leading-relaxed text-rose-700">
                    <IconAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    {analyzeError}
                  </p>
                  <button
                    type="button"
                    onClick={() => void runAnalyze(true)}
                    disabled={!aggregation}
                    className="mt-2 text-[11px] font-medium text-rose-700 underline underline-offset-2 hover:text-rose-900"
                  >
                    데모 분석으로 대신 보기
                  </button>
                </div>
              ) : null}

              <div className="mt-4 border-t border-line/80 pt-3 text-[10.5px] leading-relaxed text-muted">
                모델: <span className="font-mono">{serverStatus?.model ?? "claude-sonnet-4-20250514"}</span>
              </div>
            </section>
          </div>

          <div className="space-y-5 lg:col-span-8 xl:col-span-9">
            {aggregation ? (
              <>
                <div>
                  <SectionTitle
                    step="집계 결과"
                    title={title.trim() || "심사 결과"}
                    description={`${aggregation.overall.teamCount}개 팀, ${aggregation.overall.rowCount}건의 채점을 ${aggregation.scale}점 기준으로 계산했습니다.`}
                  />
                  <StatCards aggregation={aggregation} />
                </div>

                <RankingTable aggregation={aggregation} />

                <div>
                  <SectionTitle
                    title="팀별 카드"
                    description="심사위원 점수 분포와 편차 경고를 한눈에 확인하세요."
                  />
                  <TeamCards aggregation={aggregation} feedbacks={result?.analysis.teams} />
                </div>

                <JudgeTable aggregation={aggregation} />

                <div ref={resultRef} className="scroll-mt-20">
                  {result ? (
                    <BriefTabs
                      title={title.trim() || "해커톤 본선 심사"}
                      aggregation={aggregation}
                      analysis={result.analysis}
                      mode={result.mode}
                      model={result.model}
                      notice={result.notice}
                    />
                  ) : (
                    <div className="rounded-2xl border border-dashed border-line bg-white/60 px-5 py-8 text-center">
                      <p className="text-sm font-medium text-slate-600">
                        브리프가 아직 없습니다.
                      </p>
                      <p className="mx-auto mt-1 max-w-md text-[12px] leading-relaxed text-muted">
                        왼쪽에서 클로드용 프롬프트를 복사해 claude.ai에 붙여넣고, 받은 답변을 다시
                        넣으면 총평, 수상 사유서, 참가팀 피드백 메일 초안이 이 자리에 나타납니다.
                        API 키가 있으면 한 번에 생성할 수도 있습니다.
                      </p>
                    </div>
                  )}
                </div>
              </>
            ) : (
              <div className="rounded-2xl border border-line bg-surface p-6">
                <div className="flex items-center gap-2">
                  <IconChartEmpty />
                  <h2 className="text-base font-semibold tracking-tight">표를 기다리고 있습니다</h2>
                </div>
                <p className="mt-2 max-w-xl text-[13px] leading-7 text-slate-600">
                  왼쪽에 CSV를 올리거나 표를 붙여넣으면 순위, 편차 경고, 팀 카드가 바로 만들어집니다.
                  형식이 맞지 않아도 괜찮습니다. 먼저 샘플 데이터로 전체 흐름을 볼 수 있습니다.
                </p>

                <div className="mt-5 grid gap-3 sm:grid-cols-3">
                  {[
                    { step: "01", title: "표 넣기", body: "CSV 파일, 엑셀 복사, 구글 시트 붙여넣기 모두 됩니다." },
                    { step: "02", title: "자동 집계", body: "평균과 순위, 심사위원 편차를 즉시 계산합니다." },
                    { step: "03", title: "브리프 생성", body: "클로드 Pro에 프롬프트를 넣거나 API 키로 총평, 사유서, 메일 초안을 만듭니다." },
                  ].map((item) => (
                    <div key={item.step} className="rounded-xl border border-line bg-slate-50/60 p-3.5">
                      <div className="text-[10.5px] font-semibold tracking-widest text-brand">{item.step}</div>
                      <div className="mt-1 text-[12.5px] font-semibold text-slate-800">{item.title}</div>
                      <p className="mt-1 text-[11.5px] leading-relaxed text-muted">{item.body}</p>
                    </div>
                  ))}
                </div>

                <div className="mt-6 overflow-hidden rounded-xl border border-line">
                  <div className="flex items-center justify-between border-b border-line bg-slate-50 px-3 py-2 text-[11px] text-slate-500">
                    <span>예시 표 (CSV)</span>
                    <span>2팀 / 2명</span>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[420px] text-left text-[11.5px]">
                      <thead>
                        <tr className="text-slate-400">
                          {EXAMPLE_TABLE.headers.map((header) => (
                            <th key={header} className="px-3 py-2 font-medium">
                              {header}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {EXAMPLE_TABLE.rows.map((row, index) => (
                          <tr key={index} className="border-t border-line/70 text-slate-600">
                            {row.map((cell, cellIndex) => (
                              <td key={cellIndex} className={`px-3 py-1.5 ${cellIndex === 2 ? "tnum" : ""}`}>
                                {cell}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function IconChartEmpty() {
  return (
    <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-brand-soft text-brand">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-4 w-4" aria-hidden="true">
        <path d="M4 19h16" strokeLinecap="round" />
        <path d="M7 15.5V10" strokeLinecap="round" />
        <path d="M12 15.5V6.5" strokeLinecap="round" />
        <path d="M17 15.5v-3" strokeLinecap="round" />
      </svg>
    </span>
  );
}
