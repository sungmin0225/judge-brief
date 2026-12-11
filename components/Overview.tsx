"use client";

import { formatScore } from "@/lib/scoring";
import type { Aggregation, TeamAggregate } from "@/lib/types";
import { IconAlert } from "./icons";
import { Badge, RankBadge, ScoreStrip } from "./ui";

export function StatCards({ aggregation }: { aggregation: Aggregation }) {
  const teamCount = Math.max(aggregation.overall.teamCount, 1);
  const judgeCount = Math.max(aggregation.overall.judgeCount, 1);
  const expectedRows = teamCount * judgeCount;
  const cards = [
    {
      label: "참가팀",
      value: `${aggregation.overall.teamCount}`,
      unit: "팀",
      hint: `심사위원 ${aggregation.overall.judgeCount}명 참여`,
      percent: 100,
      tone: "brand" as const,
    },
    {
      label: "전체 평균",
      value: formatScore(aggregation.overall.average),
      unit: "점",
      hint: `1위 ${formatScore(aggregation.overall.topAverage)}점 / 최하위 ${formatScore(aggregation.overall.bottomAverage)}점`,
      percent: (aggregation.overall.average / Math.max(aggregation.scale, 1)) * 100,
      tone: "brand" as const,
    },
    {
      label: "채점 기록",
      value: `${aggregation.overall.rowCount}`,
      unit: "건",
      hint: `받아야 할 점수 ${expectedRows}건 중`,
      percent: (aggregation.overall.rowCount / expectedRows) * 100,
      tone: "success" as const,
    },
    {
      label: "편차 주의",
      value: `${aggregation.deviationTeamCount}`,
      unit: "팀",
      hint: `기준: 폭 ${formatScore(aggregation.thresholds.range)}점 또는 표준편차 ${formatScore(aggregation.thresholds.stdev)}점`,
      percent: (aggregation.deviationTeamCount / teamCount) * 100,
      tone: "warn" as const,
      warn: aggregation.deviationTeamCount > 0,
    },
  ];

  return (
    <div className="kpi-grid">
      {cards.map((card) => (
        <div key={card.label} className="kpi">
          <div className={`kpi-label ${card.warn ? "text-warn" : ""}`}>
            {card.warn ? <IconAlert className="h-3.5 w-3.5" /> : null}
            {card.label}
          </div>
          <div>
            <span className="kpi-value">{card.value}</span>
            <span className="kpi-unit">{card.unit}</span>
          </div>
          <div className="mt-1 min-h-[2.4em] text-[11px] leading-relaxed text-muted">{card.hint}</div>
          <div className="kpi-track">
            <div
              className={`kpi-fill ${card.tone === "warn" ? "is-warn" : card.tone === "success" ? "is-success" : ""}`}
              style={{ width: `${Math.max(0, Math.min(100, card.percent))}%` }}
            />
          </div>
        </div>
      ))}
    </div>
  );
}

function JudgeChips({ team }: { team: TeamAggregate }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {team.scores
        .slice()
        .sort((a, b) => b.score - a.score)
        .map((score) => (
          <span
            key={score.judge}
            className="inline-flex items-center gap-1 rounded-md border border-line bg-white px-1.5 py-0.5 text-[11px] text-slate-600"
            title={score.comment}
          >
            <span className="text-slate-400">{score.judge}</span>
            <span className="tnum font-semibold text-slate-800">{formatScore(score.score)}</span>
          </span>
        ))}
    </div>
  );
}

export function RankingTable({ aggregation }: { aggregation: Aggregation }) {
  return (
      <div className="overflow-hidden rounded-2xl border border-line bg-surface">
      <div className="flex items-center justify-between border-b border-line px-4 py-3">
        <div>
          <h2 className="text-sm font-semibold tracking-tight">최종 순위</h2>
          <p className="mt-0.5 text-[11px] text-muted">
            평균 점수 기준, 동점은 같은 순위로 표시합니다.
          </p>
        </div>
        <span className="badge badge-neutral">{aggregation.scale}점 만점</span>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[560px] border-collapse text-sm">
          <thead>
            <tr className="bg-slate-50/70 text-[11px] text-slate-500">
              <th className="px-4 py-2 text-left font-medium">순위</th>
              <th className="px-2 py-2 text-left font-medium">팀</th>
              <th className="hidden px-2 py-2 text-left font-medium sm:table-cell">심사위원 점수</th>
              <th className="px-2 py-2 text-right font-medium">평균</th>
              <th className="px-2 py-2 text-right font-medium">최저 / 최고</th>
              <th className="px-4 py-2 text-right font-medium">점검</th>
            </tr>
          </thead>
          <tbody>
            {aggregation.teams.map((team) => (
              <tr
                key={team.team}
                className={`border-t border-line/70 transition-colors hover:bg-slate-50/60 ${
                  team.rank === 1 ? "bg-amber-50/40" : ""
                }`}
              >
                <td className="px-4 py-2.5">
                  <RankBadge rank={team.rank} />
                </td>
                <td className="px-2 py-2.5">
                  <div className="font-medium text-ink">{team.team}</div>
                  <div className="mt-1 sm:hidden">
                    <JudgeChips team={team} />
                  </div>
                </td>
                <td className="hidden px-2 py-2.5 sm:table-cell">
                  <div className="max-w-[13rem]">
                    <JudgeChips team={team} />
                  </div>
                </td>
                <td className="px-2 py-2.5 text-right">
                  <span className="tnum text-base font-semibold">{formatScore(team.average)}</span>
                </td>
                <td className="tnum px-2 py-2.5 text-right text-xs text-muted">
                  {formatScore(team.min)} / {formatScore(team.max)}
                  <div className="mt-1 w-28 sm:w-32">
                    <ScoreStrip
                      scores={team.scores}
                      scale={aggregation.scale}
                      highlighted={team.deviation}
                    />
                  </div>
                </td>
                <td className="px-4 py-2.5 text-right">
                  {team.deviation ? (
                    <Badge tone="warn">
                      <IconAlert className="h-3 w-3" />
                      편차 {formatScore(team.range)}
                    </Badge>
                  ) : (
                    <span className="text-[11px] text-slate-300">정상</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function JudgeTable({ aggregation }: { aggregation: Aggregation }) {
  if (aggregation.judges.length === 0) return null;

  return (
    <div className="rounded-2xl border border-line bg-surface">
      <div className="border-b border-line px-4 py-3">
        <h2 className="text-sm font-semibold tracking-tight">심사위원 성향</h2>
        <p className="mt-0.5 text-[11px] text-muted">
          전체 평균 대비 점수를 보면 후한 판정과 엄격한 판정을 구분할 수 있습니다.
        </p>
      </div>
      <div className="divide-y divide-line/70">
        {aggregation.judges.map((judge) => {
          const width = Math.min(100, (judge.average / aggregation.scale) * 100);
          return (
            <div key={judge.judge} className="flex items-center gap-3 px-4 py-2.5">
              <div className="w-20 shrink-0 truncate text-xs font-medium text-slate-700">
                {judge.judge}
              </div>
              <div className="relative h-1.5 flex-1 rounded-full bg-slate-100">
                <div
                  className="absolute inset-y-0 left-0 rounded-full bg-brand/70"
                  style={{ width: `${width}%` }}
                />
                <div
                  className="absolute top-1/2 h-2.5 w-0.5 -translate-y-1/2 rounded-full bg-slate-300"
                  style={{
                    left: `${(aggregation.overall.average / aggregation.scale) * 100}%`,
                  }}
                  title="전체 평균"
                />
              </div>
              <div className="tnum w-12 shrink-0 text-right text-xs font-semibold">
                {formatScore(judge.average)}
              </div>
              <div
                className={`tnum w-14 shrink-0 text-right text-[11px] ${
                  judge.delta >= 0 ? "text-emerald-600" : "text-rose-500"
                }`}
              >
                {judge.delta >= 0 ? "+" : ""}
                {formatScore(judge.delta)}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
