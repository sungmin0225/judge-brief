import assert from "node:assert/strict";
import test from "node:test";
import { parseScoreTable } from "../lib/parse";
import { aggregateRows } from "../lib/scoring";
import { SAMPLE_CSV } from "../lib/sample-data";

test("샘플 표에서 6팀 순위와 편차 2팀을 계산한다", () => {
  const table = parseScoreTable(SAMPLE_CSV);
  const aggregation = aggregateRows(table.rows);

  assert.equal(table.rows.length, 24);
  assert.equal(aggregation.overall.teamCount, 6);
  assert.equal(aggregation.overall.judgeCount, 4);
  assert.equal(aggregation.scale, 100);
  assert.equal(aggregation.thresholds.range, 15);
  assert.equal(aggregation.thresholds.stdev, 7);
  assert.equal(aggregation.deviationTeamCount, 2);
  assert.deepEqual(
    aggregation.teams.map((team) => team.team),
    ["팀 루프", "팀 백지", "팀 온도", "팀 나침반", "팀 다이얼", "팀 소리"],
  );
  assert.deepEqual(
    aggregation.teams.map((team) => team.rank),
    [1, 2, 3, 4, 5, 6],
  );
});

test("넓은 형식 표와 점수 단위 표기를 읽는다", () => {
  const wide = parseScoreTable("팀,김서윤,박지훈\n팀 루프,93점,89\n팀 백지,88,91");
  assert.equal(wide.format, "wide");
  assert.equal(wide.rows.length, 4);
  assert.equal(wide.rows[0].score, 93);
});

test("팀 열이 없으면 안내 문구와 함께 실패한다", () => {
  assert.throws(() => parseScoreTable("이름,점수\n루프,90"), /팀 이름 열/);
});
