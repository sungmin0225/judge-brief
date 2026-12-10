import assert from "node:assert/strict";
import test from "node:test";
import {
  buildClaudeProPrompt,
  buildExampleProResponse,
  CLAUDE_NEW_CHAT_URL,
  ClaudeProParseError,
  extractJsonObject,
  findJsonObjectCandidates,
  parseClaudeProResponse,
} from "../lib/claude-pro";
import { buildDemoAnalysis } from "../lib/demo-analysis";
import { samplePayload } from "./fixtures";

const MIDDLE_DOT = "\u00b7";

test("클로드 Pro 프롬프트에 심사 데이터와 출력 스키마가 모두 담긴다", () => {
  const payload = samplePayload();
  const prompt = buildClaudeProPrompt(payload);

  assert.ok(prompt.includes(payload.title), "대회명이 들어 있어야 합니다");
  assert.ok(prompt.includes("overall") && prompt.includes("awards"), "스키마 키가 들어 있어야 합니다");
  assert.ok(prompt.includes("```json"), "코드블록 사용 규칙이 들어 있어야 합니다");
  assert.ok(
    prompt.includes(`참가팀 ${payload.teams.length}팀`),
    "팀 수 지시가 들어 있어야 합니다",
  );
  payload.teams.forEach((team) => {
    assert.ok(prompt.includes(team.team), `${team.team} 이 프롬프트에 있어야 합니다`);
  });
  assert.ok(prompt.includes("김서윤"), "심사위원 이름이 들어 있어야 합니다");
  assert.ok(prompt.includes("편차 기준"), "편차 기준이 들어 있어야 합니다");
  assert.ok(prompt.length > 2000, "프롬프트가 비어 있지 않아야 합니다");
});

test("프롬프트와 새 대화 주소에 가운뎃점을 쓰지 않는다", () => {
  const prompt = buildClaudeProPrompt(samplePayload());
  assert.equal(prompt.includes(MIDDLE_DOT), false);
  assert.equal(CLAUDE_NEW_CHAT_URL, "https://claude.ai/new");
});

test("순수 JSON 응답을 그대로 읽는다", () => {
  const parsed = extractJsonObject('{"overall":{"headline":"요약"},"teams":[],"emails":[],"awards":[]}');
  assert.equal((parsed.overall as Record<string, unknown>).headline, "요약");
});

test("```json 코드블록 안의 JSON을 읽는다", () => {
  const body = "```json\n{\n  \"overall\": { \"headline\": \"코드블록\" }\n}\n```";
  const parsed = extractJsonObject(body);
  assert.equal((parsed.overall as Record<string, unknown>).headline, "코드블록");
});

test("언어 표기가 없는 코드블록도 읽는다", () => {
  const body = "```\n{\"overall\":{\"headline\":\"표기 없음\"}}\n```";
  const parsed = extractJsonObject(body);
  assert.equal((parsed.overall as Record<string, unknown>).headline, "표기 없음");
});

test("앞뒤 설명이 섞인 응답에서도 JSON만 꺼낸다", () => {
  const body = [
    "심사 브리프를 작성했습니다. 아래 JSON을 확인해 주세요.",
    "",
    "{ \"overall\": { \"headline\": \"설명 섞임\", \"summary\": \"본문\" } }",
    "",
    "필요하면 수정해 드리겠습니다.",
  ].join("\n");
  const parsed = extractJsonObject(body);
  assert.equal((parsed.overall as Record<string, unknown>).headline, "설명 섞임");
});

test("문자열 안의 중괄호를 JSON 끝으로 착각하지 않는다", () => {
  const body = '설명 {예시} 그리고 결과\n{"overall":{"summary":"중괄호 { 와 } 를 문장에 씁니다"}}';
  const parsed = extractJsonObject(body);
  assert.equal(
    (parsed.overall as Record<string, unknown>).summary,
    "중괄호 { 와 } 를 문장에 씁니다",
  );
});

test("최상위 배열로 온 응답은 첫 객체를 쓴다", () => {
  const parsed = extractJsonObject('[{"overall":{"headline":"배열"}}]');
  assert.equal((parsed.overall as Record<string, unknown>).headline, "배열");
});

test("중괄호 후보를 문자열 상태까지 고려해 찾는다", () => {
  const candidates = findJsonObjectCandidates('{"a":"}{","b":{"c":1}} 그리고 {"d":2}');
  assert.equal(candidates.length, 2);
  assert.equal(candidates[0], '{"a":"}{","b":{"c":1}}');
});

test("빈 입력은 안내 문구와 함께 실패한다", () => {
  assert.throws(
    () => extractJsonObject("   \n "),
    (error: unknown) =>
      error instanceof ClaudeProParseError && error.message.includes("비어 있습니다"),
  );
});

test("JSON이 없는 답변은 안내 문구와 함께 실패한다", () => {
  assert.throws(
    () => extractJsonObject("심사 결과를 정리했습니다. 표를 다시 확인해 주세요."),
    (error: unknown) =>
      error instanceof ClaudeProParseError && error.message.includes("JSON을 찾지 못했습니다"),
  );
});

test("형식이 깨진 JSON은 다시 받으라는 안내를 준다", () => {
  assert.throws(
    () => extractJsonObject('{"overall": {"headline": "쉼표 없음" "summary": "본문"}}'),
    (error: unknown) =>
      error instanceof ClaudeProParseError &&
      error.message.includes("형식이 조금 어긋나서") &&
      typeof error.hint === "string" &&
      error.hint.includes("JSON 코드블록"),
  );
});

test("붙여넣은 응답을 대시보드 분석 결과로 바꾼다", () => {
  const payload = samplePayload();
  const { analysis, warnings } = parseClaudeProResponse(buildExampleProResponse(payload), payload);

  assert.equal(analysis.teams.length, payload.teams.length);
  assert.equal(analysis.emails.length, payload.teams.length);
  assert.equal(analysis.awards.length, 3);
  assert.ok(analysis.overall.headline.length > 0);
  assert.equal(warnings.length, 0);
});

test("예시 응답은 데모 분석과 같은 내용으로 되돌아온다", () => {
  const payload = samplePayload();
  const expected = buildDemoAnalysis(payload);
  const { analysis } = parseClaudeProResponse(buildExampleProResponse(payload), payload);

  assert.deepEqual(analysis, expected);
});

test("응답에서 빠진 팀은 규칙 기반 문장으로 채우고 알려 준다", () => {
  const payload = samplePayload();
  const partial = {
    overall: { headline: "일부만 온 응답", summary: "요약", highlights: ["가"], cautions: ["나"] },
    awards: [],
    teams: [{ team: payload.teams[0].team, strengths: ["강점"], improvements: ["보완"], note: "총평" }],
    emails: [],
  };

  const { analysis, warnings } = parseClaudeProResponse(
    "```json\n" + JSON.stringify(partial) + "\n```",
    payload,
  );

  assert.equal(analysis.teams.length, payload.teams.length);
  assert.equal(analysis.overall.headline, "일부만 온 응답");
  assert.equal(analysis.awards.length, 3);
  assert.ok(warnings.some((warning) => warning.includes("팀별 요약이 없어")));
  assert.ok(warnings.some((warning) => warning.includes("피드백 메일이 없어")));
  assert.ok(warnings.some((warning) => warning.includes("수상 사유서가 없어")));
});

test("브리프 항목이 없는 JSON은 따로 알려 준다", () => {
  assert.throws(
    () => parseClaudeProResponse('{"message":"모르겠습니다"}', samplePayload()),
    (error: unknown) =>
      error instanceof ClaudeProParseError && error.message.includes("브리프 항목이 없습니다"),
  );
});

test("응답의 팀 이름 표기가 달라도 집계 기준 팀은 유지된다", () => {
  const payload = samplePayload();
  const onlyFirst = {
    overall: { headline: "이름 확인", summary: "요약", highlights: [], cautions: [] },
    awards: [],
    teams: [{ team: "없는 팀", strengths: [], improvements: [], note: "" }],
    emails: [],
  };

  const { analysis } = parseClaudeProResponse(JSON.stringify(onlyFirst), payload);
  assert.deepEqual(
    analysis.teams.map((team) => team.team),
    payload.teams.map((team) => team.team),
  );
});

test("응답에 들어온 가운뎃점은 화면 문장에서 지운다", () => {
  const payload = samplePayload();
  const withDot = {
    overall: {
      headline: ["루프", "백지", "온도"].join(MIDDLE_DOT),
      summary: "요약입니다.",
      highlights: ["가" + MIDDLE_DOT + "나"],
      cautions: ["다"],
    },
    awards: [],
    teams: [],
    emails: [],
  };

  const { analysis } = parseClaudeProResponse(JSON.stringify(withDot), payload);
  assert.equal(analysis.overall.headline.includes(MIDDLE_DOT), false);
  assert.equal(analysis.overall.highlights[0].includes(MIDDLE_DOT), false);
});

test("예시 응답은 코드블록 하나로 감싼다", () => {
  const example = buildExampleProResponse(samplePayload());
  assert.ok(example.startsWith("```json"));
  assert.ok(example.trimEnd().endsWith("```"));
  assert.equal(example.split("```").length, 3);
});
