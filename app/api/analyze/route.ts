import { analyzeWithClaude, ClaudeError, DEFAULT_MODEL } from "@/lib/claude";
import { buildDemoAnalysis } from "@/lib/demo-analysis";
import type { AnalyzePayload, AnalyzeResponse, TeamJudgeScore } from "@/lib/types";

export const runtime = "nodejs";
export const maxDuration = 120;

const DEMO_NOTICE =
  "API 키가 없어 규칙 기반 데모 분석을 반환했습니다. .env.local에 ANTHROPIC_API_KEY를 넣거나 분석 설정에서 키를 직접 입력하면 클로드 분석을 사용할 수 있습니다.";

function badRequest(message: string) {
  return Response.json({ mode: "demo", model: "none", error: message }, { status: 400 });
}

function toNumber(value: unknown, fallback = 0): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

function parsePayload(body: unknown): AnalyzePayload {
  if (!body || typeof body !== "object") {
    throw new Error("요청 본문이 비어 있습니다.");
  }
  const source = body as Record<string, unknown>;
  const rawTeams = source.teams;

  if (!Array.isArray(rawTeams) || rawTeams.length === 0) {
    throw new Error("분석할 팀 데이터가 없습니다. 먼저 심사 점수를 불러와 주세요.");
  }

  const teams = rawTeams.map((item, index) => {
    const entry = (item ?? {}) as Record<string, unknown>;
    const name = typeof entry.team === "string" ? entry.team.trim() : "";
    if (!name) {
      throw new Error(`${index + 1}번째 팀 이름이 비어 있습니다.`);
    }

    const rawScores = Array.isArray(entry.scores) ? entry.scores : [];
    const scores: TeamJudgeScore[] = rawScores.map((score) => {
      const record = (score ?? {}) as Record<string, unknown>;
      return {
        judge: typeof record.judge === "string" ? record.judge.trim() : "심사위원",
        score: toNumber(record.score),
        comment: typeof record.comment === "string" ? record.comment : undefined,
      };
    });

    return {
      team: name,
      rank: Math.max(1, Math.round(toNumber(entry.rank, index + 1))),
      average: toNumber(entry.average),
      total: toNumber(entry.total),
      min: toNumber(entry.min),
      max: toNumber(entry.max),
      range: toNumber(entry.range),
      stdev: toNumber(entry.stdev),
      deviation: Boolean(entry.deviation),
      judgeCount: toNumber(entry.judgeCount, scores.length),
      scores,
    };
  });

  const overallSource = (source.overall ?? {}) as Record<string, unknown>;
  const thresholdsSource = (source.thresholds ?? {}) as Record<string, unknown>;

  return {
    title:
      typeof source.title === "string" && source.title.trim().length > 0
        ? source.title.trim()
        : "해커톤 본선 심사",
    scale: toNumber(source.scale, 100),
    thresholds: {
      range: toNumber(thresholdsSource.range, 15),
      stdev: toNumber(thresholdsSource.stdev, 7),
    },
    judgeNames: Array.isArray(source.judgeNames)
      ? source.judgeNames.filter((name): name is string => typeof name === "string")
      : [],
    teams,
    judges: Array.isArray(source.judges)
      ? source.judges.map((judge) => {
          const record = (judge ?? {}) as Record<string, unknown>;
          return {
            judge: typeof record.judge === "string" ? record.judge : "심사위원",
            judged: toNumber(record.judged),
            average: toNumber(record.average),
            delta: toNumber(record.delta),
            min: toNumber(record.min),
            max: toNumber(record.max),
          };
        })
      : [],
    overall: {
      teamCount: toNumber(overallSource.teamCount, teams.length),
      judgeCount: toNumber(overallSource.judgeCount, 0),
      rowCount: toNumber(overallSource.rowCount, 0),
      average: toNumber(overallSource.average),
      topAverage: toNumber(overallSource.topAverage),
      bottomAverage: toNumber(overallSource.bottomAverage),
    },
    demo: Boolean(source.demo),
    apiKey: typeof source.apiKey === "string" ? source.apiKey : undefined,
  };
}

export async function GET() {
  return Response.json({
    serverKeyConfigured: Boolean(process.env.ANTHROPIC_API_KEY?.trim()),
    model: process.env.ANTHROPIC_MODEL?.trim() || DEFAULT_MODEL,
  });
}

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return badRequest("JSON 본문을 읽지 못했습니다.");
  }

  let payload: AnalyzePayload;
  try {
    payload = parsePayload(body);
  } catch (error) {
    return badRequest(error instanceof Error ? error.message : "요청을 해석하지 못했습니다.");
  }

  const bodyKey =
    payload.apiKey && payload.apiKey.trim().length > 0 ? payload.apiKey.trim() : undefined;
  const envKey = process.env.ANTHROPIC_API_KEY?.trim();
  const apiKey = envKey || bodyKey;
  const demoRequested = payload.demo === true;

  if (demoRequested || !apiKey) {
    const response: AnalyzeResponse = {
      mode: "demo",
      model: "rule-based",
      notice: demoRequested
        ? "요청에 따라 규칙 기반 데모 분석을 반환했습니다. 실제 클로드 분석은 API 키를 연결하면 사용할 수 있습니다."
        : DEMO_NOTICE,
      analysis: buildDemoAnalysis(payload),
    };
    return Response.json(response);
  }

  try {
    const { analysis, model } = await analyzeWithClaude(payload, apiKey);
    const response: AnalyzeResponse = {
      mode: "claude",
      model,
      notice: envKey
        ? undefined
        : "브라우저에서 입력한 API 키로 분석했습니다. 키는 저장하지 않습니다.",
      analysis,
    };
    return Response.json(response);
  } catch (error) {
    const status = error instanceof ClaudeError ? error.status : 502;
    const message = error instanceof Error ? error.message : "클로드 분석에 실패했습니다.";
    return Response.json({ error: message }, { status });
  }
}
