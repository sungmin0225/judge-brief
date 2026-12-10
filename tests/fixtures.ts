import { parseScoreTable } from "../lib/parse";
import { aggregateRows } from "../lib/scoring";
import { SAMPLE_CSV, SAMPLE_TITLE } from "../lib/sample-data";
import type { AnalyzePayload } from "../lib/types";

/** 화면과 같은 경로로 만든 집계 요약입니다. 프롬프트와 응답 파서 테스트가 함께 씁니다. */
export function samplePayload(title: string = SAMPLE_TITLE): AnalyzePayload {
  const table = parseScoreTable(SAMPLE_CSV);
  const aggregation = aggregateRows(table.rows);

  return {
    title,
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
}
