import { formatScore } from "./scoring";
import type { Aggregation, Analysis, AnalyzeMode } from "./types";

function escapeCell(value: string): string {
  return value.replace(/\|/g, "\\|").replace(/\n/g, " ");
}

function timestamp(): string {
  return new Intl.DateTimeFormat("ko-KR", {
    dateStyle: "long",
    timeStyle: "short",
    timeZone: "Asia/Seoul",
  }).format(new Date());
}

/** 화면 배지와 브리프 머리말에 같은 분석 방식 이름을 씁니다. */
export function describeMode(mode: AnalyzeMode, model: string): string {
  if (mode === "claude") return `클로드 API (${model})`;
  if (mode === "claude-pro") return `클로드 Pro 붙여넣기 응답${model ? ` (${model})` : ""}`;
  return "규칙 기반 데모 분석";
}

export function buildBriefMarkdown(input: {
  title: string;
  aggregation: Aggregation;
  analysis: Analysis;
  mode: AnalyzeMode;
  model: string;
}): string {
  const { title, aggregation, analysis, mode, model } = input;
  const lines: string[] = [];

  lines.push(`# ${title} 심사 브리프`);
  lines.push("");
  lines.push(`- 생성 시각: ${timestamp()}`);
  lines.push(
    `- 분석 방식: ${describeMode(mode, model)}`,
  );
  lines.push(
    `- 편차 기준: 점수 폭 ${formatScore(aggregation.thresholds.range)}점 이상 또는 표준편차 ${formatScore(aggregation.thresholds.stdev)}점 이상 (${aggregation.scale}점 만점 기준)`,
  );
  lines.push("");

  lines.push("## 1. 한 줄 요약");
  lines.push("");
  lines.push(`**${analysis.overall.headline}**`);
  lines.push("");
  lines.push(analysis.overall.summary);
  lines.push("");

  lines.push("## 2. 심사 개요");
  lines.push("");
  lines.push("| 항목 | 값 |");
  lines.push("| --- | --- |");
  lines.push(`| 참가팀 | ${aggregation.overall.teamCount}팀 |`);
  lines.push(`| 심사위원 | ${aggregation.overall.judgeCount}명 |`);
  lines.push(`| 채점 건수 | ${aggregation.overall.rowCount}건 |`);
  lines.push(`| 전체 평균 | ${formatScore(aggregation.overall.average)}점 |`);
  lines.push(`| 1위 평균 | ${formatScore(aggregation.overall.topAverage)}점 |`);
  lines.push(`| 최하위 평균 | ${formatScore(aggregation.overall.bottomAverage)}점 |`);
  lines.push(`| 편차 주의 팀 | ${aggregation.deviationTeamCount}팀 |`);
  lines.push("");

  lines.push("## 3. 최종 순위");
  lines.push("");
  lines.push("| 순위 | 팀 | 평균 | 총점 | 최저 | 최고 | 점수 폭 | 표준편차 | 비고 |");
  lines.push("| --- | --- | --- | --- | --- | --- | --- | --- | --- |");
  aggregation.teams.forEach((team) => {
    lines.push(
      `| ${team.rank} | ${escapeCell(team.team)} | ${formatScore(team.average)} | ${formatScore(team.total)} | ${formatScore(team.min)} | ${formatScore(team.max)} | ${formatScore(team.range)} | ${formatScore(team.stdev)} | ${team.deviation ? "편차 주의" : ""} |`,
    );
  });
  lines.push("");

  lines.push("## 4. 심사위원 성향");
  lines.push("");
  lines.push("| 심사위원 | 채점 | 평균 | 전체 평균 대비 | 최저 | 최고 |");
  lines.push("| --- | --- | --- | --- | --- | --- |");
  aggregation.judges.forEach((judge) => {
    const delta = judge.delta >= 0 ? `+${formatScore(judge.delta)}` : formatScore(judge.delta);
    lines.push(
      `| ${escapeCell(judge.judge)} | ${judge.judged}건 | ${formatScore(judge.average)} | ${delta} | ${formatScore(judge.min)} | ${formatScore(judge.max)} |`,
    );
  });
  lines.push("");

  if (aggregation.deviationTeamCount > 0) {
    lines.push("## 5. 확인이 필요한 팀");
    lines.push("");
    aggregation.teams
      .filter((team) => team.deviation)
      .forEach((team) => {
        lines.push(
          `- ${team.team}: 점수 폭 ${formatScore(team.range)}점, 표준편차 ${formatScore(team.stdev)}점, 점수 ${team.scores.map((score) => `${score.judge} ${formatScore(score.score)}`).join(", ")}`,
        );
      });
    lines.push("");
  }

  lines.push(`## ${aggregation.deviationTeamCount > 0 ? 6 : 5}. 전체 총평`);
  lines.push("");
  analysis.overall.highlights.forEach((item) => lines.push(`- ${item}`));
  lines.push("");
  if (analysis.overall.cautions.length > 0) {
    lines.push("확인이 필요한 점:");
    lines.push("");
    analysis.overall.cautions.forEach((item) => lines.push(`- ${item}`));
    lines.push("");
  }

  const awardHeading = aggregation.deviationTeamCount > 0 ? 7 : 6;
  lines.push(`## ${awardHeading}. 수상 사유서`);
  lines.push("");
  analysis.awards.forEach((award) => {
    lines.push(`### ${award.rank}위 ${award.team}`);
    lines.push("");
    lines.push(award.citation);
    lines.push("");
    lines.push(`발표 멘트: "${award.announcement}"`);
    lines.push("");
  });

  lines.push(`## ${awardHeading + 1}. 팀별 요약`);
  lines.push("");
  analysis.teams.forEach((feedback) => {
    const team = aggregation.teams.find((entry) => entry.team === feedback.team);
    lines.push(
      `### ${feedback.team}${team ? ` (${team.rank}위, 평균 ${formatScore(team.average)}점)` : ""}`,
    );
    lines.push("");
    lines.push(feedback.note);
    lines.push("");
    lines.push("강점");
    feedback.strengths.forEach((item) => lines.push(`- ${item}`));
    lines.push("");
    lines.push("보완점");
    feedback.improvements.forEach((item) => lines.push(`- ${item}`));
    lines.push("");
  });

  lines.push(`## ${awardHeading + 2}. 참가팀 피드백 메일 초안`);
  lines.push("");
  analysis.emails.forEach((email) => {
    lines.push(`### ${email.team}`);
    lines.push("");
    lines.push(`제목: ${email.subject}`);
    lines.push("");
    lines.push("```text");
    lines.push(email.body);
    lines.push("```");
    lines.push("");
  });

  if (aggregation.warnings.length > 0) {
    lines.push("## 참고");
    lines.push("");
    aggregation.warnings.forEach((warning) => lines.push(`- ${warning}`));
    lines.push("");
  }

  lines.push("---");
  lines.push("");
  if (mode === "demo") {
    lines.push("이 브리프는 규칙 기반 데모 분석으로 만들어졌습니다. API 키를 연결하면 심사 코멘트를 반영한 분석이 생성됩니다.");
  }
  lines.push("JudgeBrief로 작성했습니다. 모든 수치는 업로드한 심사 표에서 계산했습니다.");

  return lines.join("\n");
}

export function briefFileName(title: string): string {
  const safe = title
    .replace(/[\\/:*?"<>|]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 40);
  return `${safe || "심사 브리프"}.md`;
}
