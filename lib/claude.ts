import { ANALYSIS_GUIDE, BRIEF_SCHEMA, buildScoreBriefing } from "./brief-prompt";
import { buildDemoAnalysis } from "./demo-analysis";
import type { Analysis, AnalyzePayload } from "./types";

export const DEFAULT_MODEL = "claude-sonnet-4-20250514";
const ANTHROPIC_URL = "https://api.anthropic.com/v1/messages";

const SYSTEM_PROMPT = `${ANALYSIS_GUIDE}
- 응답은 반드시 submit_brief 도구 호출로만 제출합니다.`;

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
      max_tokens: 7000,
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
      messages: [{ role: "user", content: buildScoreBriefing(payload) }],
    }),
    signal: AbortSignal.timeout(55_000),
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
