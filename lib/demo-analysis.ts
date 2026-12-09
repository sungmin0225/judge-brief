import { withJosa } from "./korean";
import { formatScore } from "./scoring";
import type { Analysis, AnalyzePayload, AwardDraft, FeedbackEmail, TeamFeedback } from "./types";

type PayloadTeam = AnalyzePayload["teams"][number];

const NEGATIVE_CUES = [
  "부족",
  "아쉽",
  "보완",
  "필요",
  "어려",
  "단순",
  "추상",
  "늦",
  "피로",
  "미흡",
  "주의",
  "모호",
  "불명확",
  "줄이",
  "많아",
  "부담",
  "먼저",
];

const POSITIVE_CUES = [
  "좋았",
  "인상",
  "뛰어",
  "안정",
  "자연",
  "명확",
  "충실",
  "설득",
  "정확",
  "감사",
  "훌륭",
  "구체",
];

const GENERIC_IMPROVEMENTS = [
  "발표 첫 30초에 문제와 해결책을 먼저 제시하면 심사위원이 흐름을 잡기 쉽습니다.",
  "핵심 기능의 사용 전후를 한 장으로 비교하면 설득력이 높아집니다.",
  "정량 지표와 검증 계획을 함께 제시하면 다음 단계 평가에 유리합니다.",
  "데모 환경을 발표 전에 두 번 이상 점검하면 현장 변수를 줄일 수 있습니다.",
  "여러 심사위원이 같은 지적을 남긴 부분을 다음 기획에서 먼저 다루면 좋습니다.",
];

function cueScore(text: string, cues: string[]): number {
  return cues.reduce((count, cue) => (text.includes(cue) ? count + 1 : count), 0);
}

function pickComment(team: PayloadTeam, mode: "strength" | "improvement") {
  const withComment = team.scores.filter(
    (score) => score.comment && score.comment.trim().length > 0,
  );
  if (withComment.length === 0) return null;

  if (mode === "strength") {
    const ranked = withComment
      .map((score) => ({
        score,
        weight: cueScore(score.comment!, POSITIVE_CUES) - cueScore(score.comment!, NEGATIVE_CUES),
      }))
      .sort((a, b) => b.weight - a.weight || b.score.score - a.score.score);
    return ranked[0] && ranked[0].weight > 0 ? ranked[0].score : null;
  }

  const ranked = withComment
    .map((score) => ({
      score,
      weight: cueScore(score.comment!, NEGATIVE_CUES) - cueScore(score.comment!, POSITIVE_CUES),
    }))
    .sort((a, b) => b.weight - a.weight || a.score.score - b.score.score);
  return ranked[0] && ranked[0].weight > 0 ? ranked[0].score : null;
}

function scoreList(team: PayloadTeam): string {
  return team.scores
    .slice()
    .sort((a, b) => b.score - a.score)
    .map((score) => `${score.judge} ${formatScore(score.score)}점`)
    .join(", ");
}

function buildAward(team: PayloadTeam, teamCount: number): AwardDraft {
  const topComment = pickComment(team, "strength");
  const highCount = team.scores.filter((score) => score.score >= 90).length;
  const sentences: string[] = [];

  sentences.push(
    `${withJosa(team.team, "은/는")} 평균 ${formatScore(team.average)}점으로 참가 ${teamCount}팀 가운데 ${team.rank}위에 올랐습니다.`,
  );
  if (highCount > 0) {
    sentences.push(`심사위원 ${team.judgeCount}명 가운데 ${highCount}명이 90점 이상을 주었습니다.`);
  } else {
    sentences.push(
      `심사위원 ${team.judgeCount}명의 점수는 ${formatScore(team.min)}점에서 ${formatScore(team.max)}점 사이로 분포했습니다.`,
    );
  }
  if (topComment) {
    sentences.push(
      `심사위원 ${withJosa(topComment.judge, "은/는")} "${topComment.comment}"라고 평가했습니다.`,
    );
  }
  if (team.deviation) {
    sentences.push(
      `다만 심사위원 간 점수 폭이 ${formatScore(team.range)}점으로 커서, 수상 이후 평가 기준을 함께 정리할 것을 권합니다.`,
    );
  }

  const announcement =
    team.rank === 1
      ? `올해의 대상은 ${team.team}입니다. 평균 ${formatScore(team.average)}점으로 가장 높은 평가를 받았습니다. 큰 박수 부탁드립니다.`
      : `${team.rank}위, ${team.team}입니다. 평균 ${formatScore(team.average)}점을 기록했습니다. 축하합니다.`;

  return {
    rank: team.rank,
    team: team.team,
    citation: sentences.join(" "),
    announcement,
  };
}

function buildTeamFeedback(team: PayloadTeam, payload: AnalyzePayload): TeamFeedback {
  const strengths: string[] = [];
  const improvements: string[] = [];
  const gap = Math.round((team.average - payload.overall.average) * 10) / 10;
  const topComment = pickComment(team, "strength");
  const lowComment = pickComment(team, "improvement");

  if (team.rank <= 3) {
    strengths.push(
      `참가 ${payload.overall.teamCount}팀 가운데 ${team.rank}위로 상위권에 들었습니다.`,
    );
  }
  if (team.max >= 90) {
    strengths.push(`${formatScore(team.max)}점을 준 심사위원이 있어 핵심 아이디어의 설득력이 확인됐습니다.`);
  }
  if (team.range <= payload.thresholds.range) {
    strengths.push(
      `심사위원 간 점수 폭이 ${formatScore(team.range)}점으로 좁아 평가가 고르게 모였습니다.`,
    );
  }
  if (gap >= 0 && team.rank > 3) {
    strengths.push(
      `평균 ${formatScore(team.average)}점으로 전체 평균 ${formatScore(payload.overall.average)}점을 넘었습니다.`,
    );
  }
  if (topComment) {
    strengths.push(`심사위원 ${topComment.judge}: "${topComment.comment}"`);
  }
  if (strengths.length < 3) {
    strengths.push(
      `심사위원 ${team.judgeCount}명 전원이 채점해 다른 팀과 같은 조건에서 비교됐습니다.`,
    );
  }
  if (strengths.length < 3) {
    strengths.push(
      `${payload.scale}점 만점 기준으로 평균의 ${formatScore(Math.round((team.average / payload.scale) * 1000) / 10)}%를 얻었습니다.`,
    );
  }

  if (team.deviation) {
    improvements.push(
      `심사위원 간 점수 폭이 ${formatScore(team.range)}점(표준편차 ${formatScore(team.stdev)}점)으로 커서 평가 근거를 더 분명히 제시할 필요가 있습니다.`,
    );
  }
  if (gap < 0) {
    improvements.push(
      `평균 ${formatScore(team.average)}점은 전체 평균보다 ${formatScore(Math.abs(gap))}점 낮습니다.`,
    );
  }
  if (lowComment) {
    improvements.push(
      `심사위원 ${withJosa(lowComment.judge, "은/는")} ${formatScore(lowComment.score)}점을 주며 "${lowComment.comment}"라고 남겼습니다.`,
    );
  }

  let cursor = team.rank % GENERIC_IMPROVEMENTS.length;
  while (improvements.length < 3) {
    improvements.push(GENERIC_IMPROVEMENTS[cursor % GENERIC_IMPROVEMENTS.length]);
    cursor += 1;
  }

  return {
    team: team.team,
    strengths: strengths.slice(0, 3),
    improvements: improvements.slice(0, 3),
    note: "규칙 기반 데모 요약입니다. Claude API를 연결하면 심사 코멘트를 읽은 문장이 생성됩니다.",
  };
}

function buildEmail(
  team: PayloadTeam,
  payload: AnalyzePayload,
  feedback: TeamFeedback,
): FeedbackEmail {
  const lines: string[] = [];
  lines.push(`안녕하세요. ${team.team} 팀원 여러분.`);
  lines.push("");
  lines.push(`${payload.title} 운영 사무국입니다. 본선 심사 결과와 심사위원 피드백을 안내드립니다.`);
  lines.push("");
  lines.push(`- 최종 순위: ${team.rank}위 (참가 ${payload.overall.teamCount}팀)`);
  lines.push(`- 평균 점수: ${formatScore(team.average)}점 (${payload.scale}점 만점)`);
  lines.push(`- 심사위원별 점수: ${scoreList(team)}`);
  lines.push("");
  lines.push("심사위원이 남긴 강점 의견");
  feedback.strengths.forEach((line, index) => lines.push(`${index + 1}. ${line}`));
  lines.push("");
  lines.push("보완 제안");
  feedback.improvements.forEach((line, index) => lines.push(`${index + 1}. ${line}`));
  lines.push("");
  lines.push("결과와 관련한 문의는 본 메일에 회신해 주시기 바랍니다. 대회에 참여해 주셔서 감사합니다.");
  lines.push("");
  lines.push(`${payload.title} 운영 사무국 드림`);

  return {
    team: team.team,
    subject: `[${payload.title}] ${team.team} 심사 결과와 피드백 안내`,
    body: lines.join("\n"),
  };
}

/** API 키가 없거나 시연 모드일 때 쓰는 규칙 기반 분석 */
export function buildDemoAnalysis(payload: AnalyzePayload): Analysis {
  const { teams, overall, judges, thresholds } = payload;
  const ordered = [...teams].sort((a, b) => a.rank - b.rank || b.average - a.average);
  const first = ordered[0];
  const last = ordered[ordered.length - 1];
  const deviationTeams = ordered.filter((team) => team.deviation);

  const headline = first
    ? `${first.team}, 평균 ${formatScore(first.average)}점으로 1위`
    : "심사 결과 집계";

  const summaryParts: string[] = [];
  if (first && last) {
    summaryParts.push(
      `참가 ${overall.teamCount}팀, 심사위원 ${overall.judgeCount}명, ${overall.rowCount}건의 채점 기록을 집계했습니다.`,
    );
    summaryParts.push(
      `전체 평균은 ${formatScore(overall.average)}점이고, 1위 ${first.team}(${formatScore(first.average)}점)와 최하위 ${last.team}(${formatScore(last.average)}점)의 차이는 ${formatScore(Math.round((first.average - last.average) * 10) / 10)}점입니다.`,
    );
  }
  summaryParts.push(
    `편차 기준(점수 폭 ${formatScore(thresholds.range)}점 또는 표준편차 ${formatScore(thresholds.stdev)}점)을 넘은 팀은 ${deviationTeams.length}팀입니다.`,
  );

  const highlights: string[] = [];
  if (first) {
    highlights.push(
      `1위 ${first.team}: 평균 ${formatScore(first.average)}점, 최저 ${formatScore(first.min)}점으로 상위권에서도 점수가 안정적입니다.`,
    );
  }
  const narrow = [...ordered].sort((a, b) => a.range - b.range)[0];
  if (narrow && narrow.judgeCount > 1) {
    highlights.push(
      `${narrow.team}: 심사위원 간 점수 폭 ${formatScore(narrow.range)}점으로 이번 심사에서 가장 일치도가 높았습니다.`,
    );
  }
  if (judges.length > 1) {
    const generous = judges[0];
    const strict = judges[judges.length - 1];
    highlights.push(
      `${generous.judge} 심사위원 평균 ${formatScore(generous.average)}점, ${strict.judge} 심사위원 평균 ${formatScore(strict.average)}점으로 ${formatScore(Math.round((generous.average - strict.average) * 10) / 10)}점 차이가 났습니다.`,
    );
  }

  const cautions: string[] = [];
  deviationTeams.forEach((team) => {
    cautions.push(
      `${team.team}: 점수 폭 ${formatScore(team.range)}점, 표준편차 ${formatScore(team.stdev)}점. 심사위원 간 해석 차이가 큰 팀입니다.`,
    );
  });
  if (cautions.length === 0) {
    cautions.push("편차 기준을 넘은 팀이 없습니다. 순위 그대로 시상해도 무리가 없습니다.");
  }
  cautions.push(
    "데모 분석은 점수 통계를 문장으로 바꾼 결과입니다. API 키를 연결하면 정성 코멘트까지 반영됩니다.",
  );

  const awards = ordered
    .filter((team) => team.rank <= 3)
    .slice(0, 3)
    .map((team) => buildAward(team, overall.teamCount));

  const feedbacks = ordered.map((team) => buildTeamFeedback(team, payload));
  const feedbackByTeam = new Map(feedbacks.map((feedback) => [feedback.team, feedback]));
  const emails = ordered.map((team) =>
    buildEmail(
      team,
      payload,
      feedbackByTeam.get(team.team) ?? { team: team.team, strengths: [], improvements: [], note: "" },
    ),
  );

  return {
    overall: {
      headline,
      summary: summaryParts.join(" "),
      highlights,
      cautions,
    },
    awards,
    teams: feedbacks,
    emails,
  };
}
