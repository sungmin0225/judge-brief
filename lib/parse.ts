import type { ScoreRow } from "./types";

export type ParsedTable = {
  headers: string[];
  rows: string[][];
};

export type ParsedScores = {
  rows: ScoreRow[];
  warnings: string[];
  /** long: 팀/심사위원/점수 열, wide: 팀 + 심사위원 열 */
  format: "long" | "wide";
  headers: string[];
};

const TEAM_ALIASES = ["팀", "팀명", "팀이름", "참가팀", "team", "teamname", "name"];
const JUDGE_ALIASES = ["심사위원", "심사위원명", "심사위원이름", "평가자", "평가위원", "judge", "judgename", "evaluator"];
const SCORE_ALIASES = ["점수", "총점", "득점", "평점", "score", "totalscore", "점수100", "100점"];
const COMMENT_ALIASES = ["코멘트", "의견", "평", "비고", "메모", "comment", "comments", "note", "review"];

function normalizeHeader(value: string): string {
  return value
    .replace(/^\uFEFF/, "")
    .trim()
    .toLowerCase()
    .replace(/[\s()[\]{}<>"']/g, "")
    .replace(/[:/\\._-]/g, "");
}

function findColumn(headers: string[], aliases: string[]): number {
  const normalized = headers.map(normalizeHeader);
  for (const alias of aliases) {
    const index = normalized.indexOf(normalizeHeader(alias));
    if (index !== -1) return index;
  }
  // 부분 일치 (예: "심사위원 점수")
  for (let i = 0; i < normalized.length; i += 1) {
    if (aliases.some((alias) => normalized[i].includes(normalizeHeader(alias)))) return i;
  }
  return -1;
}

function detectDelimiter(text: string): string {
  const firstLine = text.split(/\r?\n/).find((line) => line.trim().length > 0) ?? "";
  const candidates: { delimiter: string; count: number }[] = [
    { delimiter: "\t", count: (firstLine.match(/\t/g) ?? []).length },
    { delimiter: ",", count: (firstLine.match(/,/g) ?? []).length },
    { delimiter: ";", count: (firstLine.match(/;/g) ?? []).length },
  ];
  candidates.sort((a, b) => b.count - a.count);
  return candidates[0].count > 0 ? candidates[0].delimiter : ",";
}

/** 따옴표로 감싼 값과 줄바꿈을 처리하는 간단한 구분자 파서 */
export function parseDelimited(text: string): ParsedTable {
  const source = text.replace(/^\uFEFF/, "");
  const delimiter = detectDelimiter(source);
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < source.length; i += 1) {
    const char = source[i];

    if (inQuotes) {
      if (char === '"') {
        if (source[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += char;
      }
      continue;
    }

    if (char === '"') {
      inQuotes = true;
    } else if (char === delimiter) {
      row.push(field);
      field = "";
    } else if (char === "\n") {
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else if (char !== "\r") {
      field += char;
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }

  const cleaned = rows
    .map((cells) => cells.map((cell) => cell.trim()))
    .filter((cells) => cells.some((cell) => cell.length > 0));

  if (cleaned.length === 0) {
    return { headers: [], rows: [] };
  }

  return { headers: cleaned[0], rows: cleaned.slice(1) };
}

function parseScore(raw: string): number | null {
  if (!raw) return null;
  const cleaned = raw.replace(/[^0-9.-]/g, "");
  if (!cleaned || cleaned === "-" || cleaned === ".") return null;
  const value = Number(cleaned);
  if (!Number.isFinite(value)) return null;
  return value;
}

function isNumericCell(raw: string): boolean {
  const value = parseScore(raw);
  return value !== null;
}

/**
 * 붙여넣은 표나 CSV를 심사 기록으로 바꿉니다.
 * 열 이름이 "팀 / 심사위원 / 점수"면 긴 형식, "팀 + 심사위원 이름들"이면 넓은 형식으로 읽습니다.
 */
export function parseScoreTable(text: string): ParsedScores {
  const { headers, rows } = parseDelimited(text);

  if (headers.length === 0) {
    throw new Error("표에서 열 이름을 찾지 못했습니다. 첫 줄에 열 이름을 넣어 주세요.");
  }

  const teamIndex = findColumn(headers, TEAM_ALIASES);
  if (teamIndex === -1) {
    throw new Error("팀 이름 열을 찾지 못했습니다. 첫 줄에 '팀' 또는 '팀명' 열을 넣어 주세요.");
  }

  const rawJudgeIndex = findColumn(headers, JUDGE_ALIASES);
  const rawScoreIndex = findColumn(headers, SCORE_ALIASES);
  const rawCommentIndex = findColumn(headers, COMMENT_ALIASES);

  const judgeIndex = rawJudgeIndex === teamIndex ? -1 : rawJudgeIndex;
  const scoreIndex = rawScoreIndex === teamIndex ? -1 : rawScoreIndex;
  const commentIndex =
    rawCommentIndex === teamIndex ||
    rawCommentIndex === judgeIndex ||
    rawCommentIndex === scoreIndex
      ? -1
      : rawCommentIndex;

  if (scoreIndex !== -1) {
    const warnings: string[] = [];
    const collected = new Map<string, ScoreRow>();
    let skipped = 0;

    rows.forEach((cells) => {
      const team = (cells[teamIndex] ?? "").trim();
      const score = parseScore(cells[scoreIndex] ?? "");
      if (!team && score === null) return;
      if (!team) {
        skipped += 1;
        return;
      }
      if (score === null) {
        skipped += 1;
        return;
      }
      if (score < 0) {
        skipped += 1;
        return;
      }
      const judge =
        judgeIndex !== -1 ? (cells[judgeIndex] ?? "").trim() || "심사위원" : "심사위원";
      const comment =
        commentIndex !== -1 ? (cells[commentIndex] ?? "").trim() || undefined : undefined;
      const key = `${team}::${judge}`;
      if (collected.has(key)) {
        warnings.push(`${team} / ${judge} 점수가 여러 번 나와 마지막 값을 사용했습니다.`);
      }
      collected.set(key, { team, judge, score, comment });
    });

    if (skipped > 0) {
      warnings.push(`점수나 팀 이름이 비어 있는 ${skipped}개 행을 건너뛰었습니다.`);
    }

    const result = [...collected.values()];
    if (result.length === 0) {
      throw new Error("점수를 읽지 못했습니다. 점수 열에 숫자가 들어 있는지 확인해 주세요.");
    }

    return { rows: result, warnings, format: "long", headers };
  }

  // 넓은 형식: 팀 열을 뺀 숫자 열을 심사위원 이름으로 사용
  const judgeColumns = headers
    .map((header, index) => ({ header, index }))
    .filter(({ index }) => index !== teamIndex && index !== commentIndex)
    .filter(({ index }) => rows.some((cells) => isNumericCell(cells[index] ?? "")));

  if (judgeColumns.length === 0) {
    throw new Error(
      "점수 열을 찾지 못했습니다. '점수' 열을 넣거나, 심사위원 이름을 열 이름으로 사용해 주세요.",
    );
  }

  const warnings: string[] = [];
  const parsed: ScoreRow[] = [];
  let skipped = 0;

  rows.forEach((cells) => {
    const team = (cells[teamIndex] ?? "").trim();
    if (!team) return;
    judgeColumns.forEach(({ header, index }) => {
      const score = parseScore(cells[index] ?? "");
      if (score === null || score < 0) {
        skipped += 1;
        return;
      }
      parsed.push({ team, judge: header.trim() || `심사위원 ${index}`, score });
    });
  });

  if (parsed.length === 0) {
    throw new Error("점수를 읽지 못했습니다. 각 심사위원 열에 숫자 점수가 있는지 확인해 주세요.");
  }
  if (skipped > 0) {
    warnings.push(`비어 있거나 숫자가 아닌 점수 ${skipped}개를 건너뛰었습니다.`);
  }

  return { rows: parsed, warnings, format: "wide", headers };
}
