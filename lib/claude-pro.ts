import { ANALYSIS_GUIDE, BRIEF_SCHEMA, buildScoreBriefing } from "./brief-prompt";
import { normalizeAnalysis } from "./claude";
import { buildDemoAnalysis } from "./demo-analysis";
import type { Analysis, AnalyzePayload } from "./types";

/** 클로드 Pro 구독자는 이 주소에서 새 대화를 열고 프롬프트를 붙여넣으면 됩니다. */
export const CLAUDE_NEW_CHAT_URL = "https://claude.ai/new";

export class ClaudeProParseError extends Error {
  /** 다음에 무엇을 하면 되는지 알려 주는 한 줄 안내입니다. */
  hint?: string;

  constructor(message: string, hint?: string) {
    super(message);
    this.name = "ClaudeProParseError";
    this.hint = hint;
  }
}

/**
 * 클로드 Pro 대화창에 그대로 붙여넣는 프롬프트를 만듭니다.
 * 집계 수치와 채점 코멘트를 모두 넣고, 대시보드 스키마에 맞는 JSON 하나로만 답하도록 지시합니다.
 */
export function buildClaudeProPrompt(payload: AnalyzePayload): string {
  return [
    ANALYSIS_GUIDE,
    "",
    "지금부터 아래 심사 데이터를 읽고 이번 대회의 심사 브리프를 작성합니다.",
    "심사 데이터는 이미 집계가 끝난 값이니 다시 계산하지 말고 그대로 근거로 씁니다.",
    "",
    "## 출력 형식",
    "아래 JSON 스키마와 같은 구조의 JSON 객체 하나로만 답합니다. 스키마에 없는 항목은 넣지 않습니다.",
    JSON.stringify(BRIEF_SCHEMA, null, 2),
    "",
    "출력 규칙:",
    "- 답변은 JSON 하나로 끝냅니다. 인사, 설명, 마무리 문장을 JSON 앞뒤에 붙이지 않습니다.",
    "- 코드블록을 쓸 때는 ```json 으로 시작하는 블록 하나에 JSON만 넣습니다.",
    "- 문자열 안에서 줄을 바꿔야 하면 실제 줄바꿈 대신 \\n 을 씁니다.",
    `- teams와 emails에는 참가팀 ${payload.teams.length}팀을 빠짐없이 넣고, 팀 이름은 아래 심사 데이터의 표기와 똑같이 씁니다.`,
    "- awards는 1위부터 3위까지 넣고, 비교할 팀이 3팀보다 적으면 있는 만큼만 넣습니다.",
    "- JSON을 다 쓴 뒤 스스로 형식을 한 번 점검합니다. 쉼표, 따옴표, 중괄호가 어긋나면 다시 작성합니다.",
    "",
    "응답 골격 예시(값만 실제 내용으로 바꿉니다):",
    '{"overall":{"headline":"한 줄 제목","summary":"총평 본문","highlights":["눈에 띈 점"],"cautions":["확인할 점"]},"awards":[{"rank":1,"team":"팀 이름","citation":"시상 사유서","announcement":"사회자 멘트"}],"teams":[{"team":"팀 이름","strengths":["강점"],"improvements":["보완점"],"note":"한 줄 총평"}],"emails":[{"team":"팀 이름","subject":"메일 제목","body":"메일 본문"}]}',
    "",
    "## 심사 데이터",
    buildScoreBriefing(payload),
  ].join("\n");
}

/** 문자열 안의 중괄호를 세지 않도록 문자열 상태를 추적하며 짝이 맞는 객체 끝을 찾습니다. */
function findObjectEnd(text: string, start: number): number {
  let depth = 0;
  let inString = false;
  let escaped = false;

  for (let index = start; index < text.length; index += 1) {
    const char = text[index];

    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (char === "\\") {
        escaped = true;
      } else if (char === '"') {
        inString = false;
      }
      continue;
    }

    if (char === '"') {
      inString = true;
    } else if (char === "{") {
      depth += 1;
    } else if (char === "}") {
      depth -= 1;
      if (depth === 0) return index;
    }
  }

  return -1;
}

/** 답변 안에서 중괄호 짝이 맞는 JSON 후보를 모두 뽑아 둡니다. 설명 문장이 섞여 있어도 찾습니다. */
export function findJsonObjectCandidates(text: string): string[] {
  const candidates: string[] = [];
  let index = text.indexOf("{");

  while (index !== -1) {
    const end = findObjectEnd(text, index);
    if (end === -1) {
      index = text.indexOf("{", index + 1);
      continue;
    }
    candidates.push(text.slice(index, end + 1));
    index = text.indexOf("{", end + 1);
  }

  return candidates;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  if (Array.isArray(value)) {
    const first = value.find((item) => item && typeof item === "object" && !Array.isArray(item));
    return asRecord(first ?? null);
  }
  if (value && typeof value === "object") return value as Record<string, unknown>;
  return null;
}

function tryParse(candidate: string): Record<string, unknown> | null {
  try {
    return asRecord(JSON.parse(candidate));
  } catch {
    return null;
  }
}

/**
 * 클로드 답변에서 JSON만 꺼냅니다.
 * 순수 JSON, ```json 코드블록, 앞뒤에 설명이 붙은 응답을 모두 처리합니다.
 */
export function extractJsonObject(source: string): Record<string, unknown> {
  const text = source.replace(/^\uFEFF/, "").replace(/\u0000/g, "").trim();

  if (!text) {
    throw new ClaudeProParseError(
      "붙여넣은 내용이 비어 있습니다.",
      "클로드가 보낸 답변 전체를 복사해 다시 붙여넣어 주세요.",
    );
  }

  const direct = tryParse(text);
  if (direct) return direct;

  const fencePattern = /```[ \t]*[a-zA-Z]*[ \t]*\r?\n?([\s\S]*?)```/g;
  for (const match of text.matchAll(fencePattern)) {
    const inner = match[1].trim();
    if (!inner) continue;
    const fenced = tryParse(inner);
    if (fenced) return fenced;
    for (const candidate of findJsonObjectCandidates(inner)) {
      const parsed = tryParse(candidate);
      if (parsed) return parsed;
    }
  }

  for (const candidate of findJsonObjectCandidates(text)) {
    const parsed = tryParse(candidate);
    if (parsed) return parsed;
  }

  const hasObject = findJsonObjectCandidates(text).length > 0;
  if (hasObject) {
    throw new ClaudeProParseError(
      "JSON 형식이 조금 어긋나서 읽지 못했습니다.",
      "쉼표와 따옴표를 확인하거나, 클로드에 '방금 결과를 JSON 코드블록 하나로만 다시 보내 줘'라고 요청해 다시 받아 보세요.",
    );
  }

  throw new ClaudeProParseError(
    "답변에서 JSON을 찾지 못했습니다.",
    "JSON 코드블록이 포함된 답변인지 확인하세요. 설명만 있는 답변이면 클로드에 JSON으로 다시 요청해 주세요.",
  );
}

const BRIEF_KEYS = ["overall", "awards", "teams", "emails"] as const;
const MAX_LISTED_TEAMS = 3;

function teamNamesIn(value: unknown): Set<string> {
  if (!Array.isArray(value)) return new Set();
  const names = value
    .map((item) => {
      const entry = (item ?? {}) as Record<string, unknown>;
      return typeof entry.team === "string" ? entry.team.trim() : "";
    })
    .filter((name) => name.length > 0);
  return new Set(names);
}

function describeMissing(names: string[]): string {
  const listed = names.slice(0, MAX_LISTED_TEAMS).join(", ");
  return names.length > MAX_LISTED_TEAMS ? `${listed} 외 ${names.length - MAX_LISTED_TEAMS}팀` : listed;
}

function collectWarnings(source: Record<string, unknown>, payload: AnalyzePayload): string[] {
  const warnings: string[] = [];
  const overall = (source.overall ?? {}) as Record<string, unknown>;

  if (typeof overall.headline !== "string" || overall.headline.trim().length === 0) {
    warnings.push("총평 제목이 비어 있어 기본 문장으로 채웠습니다.");
  }
  if (typeof overall.summary !== "string" || overall.summary.trim().length === 0) {
    warnings.push("총평 본문이 비어 있어 기본 문장으로 채웠습니다.");
  }

  if (!Array.isArray(source.awards) || source.awards.length === 0) {
    warnings.push("수상 사유서가 없어 규칙 기반 초안으로 채웠습니다.");
  }

  const feedbackNames = teamNamesIn(source.teams);
  const missingFeedback = payload.teams
    .map((team) => team.team)
    .filter((team) => !feedbackNames.has(team));
  if (missingFeedback.length > 0) {
    warnings.push(
      `${describeMissing(missingFeedback)}의 팀별 요약이 없어 규칙 기반 문장으로 채웠습니다.`,
    );
  }

  const emailNames = teamNamesIn(source.emails);
  const missingEmails = payload.teams.map((team) => team.team).filter((team) => !emailNames.has(team));
  if (missingEmails.length > 0) {
    warnings.push(
      `${describeMissing(missingEmails)}의 피드백 메일이 없어 규칙 기반 초안으로 채웠습니다.`,
    );
  }

  return warnings;
}

export type ClaudeProResult = {
  analysis: Analysis;
  /** 응답에서 빠진 부분을 규칙 기반 결과로 채웠을 때의 안내 문구 */
  warnings: string[];
};

/**
 * 붙여넣은 클로드 답변을 대시보드용 분석 결과로 바꿉니다.
 * 빠지거나 비어 있는 항목은 기존 API 경로와 같은 규칙으로 채웁니다.
 */
export function parseClaudeProResponse(source: string, payload: AnalyzePayload): ClaudeProResult {
  const raw = extractJsonObject(source);
  const hasBrief = BRIEF_KEYS.some((key) => key in raw);

  if (!hasBrief) {
    throw new ClaudeProParseError(
      "JSON은 읽었지만 브리프 항목이 없습니다.",
      "overall, awards, teams, emails 중 하나 이상이 들어 있어야 합니다. 클로드가 보낸 답변 전체를 다시 확인해 주세요.",
    );
  }

  return {
    analysis: normalizeAnalysis(raw, payload),
    warnings: collectWarnings(raw, payload),
  };
}

/**
 * 체험용 예시 응답입니다. 실제 클로드 답변 대신 붙여넣어 흐름을 확인할 수 있도록
 * 같은 스키마의 JSON을 코드블록으로 감싸 돌려줍니다.
 */
export function buildExampleProResponse(payload: AnalyzePayload): string {
  const analysis = buildDemoAnalysis(payload);
  return ["```json", JSON.stringify(analysis, null, 2), "```"].join("\n");
}
