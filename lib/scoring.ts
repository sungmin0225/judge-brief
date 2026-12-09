import type { Aggregation, JudgeStat, ScoreRow, TeamAggregate } from "./types";

export function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

export function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

export function formatScore(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}

function stdev(values: number[]): number {
  if (values.length < 2) return 0;
  const mean = values.reduce((sum, value) => sum + value, 0) / values.length;
  const variance =
    values.reduce((sum, value) => sum + (value - mean) ** 2, 0) / values.length;
  return Math.sqrt(variance);
}

/** 점수 규모를 보고 만점을 추정합니다. 편차 기준도 이 규모에 맞춰 조정됩니다. */
function detectScale(rows: ScoreRow[]): number {
  const max = rows.reduce((acc, row) => Math.max(acc, row.score), 0);
  if (max <= 5) return 5;
  if (max <= 10) return 10;
  return 100;
}

export function aggregateRows(rows: ScoreRow[]): Aggregation {
  const warnings: string[] = [];
  const scale = detectScale(rows);
  const thresholds = {
    range: round1(scale * 0.15),
    stdev: round1(scale * 0.07),
  };

  const grouped = new Map<string, ScoreRow[]>();
  rows.forEach((row) => {
    const list = grouped.get(row.team) ?? [];
    list.push(row);
    grouped.set(row.team, list);
  });

  const judgeNames = [...new Set(rows.map((row) => row.judge))];
  const overallAverage =
    rows.reduce((sum, row) => sum + row.score, 0) / Math.max(rows.length, 1);

  const draft = [...grouped.entries()].map(([team, teamRows]) => {
    const scores = teamRows
      .map((row) => ({ judge: row.judge, score: row.score, comment: row.comment }))
      .sort((a, b) => b.score - a.score);
    const values = scores.map((entry) => entry.score);
    const total = values.reduce((sum, value) => sum + value, 0);
    const average = total / values.length;
    const min = Math.min(...values);
    const max = Math.max(...values);
    const range = max - min;
    const deviation = values.length >= 2;
    const spread = stdev(values);

    return {
      team,
      judgeCount: values.length,
      total: round1(total),
      average: round1(average),
      min,
      max,
      range: round1(range),
      stdev: round2(spread),
      rank: 0,
      deviation: deviation && (range >= thresholds.range || spread >= thresholds.stdev),
      scores,
    } satisfies TeamAggregate;
  });

  const ordered = [...draft].sort((a, b) => {
    if (b.average !== a.average) return b.average - a.average;
    if (b.total !== a.total) return b.total - a.total;
    return a.team.localeCompare(b.team, "ko");
  });

  let lastAverage: number | null = null;
  let lastRank = 0;
  ordered.forEach((team, index) => {
    if (lastAverage !== null && Math.abs(team.average - lastAverage) < 0.05) {
      team.rank = lastRank;
    } else {
      team.rank = index + 1;
      lastRank = team.rank;
      lastAverage = team.average;
    }
  });

  const judges: JudgeStat[] = judgeNames
    .map((judge) => {
      const values = rows.filter((row) => row.judge === judge).map((row) => row.score);
      const average = values.reduce((sum, value) => sum + value, 0) / values.length;
      return {
        judge,
        judged: values.length,
        average: round1(average),
        delta: round1(average - overallAverage),
        min: Math.min(...values),
        max: Math.max(...values),
      };
    })
    .sort((a, b) => b.average - a.average);

  const teamCount = ordered.length;
  if (teamCount === 1) {
    warnings.push("팀이 하나뿐이라 순위와 편차를 비교할 수 없습니다.");
  }

  const uneven = ordered.filter(
    (team) => team.judgeCount !== judgeNames.length && judgeNames.length > 1,
  );
  uneven.forEach((team) => {
    warnings.push(
      `${team.team}: 심사위원 ${team.judgeCount}명만 채점했습니다. 총점 비교 시 주의하세요.`,
    );
  });

  const missingJudges = ordered.filter((team) => team.judgeCount < 2);
  if (missingJudges.length > 0 && judgeNames.length > 1) {
    warnings.push("채점자가 한 명뿐인 팀은 편차 점검에서 제외했습니다.");
  }

  const topAverage = ordered[0]?.average ?? 0;
  const bottomAverage = ordered[ordered.length - 1]?.average ?? 0;

  return {
    rows: ordered.flatMap((team) =>
      team.scores.map((score) => ({
        team: team.team,
        judge: score.judge,
        score: score.score,
        comment: score.comment,
      })),
    ),
    teams: ordered,
    judges,
    judgeNames,
    scale,
    thresholds,
    deviationTeamCount: ordered.filter((team) => team.deviation).length,
    overall: {
      teamCount,
      judgeCount: judgeNames.length,
      rowCount: rows.length,
      average: round1(overallAverage),
      topAverage,
      bottomAverage,
    },
    warnings: [...new Set(warnings)],
  };
}
