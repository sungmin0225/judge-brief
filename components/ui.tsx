"use client";

import { useCallback, useState } from "react";
import { IconCheck, IconCopy } from "./icons";
import type { TeamJudgeScore } from "@/lib/types";

export function Badge({
  children,
  tone = "neutral",
  className = "",
}: {
  children: React.ReactNode;
  tone?: "neutral" | "brand" | "warn" | "success";
  className?: string;
}) {
  const tones: Record<string, string> = {
    neutral: "badge-neutral",
    brand: "badge-brand",
    warn: "badge-warn",
    success: "badge-success",
  };
  return (
    <span className={`badge ${tones[tone]} ${className}`}>
      {children}
    </span>
  );
}

export function RankBadge({ rank, className = "" }: { rank: number; className?: string }) {
  const tones: Record<number, string> = {
    1: "bg-ink text-white ring-ink",
    2: "bg-brand-soft text-brand-ink ring-brand/30",
    3: "bg-soft text-muted ring-line",
  };
  const tone = tones[rank] ?? "bg-white text-stone-500 ring-line";
  return (
    <span
      className={`tnum inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-xs font-semibold ring-1 ring-inset ${tone} ${className}`}
      aria-label={`${rank}위`}
    >
      {rank}
    </span>
  );
}

function fallbackCopy(text: string) {
  const area = document.createElement("textarea");
  area.value = text;
  area.setAttribute("readonly", "");
  area.style.position = "fixed";
  area.style.top = "-1000px";
  area.style.opacity = "0";
  document.body.appendChild(area);
  area.select();
  try {
    document.execCommand("copy");
  } finally {
    document.body.removeChild(area);
  }
}

export function CopyButton({
  text,
  label = "복사",
  copiedLabel = "복사했습니다",
  className = "",
  variant = "ghost",
  disabled = false,
}: {
  text: string;
  label?: string;
  copiedLabel?: string;
  className?: string;
  variant?: "ghost" | "solid" | "outline";
  disabled?: boolean;
}) {
  const [copied, setCopied] = useState(false);

  const handleCopy = useCallback(async () => {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
      } else {
        fallbackCopy(text);
      }
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      fallbackCopy(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    }
  }, [text]);

  const variants: Record<string, string> = {
    ghost: "border border-line bg-white text-ink-2 hover:bg-soft",
    outline: "border border-brand/25 bg-brand-soft text-brand-ink hover:bg-[#fbdada]",
    solid: "bg-ink text-white hover:bg-ink-2",
  };

  return (
    <button
      type="button"
      onClick={handleCopy}
      disabled={disabled}
      className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${variants[variant]} ${className}`}
      aria-live="polite"
    >
      {copied ? <IconCheck className="h-3.5 w-3.5" /> : <IconCopy className="h-3.5 w-3.5" />}
      {copied ? copiedLabel : label}
    </button>
  );
}

/** 심사위원 점수를 한 줄에 찍는 미니 분포도 */
export function ScoreStrip({
  scores,
  scale,
  highlighted = false,
}: {
  scores: TeamJudgeScore[];
  scale: number;
  highlighted?: boolean;
}) {
  const position = (value: number) => Math.min(100, Math.max(0, (value / scale) * 100));

  return (
    <div className="relative h-7 w-full" aria-hidden="true">
      <div className="absolute inset-x-0 top-1/2 h-1 -transtone-y-1/2 rounded-full bg-stone-100" />
      {scores.map((score, index) => {
        const lane = scores.length > 2 ? index % 3 : index % 2;
        const top = ["42%", "62%", "24%"][lane];
        return (
          <span
            key={`${score.judge}-${index}`}
            className={`absolute h-2.5 w-2.5 -transtone-x-1/2 -transtone-y-1/2 rounded-full ring-2 ring-white ${
              highlighted ? "bg-[#8a4b00]" : "bg-brand"
            }`}
            style={{ left: `${position(score.score)}%`, top }}
            title={`${score.judge} ${score.score}점`}
          />
        );
      })}
    </div>
  );
}

export function SectionTitle({
  step,
  title,
  description,
  action,
  onDark = false,
}: {
  step?: string;
  title: string;
  description?: string;
  action?: React.ReactNode;
  onDark?: boolean;
}) {
  return (
    <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
      <div>
        {step ? (
          <div className="mb-1 text-[11px] font-semibold tracking-[0.14em] text-brand uppercase">
            {step}
          </div>
        ) : null}
        <h2 className={`text-lg font-semibold tracking-tight ${onDark ? "text-white" : "text-ink"}`}>
          {title}
        </h2>
        {description ? (
          <p className={`mt-1 text-sm ${onDark ? "text-white/65" : "text-muted"}`}>{description}</p>
        ) : null}
      </div>
      {action}
    </div>
  );
}
