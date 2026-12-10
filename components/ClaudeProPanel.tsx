"use client";

import { useMemo, useState } from "react";
import {
  buildClaudeProPrompt,
  buildExampleProResponse,
  CLAUDE_NEW_CHAT_URL,
  ClaudeProParseError,
  parseClaudeProResponse,
} from "@/lib/claude-pro";
import type { Analysis, AnalyzePayload } from "@/lib/types";
import { IconAlert, IconArrow, IconCheck, IconSparkle } from "./icons";
import { Badge, CopyButton } from "./ui";

const PASTE_PLACEHOLDER =
  "클로드가 보낸 답변을 그대로 붙여넣으세요.\n```json 코드블록이나 앞뒤 설명이 섞여 있어도 됩니다.";

export function ClaudeProPanel({
  payload,
  onApply,
}: {
  payload: AnalyzePayload | null;
  onApply: (analysis: Analysis, warnings: string[]) => void;
}) {
  const [responseText, setResponseText] = useState("");
  const [error, setError] = useState<{ message: string; hint?: string } | null>(null);
  const [applied, setApplied] = useState(false);

  const prompt = useMemo(() => (payload ? buildClaudeProPrompt(payload) : ""), [payload]);

  const handleApply = () => {
    setError(null);
    setApplied(false);

    if (!payload) {
      setError({
        message: "점수 표를 먼저 넣어 주세요.",
        hint: "왼쪽 위에서 샘플 데이터를 불러오면 바로 연습해 볼 수 있습니다.",
      });
      return;
    }

    if (!responseText.trim()) {
      setError({
        message: "클로드 답변을 붙여넣어 주세요.",
        hint: "1단계에서 복사한 프롬프트를 claude.ai에 넣고, 받은 답변 전체를 이 칸에 넣으면 됩니다.",
      });
      return;
    }

    try {
      const { analysis, warnings } = parseClaudeProResponse(responseText, payload);
      onApply(analysis, warnings);
      setApplied(true);
    } catch (caught) {
      if (caught instanceof ClaudeProParseError) {
        setError({ message: caught.message, hint: caught.hint });
      } else {
        setError({
          message: "응답을 읽지 못했습니다.",
          hint: "잠시 후 다시 시도하거나 클로드에 JSON 코드블록으로 다시 요청해 주세요.",
        });
      }
    }
  };

  const fillExample = () => {
    if (!payload) return;
    setError(null);
    setApplied(false);
    setResponseText(buildExampleProResponse(payload));
  };

  return (
    <div className="mt-3 rounded-xl border border-brand/25 bg-brand-soft/60 p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-[12px] font-semibold text-brand-ink">
          <IconSparkle className="h-3.5 w-3.5" />
          클로드 Pro 연동 (무료)
        </div>
        <Badge tone="brand">API 키 불필요</Badge>
      </div>

      <p className="mt-1.5 text-[11px] leading-relaxed text-slate-600">
        클로드 Pro 구독만 있으면 됩니다. 프롬프트를 복사해 claude.ai에 붙여넣고, 받은 답변을
        아래에 다시 붙여넣으면 대시보드가 완성됩니다.
      </p>

      <div className="mt-3.5">
        <div className="mb-1.5 flex items-center gap-1.5 text-[10.5px] font-semibold tracking-wide text-slate-500">
          <span className="grid h-4 w-4 place-items-center rounded-full bg-brand text-[9px] font-bold text-white">
            1
          </span>
          프롬프트 복사
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <CopyButton
            text={prompt}
            label="클로드용 프롬프트 복사"
            copiedLabel="프롬프트를 복사했습니다"
            variant="solid"
            disabled={!payload}
          />
          <a
            href={CLAUDE_NEW_CHAT_URL}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 rounded-lg border border-line bg-white px-2.5 py-2 text-[11.5px] font-medium text-slate-700 transition hover:bg-slate-50"
          >
            claude.ai 새 대화
            <IconArrow className="h-3.5 w-3.5" />
          </a>
        </div>
        <p className="mt-1.5 text-[10.5px] leading-relaxed text-muted">
          집계 점수, 순위, 편차 점검 결과와 채점 코멘트가 프롬프트에 담깁니다. 대회명을 먼저
          확인하세요.
        </p>
        <details className="group mt-1.5 rounded-lg border border-brand/15 bg-white/70">
          <summary className="flex cursor-pointer list-none items-center justify-between px-2.5 py-1.5 text-[10.5px] font-medium text-slate-500">
            프롬프트 미리보기
            <span className="tnum text-[10px] text-slate-400">{prompt.length.toLocaleString("ko-KR")}자</span>
          </summary>
          <pre className="max-h-52 overflow-auto border-t border-brand/10 px-2.5 py-2 font-mono text-[10px] leading-relaxed whitespace-pre-wrap text-slate-600">
            {prompt || "점수 표를 넣으면 프롬프트가 만들어집니다."}
          </pre>
        </details>
      </div>

      <div className="mt-3.5 border-t border-brand/15 pt-3">
        <div className="mb-1.5 flex items-center gap-1.5 text-[10.5px] font-semibold tracking-wide text-slate-500">
          <span className="grid h-4 w-4 place-items-center rounded-full bg-brand text-[9px] font-bold text-white">
            2
          </span>
          답변 붙여넣기
        </div>
        <textarea
          value={responseText}
          onChange={(event) => {
            setResponseText(event.target.value);
            if (error) setError(null);
            if (applied) setApplied(false);
          }}
          placeholder={PASTE_PLACEHOLDER}
          spellCheck={false}
          className="h-32 w-full resize-y rounded-lg border border-line bg-white px-2.5 py-2 font-mono text-[11px] leading-relaxed text-slate-700 outline-none placeholder:font-sans placeholder:text-slate-400 focus:border-brand/50 focus:ring-2 focus:ring-brand/15"
        />
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={handleApply}
            className="inline-flex items-center gap-1.5 rounded-lg bg-brand px-3 py-2 text-[11.5px] font-semibold text-white transition hover:bg-brand-ink"
          >
            <IconCheck className="h-3.5 w-3.5" />
            대시보드에 적용
          </button>
          <button
            type="button"
            onClick={fillExample}
            disabled={!payload}
            className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-white px-2.5 py-2 text-[11px] font-medium text-slate-600 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
          >
            예시 응답 채우기
          </button>
          {responseText ? (
            <button
              type="button"
              onClick={() => {
                setResponseText("");
                setError(null);
                setApplied(false);
              }}
              className="px-1.5 py-2 text-[11px] font-medium text-muted transition hover:text-slate-700"
            >
              지우기
            </button>
          ) : null}
        </div>

        {applied ? (
          <p className="mt-2 flex items-center gap-1.5 text-[11px] font-medium text-emerald-700">
            <IconCheck className="h-3.5 w-3.5" />
            대시보드에 반영했습니다. 오른쪽 브리프를 확인하세요.
          </p>
        ) : null}

        {error ? (
          <div className="mt-2 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-2">
            <p className="flex items-start gap-1.5 text-[11px] font-medium leading-relaxed text-rose-700">
              <IconAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              {error.message}
            </p>
            {error.hint ? (
              <p className="mt-1 pl-5 text-[10.5px] leading-relaxed text-rose-700/80">{error.hint}</p>
            ) : null}
          </div>
        ) : null}

        <p className="mt-2 text-[10.5px] leading-relaxed text-muted">
          붙여넣은 답변은 브라우저에서만 읽고 서버로 보내지 않습니다. 예시 응답은 구조를 확인하는
          용도입니다.
        </p>
      </div>
    </div>
  );
}
