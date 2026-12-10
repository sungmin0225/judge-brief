import { formatScore } from "./scoring";
import type { AnalyzePayload } from "./types";

/**
 * 클로드 API 호출과 클로드 Pro 프롬프트가 같은 지침을 쓰도록 한 곳에 모아 둡니다.
 * 마지막 줄(도구 호출)은 API 경로에서만 덧붙입니다.
 */
export const ANALYSIS_GUIDE = `당신은 해커톤 심사 운영을 오래 해 온 운영 담당자입니다. 심사 점수 표를 받아 시상식 발표와 참가팀 안내에 바로 쓸 수 있는 브리프를 씁니다.

지침:
- 모든 문장은 한국어로 씁니다.
- 주어진 숫자만 사용합니다. 기업명, 인원, 일정, 수상 이력처럼 데이터에 없는 사실을 만들지 않습니다.
- 점수 근거를 문장에 넣습니다. 평균, 최저 점수, 최고 점수, 점수 폭, 표준편차 중 해당되는 값을 씁니다.
- 가운뎃점 기호(U+00B7)를 쓰지 않습니다. 필요하면 쉼표나 슬래시를 씁니다.
- '은(는)', '이(가)'처럼 두 형태를 함께 쓰지 않습니다. 팀 이름이나 사람 이름의 받침에 맞춰 조사를 하나만 씁니다.
- 과장된 수식어와 감탄을 줄이고, 담당자가 그대로 읽어도 어색하지 않은 담백한 문장을 씁니다.
- 팀별 강점 3개와 보완점 3개를 각각 한 문장으로 씁니다.
- 수상 사유서는 2문장에서 4문장, 사회자 발표 멘트는 1문장에서 2문장입니다.
- 참가팀 피드백 메일은 정중한 존댓말로 인사, 결과 요약, 강점, 보완 제안, 마무리 순서로 씁니다. 본문은 300자에서 700자 사이입니다.
- 심사위원 간 편차가 큰 팀은 수상 사유서와 피드백에서 그 사실을 담백하게 언급합니다.`;

/** 브리프 결과의 JSON 구조입니다. API는 tool_choice 로, Pro 는 프롬프트 본문으로 강제합니다. */
export const BRIEF_SCHEMA = {
  type: "object",
  properties: {
    overall: {
      type: "object",
      properties: {
        headline: { type: "string", description: "한 줄 제목, 40자 이내" },
        summary: { type: "string", description: "전체 심사 총평, 3문장에서 5문장" },
        highlights: {
          type: "array",
          items: { type: "string" },
          description: "이번 심사에서 눈에 띈 점 3개에서 4개",
        },
        cautions: {
          type: "array",
          items: { type: "string" },
          description: "운영자가 확인해야 할 점 2개에서 4개",
        },
      },
      required: ["headline", "summary", "highlights", "cautions"],
    },
    awards: {
      type: "array",
      description: "1위부터 3위까지 수상팀",
      items: {
        type: "object",
        properties: {
          rank: { type: "integer" },
          team: { type: "string" },
          citation: { type: "string", description: "시상 사유서" },
          announcement: { type: "string", description: "사회자 발표 멘트" },
        },
        required: ["rank", "team", "citation", "announcement"],
      },
    },
    teams: {
      type: "array",
      description: "모든 참가팀의 요약",
      items: {
        type: "object",
        properties: {
          team: { type: "string" },
          strengths: { type: "array", items: { type: "string" } },
          improvements: { type: "array", items: { type: "string" } },
          note: { type: "string", description: "한 줄 총평" },
        },
        required: ["team", "strengths", "improvements", "note"],
      },
    },
    emails: {
      type: "array",
      description: "모든 참가팀의 피드백 메일 초안",
      items: {
        type: "object",
        properties: {
          team: { type: "string" },
          subject: { type: "string" },
          body: { type: "string" },
        },
        required: ["team", "subject", "body"],
      },
    },
  },
  required: ["overall", "awards", "teams", "emails"],
} as const;

/** 집계 결과를 클로드가 읽을 수 있는 한국어 데이터 블록으로 만듭니다. */
export function buildScoreBriefing(payload: AnalyzePayload): string {
  const table = payload.teams.map((team) => ({
    팀: team.team,
    순위: team.rank,
    평균: team.average,
    총점: team.total,
    최저: team.min,
    최고: team.max,
    점수폭: team.range,
    표준편차: team.stdev,
    편차주의: team.deviation,
    채점: team.scores.map((score) => ({
      심사위원: score.judge,
      점수: score.score,
      코멘트: score.comment ?? "",
    })),
  }));

  return [
    `대회명: ${payload.title}`,
    `점수 만점: ${payload.scale}점`,
    `편차 기준: 점수 폭 ${formatScore(payload.thresholds.range)}점 이상 또는 표준편차 ${formatScore(payload.thresholds.stdev)}점 이상`,
    `참가팀 ${payload.overall.teamCount}팀, 심사위원 ${payload.overall.judgeCount}명, 전체 평균 ${formatScore(payload.overall.average)}점`,
    "",
    "심사위원 성향:",
    ...payload.judges.map(
      (judge) =>
        `- ${judge.judge}: 평균 ${formatScore(judge.average)}점, ${judge.judged}건 채점, 전체 평균 대비 ${judge.delta >= 0 ? "+" : ""}${formatScore(judge.delta)}점`,
    ),
    "",
    "팀별 집계와 채점 기록:",
    JSON.stringify(table, null, 2),
  ].join("\n");
}
