"use client";

import { formatScore } from "@/lib/scoring";
import type { Aggregation, TeamFeedback } from "@/lib/types";
import { IconAlert } from "./icons";
import { Badge, RankBadge, ScoreStrip } from "./ui";

export function TeamCards({
  aggregation,
  feedbacks,
}: {
  aggregation: Aggregation;
  feedbacks?: TeamFeedback[];
}) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {aggregation.teams.map((team) => {
        const feedback = feedbacks?.find((item) => item.team === team.team);
        return (
          <article
            key={team.team}
            className={`rounded-2xl border bg-surface p-4 transition-shadow hover:shadow-[0_4px_20px_rgba(12,10,11,0.05)] ${
              team.deviation ? "border-[#e7d3ae]" : "border-line"
            }`}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2">
                <RankBadge rank={team.rank} />
                <h3 className="text-sm font-semibold tracking-tight">{team.team}</h3>
              </div>
              {team.deviation ? (
                <Badge tone="warn">
                  <IconAlert className="h-3 w-3" />
                  편차 주의
                </Badge>
              ) : (
                <Badge tone="success">평가 일치</Badge>
              )}
            </div>

            <div className="mt-3 flex items-end justify-between">
              <div className="flex items-baseline gap-1">
                <span className="tnum text-2xl font-semibold tracking-tight">
                  {formatScore(team.average)}
                </span>
                <span className="text-xs text-muted">점 평균</span>
              </div>
              <div className="tnum text-right text-[11px] text-muted">
                최저 {formatScore(team.min)} / 최고 {formatScore(team.max)}
              </div>
            </div>

            <div className="mt-1">
              <ScoreStrip scores={team.scores} scale={aggregation.scale} highlighted={team.deviation} />
            </div>

            <div className="mt-1 flex flex-wrap gap-1.5">
              {team.scores
                .slice()
                .sort((a, b) => b.score - a.score)
                .map((score) => (
                  <span
                    key={score.judge}
                    className="inline-flex items-center gap-1 rounded-md bg-stone-50 px-1.5 py-0.5 text-[11px] text-stone-600 ring-1 ring-line/70 ring-inset"
                    title={score.comment}
                  >
                    <span className="text-stone-400">{score.judge}</span>
                    <span className="tnum font-semibold text-stone-800">
                      {formatScore(score.score)}
                    </span>
                  </span>
                ))}
            </div>

            <div className="tnum mt-3 flex items-center gap-3 border-t border-line/70 pt-2.5 text-[11px] text-muted">
              <span>점수 폭 {formatScore(team.range)}</span>
              <span className="text-stone-300">|</span>
              <span>표준편차 {formatScore(team.stdev)}</span>
              <span className="text-stone-300">|</span>
              <span>{team.judgeCount}명 채점</span>
            </div>

            {feedback ? (
              <p className="mt-2.5 line-clamp-2 text-[11.5px] leading-relaxed text-stone-600">
                {feedback.note}
              </p>
            ) : null}
          </article>
        );
      })}
    </div>
  );
}
