import { buildDemoAnalysis } from "./demo-analysis";
import { formatScore } from "./scoring";
import type { Analysis, AnalyzePayload } from "./types";

export const DEFAULT_MODEL = "claude-sonnet-4-20250514";
const ANTHROPIC_URL = "https://api.anthropic.com/v1/messages";

const SYSTEM_PROMPT = `당신은 해커톤 심사 운영을 오래 해 온 운영 담당자입니다. 심사 점수 표를 받아 시상식 발표와 참가팀 안내에 바로 쓸 수 있는 브리프를 씁니다.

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
- 심사위원 간 편차가 큰 팀은 수상 사유서와 피드백에서 그 사실을 담백하게 언급합니다.
- 응답은 반드시 submit_brief 도구 호출로만 제출합니다.`;

const BRIEF_SCHEMA = {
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

function buildUserPrompt(payload: AnalyzePayload): string {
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

type ClaudeContentBlock = {
  type: string;
  text?: string;
  input?: unknown;
};

type ClaudeResponse = {
  content?: ClaudeContentBlock[];
  model?: string;
  error?: { type?: string; message?: string };
};

function extractJson(text: string): unknown {
  const trimmed = text.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1] : trimmed;
  const start = candidate.indexOf("{");
  const end = candidate.lastIndexOf("}");
  if (start === -1 || end === -1 || end <= start) {
    throw new Error("모델 응답에서 JSON을 찾지 못했습니다.");
  }
  return JSON.parse(candidate.slice(start, end + 1));
}

function asStringArray(value: unknown, fallback: string[]): string[] {
  if (!Array.isArray(value)) return fallback;
  const items = value.filter(
    (item): item is string => typeof item === "string" && item.trim().length > 0,
  );
  return items.length > 0 ? items.map((item) => clean(item)) : fallback;
}

function asString(value: unknown, fallback: string): string {
  return typeof value === "string" && value.trim().length > 0 ? clean(value) : fallback;
}

/** 모델이 가운뎃점을 넣어도 화면에는 남기지 않습니다. */
function clean(value: string): string {
  return value.replace(/\u00b7/g, ", ").replace(/[ \t]+/g, " ").trim();
}

/** 모델 응답을 앱이 쓰는 형태로 다듬고, 빠진 팀은 규칙 기반 결과로 채웁니다. */
export function normalizeAnalysis(raw: unknown, payload: AnalyzePayload): Analysis {
  const demo = buildDemoAnalysis(payload);
  const source = (raw ?? {}) as Record<string, unknown>;
  const overallRaw = (source.overall ?? {}) as Record<string, unknown>;

  const overall = {
    headline: asString(overallRaw.headline, demo.overall.headline),
    summary: asString(overallRaw.summary, demo.overall.summary),
    highlights: asStringArray(overallRaw.highlights, demo.overall.highlights),
    cautions: asStringArray(overallRaw.cautions, demo.overall.cautions),
  };

  const awardsRaw = Array.isArray(source.awards) ? source.awards : [];
  const awards = awardsRaw
    .map((item) => {
      const entry = (item ?? {}) as Record<string, unknown>;
      const team = asString(entry.team, "");
      const demoAward = demo.awards.find((award) => award.team === team);
      if (!team || !demoAward) return null;
      return {
        rank: typeof entry.rank === "number" ? entry.rank : demoAward.rank,
        team,
        citation: asString(entry.citation, demoAward.citation),
        announcement: asString(entry.announcement, demoAward.announcement),
      };
    })
    .filter((award): award is NonNullable<typeof award> => award !== null)
    .sort((a, b) => a.rank - b.rank)
    .slice(0, 3);

  const teamsRaw = Array.isArray(source.teams) ? source.teams : [];
  const teams = payload.teams.map((team) => {
    const demoFeedback = demo.teams.find((feedback) => feedback.team === team.team);
    const match = teamsRaw
      .map((item) => (item ?? {}) as Record<string, unknown>)
      .find((item) => asString(item.team, "") === team.team);
    if (!match || !demoFeedback) return demoFeedback;
    return {
      team: team.team,
      strengths: asStringArray(match.strengths, demoFeedback.strengths).slice(0, 3),
      improvements: asStringArray(match.improvements, demoFeedback.improvements).slice(0, 3),
      note: asString(match.note, demoFeedback.note),
    };
  });

  const emailsRaw = Array.isArray(source.emails) ? source.emails : [];
  const emails = payload.teams.map((team) => {
    const demoEmail = demo.emails.find((email) => email.team === team.team);
    const match = emailsRaw
      .map((item) => (item ?? {}) as Record<string, unknown>)
      .find((item) => asString(item.team, "") === team.team);
    if (!demoEmail) return { team: team.team, subject: `${team.team} 심사 피드백`, body: "" };
    return {
      team: team.team,
      subject: asString(match?.subject, demoEmail.subject),
      body: asString(match?.body, demoEmail.body),
    };
  });

  return {
    overall,
    awards: awards.length > 0 ? awards : demo.awards,
    teams: teams.filter((team): team is NonNullable<typeof team> => Boolean(team)),
    emails,
  };
}

export class ClaudeError extends Error {
  status: number;

  constructor(message: string, status = 502) {
    super(message);
    this.name = "ClaudeError";
    this.status = status;
  }
}

export async function analyzeWithClaude(
  payload: AnalyzePayload,
  apiKey: string,
): Promise<{ analysis: Analysis; model: string }> {
  const model = process.env.ANTHROPIC_MODEL?.trim() || DEFAULT_MODEL;

  const response = await fetch(ANTHROPIC_URL, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({
      model,
      max_tokens: 8000,
      temperature: 0.3,
      system: SYSTEM_PROMPT,
      tools: [
        {
          name: "submit_brief",
          description: "심사 브리프 결과를 제출합니다.",
          input_schema: BRIEF_SCHEMA,
        },
      ],
      tool_choice: { type: "tool", name: "submit_brief" },
      messages: [{ role: "user", content: buildUserPrompt(payload) }],
    }),
    signal: AbortSignal.timeout(110_000),
  });

  const text = await response.text();
  let data: ClaudeResponse = {};
  try {
    data = text ? (JSON.parse(text) as ClaudeResponse) : {};
  } catch {
    throw new ClaudeError("클로드 응답을 읽지 못했습니다. 잠시 후 다시 시도해 주세요.");
  }

  if (!response.ok) {
    const detail = data.error?.message ?? text.slice(0, 300);
    if (response.status === 401) {
      throw new ClaudeError("API 키가 올바르지 않습니다. 키를 다시 확인해 주세요.", 401);
    }
    if (response.status === 429) {
      throw new ClaudeError("클로드 API 사용 한도에 걸렸습니다. 잠시 후 다시 시도해 주세요.", 429);
    }
    throw new ClaudeError(`클로드 API 오류: ${detail}`, response.status);
  }

  const blocks = data.content ?? [];
  const toolBlock = blocks.find((block) => block.type === "tool_use" && block.input);
  let parsed: unknown;
  if (toolBlock?.input) {
    parsed = toolBlock.input;
  } else {
    const textBody = blocks
      .filter((block) => block.type === "text" && block.text)
      .map((block) => block.text as string)
      .join("\n");
    if (!textBody) {
      throw new ClaudeError("클로드가 분석 결과를 비워 두었습니다. 다시 시도해 주세요.");
    }
    parsed = extractJson(textBody);
  }

  return { analysis: normalizeAnalysis(parsed, payload), model: data.model ?? model };
}
