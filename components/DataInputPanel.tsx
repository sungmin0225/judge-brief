"use client";

import { useRef, useState } from "react";
import { COLUMN_GUIDE, SAMPLE_CSV } from "@/lib/sample-data";
import { formatScore } from "@/lib/scoring";
import type { Aggregation } from "@/lib/types";
import type { ParsedScores } from "@/lib/parse";
import { IconChevron, IconSparkle, IconTrash, IconUpload } from "./icons";
import { Badge } from "./ui";

export type ParseStatus =
  | { kind: "empty" }
  | { kind: "ok"; table: ParsedScores; aggregation: Aggregation }
  | { kind: "error"; message: string };

type Props = {
  rawText: string;
  fileName: string | null;
  title: string;
  status: ParseStatus;
  onTextChange: (text: string) => void;
  onFile: (file: File) => void;
  onLoadSample: () => void;
  onClear: () => void;
  onTitleChange: (title: string) => void;
};

const PLACEHOLDER = `팀,심사위원,점수,코멘트
팀 루프,김서윤,93,"문제 정의가 명확했습니다."
팀 루프,박지훈,89,"사용 흐름이 짧습니다."
팀 백지,김서윤,88,"차별점 설명이 필요합니다."`;

export function DataInputPanel({
  rawText,
  fileName,
  title,
  status,
  onTextChange,
  onFile,
  onLoadSample,
  onClear,
  onTitleChange,
}: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);

  const handleDrop = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragging(false);
    const file = event.dataTransfer.files?.[0];
    if (file) onFile(file);
  };

  return (
    <section className="rounded-2xl border border-line bg-surface p-5 shadow-[0_1px_2px_rgba(20,22,31,0.04)]">
      <div className="mb-4 flex items-center justify-between">
        <div>
          <div className="text-[11px] font-semibold tracking-[0.14em] text-brand">STEP 1</div>
          <h2 className="mt-1 text-base font-semibold tracking-tight">심사 데이터 넣기</h2>
        </div>
        {status.kind === "ok" ? (
          <Badge tone="success">준비됨</Badge>
        ) : status.kind === "error" ? (
          <Badge tone="warn">형식 확인</Badge>
        ) : (
          <Badge>대기</Badge>
        )}
      </div>

      <label className="block text-xs font-medium text-slate-600" htmlFor="event-title">
        대회명
      </label>
      <input
        id="event-title"
        value={title}
        onChange={(event) => onTitleChange(event.target.value)}
        placeholder="예: 2026 대학생 AI 서비스 해커톤 본선"
        className="mt-1.5 w-full rounded-lg border border-line bg-white px-3 py-2 text-sm outline-none transition focus:border-brand/50 focus:ring-2 focus:ring-brand/15"
      />

      <div className="mt-4 flex items-center justify-between">
        <label className="text-xs font-medium text-slate-600" htmlFor="score-table">
          점수 표 (CSV, TSV 붙여넣기)
        </label>
        {fileName ? (
          <span className="max-w-[9rem] truncate text-[11px] text-muted">{fileName}</span>
        ) : null}
      </div>

      <div
        onDragOver={(event) => {
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={handleDrop}
        className={`mt-1.5 rounded-xl border transition ${
          dragging ? "border-brand bg-brand-soft" : "border-line bg-white"
        }`}
      >
        <textarea
          id="score-table"
          value={rawText}
          onChange={(event) => onTextChange(event.target.value)}
          placeholder={PLACEHOLDER}
          spellCheck={false}
          className="h-44 w-full resize-y rounded-xl bg-transparent px-3 py-2.5 font-mono text-[11.5px] leading-relaxed text-slate-700 outline-none placeholder:text-slate-300"
        />
      </div>
      <p className="mt-1.5 text-[11px] leading-relaxed text-muted">
        파일을 끌어 놓아도 됩니다. 첫 줄은 열 이름이어야 합니다.
      </p>

      <div className="mt-3 flex flex-wrap gap-2">
        <input
          ref={inputRef}
          type="file"
          accept=".csv,.tsv,.txt,text/csv,text/tab-separated-values,text/plain"
          className="hidden"
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) onFile(file);
            event.target.value = "";
          }}
        />
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50"
        >
          <IconUpload className="h-3.5 w-3.5" />
          파일 선택
        </button>
        <button
          type="button"
          onClick={onLoadSample}
          className="inline-flex items-center gap-1.5 rounded-lg bg-brand px-3 py-1.5 text-xs font-medium text-white transition hover:bg-brand-ink"
        >
          <IconSparkle className="h-3.5 w-3.5" />
          샘플 데이터
        </button>
        <button
          type="button"
          onClick={onClear}
          disabled={!rawText && !title}
          className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-muted transition hover:bg-slate-100 hover:text-slate-700 disabled:cursor-not-allowed disabled:opacity-40"
        >
          <IconTrash className="h-3.5 w-3.5" />
          지우기
        </button>
      </div>

      {status.kind === "ok" ? (
        <div className="mt-4 rounded-xl bg-slate-50 p-3">
          <div className="tnum flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-700">
            <span className="font-semibold">{status.aggregation.overall.rowCount}건</span>
            <span className="text-slate-300">/</span>
            <span>{status.aggregation.overall.teamCount}개 팀</span>
            <span className="text-slate-300">/</span>
            <span>심사위원 {status.aggregation.overall.judgeCount}명</span>
            <span className="text-slate-300">/</span>
            <span>{status.aggregation.scale}점 기준</span>
          </div>
          {status.aggregation.warnings.length > 0 ? (
            <ul className="mt-2 space-y-1 text-[11px] leading-relaxed text-warn">
              {status.aggregation.warnings.slice(0, 3).map((warning) => (
                <li key={warning}>{warning}</li>
              ))}
            </ul>
          ) : (
            <p className="mt-1.5 text-[11px] text-muted">
              편차 기준: 점수 폭 {formatScore(status.aggregation.thresholds.range)}점 또는 표준편차{" "}
              {formatScore(status.aggregation.thresholds.stdev)}점 이상
            </p>
          )}
        </div>
      ) : null}

      {status.kind === "error" ? (
        <div className="mt-4 rounded-xl border border-amber-200 bg-warn-soft p-3">
          <p className="text-xs font-medium text-warn">표를 읽지 못했습니다</p>
          <p className="mt-1 text-[11.5px] leading-relaxed text-amber-900/80">{status.message}</p>
        </div>
      ) : null}

      <details className="group mt-4 rounded-xl border border-line/80 bg-white">
        <summary className="flex cursor-pointer list-none items-center justify-between px-3 py-2 text-[11.5px] font-medium text-slate-600">
          표 형식과 예시 보기
          <IconChevron className="h-3.5 w-3.5 transition-transform group-open:rotate-180" />
        </summary>
        <div className="border-t border-line/80 px-3 py-3">
          <table className="w-full text-left text-[11px]">
            <thead>
              <tr className="text-slate-400">
                <th className="pb-1.5 font-medium">열 이름</th>
                <th className="pb-1.5 font-medium">필수</th>
                <th className="pb-1.5 font-medium">내용</th>
              </tr>
            </thead>
            <tbody className="text-slate-600">
              {COLUMN_GUIDE.map((item) => (
                <tr key={item.column} className="border-t border-line/60">
                  <td className="py-1.5 font-mono">{item.column}</td>
                  <td className="py-1.5 text-slate-400">{item.required ? "필수" : "선택"}</td>
                  <td className="py-1.5">{item.description}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <pre className="mt-3 max-h-40 overflow-auto rounded-lg bg-slate-50 p-2.5 font-mono text-[10.5px] leading-relaxed text-slate-600">
            {SAMPLE_CSV.split("\n").slice(0, 5).join("\n")}
          </pre>
          <p className="mt-2 text-[11px] leading-relaxed text-muted">
            심사위원 이름을 열 이름으로 두고 팀마다 한 줄로 정리해도 됩니다. 이때는 첫 줄이 팀, 김서윤,
            박지훈처럼 이어집니다.
          </p>
        </div>
      </details>
    </section>
  );
}
