const HANGUL_START = 0xac00;
const HANGUL_END = 0xd7a3;

type JosaKind = "은/는" | "이/가" | "을/를" | "과/와" | "으로/로";

function lastHangul(word: string): string | null {
  for (let index = word.length - 1; index >= 0; index -= 1) {
    const code = word.charCodeAt(index);
    if (code >= HANGUL_START && code <= HANGUL_END) return word[index];
  }
  return null;
}

function hasBatchim(word: string): boolean {
  const char = lastHangul(word);
  if (!char) return false;
  const code = char.charCodeAt(0);
  return (code - HANGUL_START) % 28 !== 0;
}

/** 받침 유무에 맞춰 조사를 고릅니다. 예: 팀 루프는, 팀 백지는 */
export function josa(word: string, kind: JosaKind): string {
  const batchim = hasBatchim(word);
  switch (kind) {
    case "은/는":
      return batchim ? "은" : "는";
    case "이/가":
      return batchim ? "이" : "가";
    case "을/를":
      return batchim ? "을" : "를";
    case "과/와":
      return batchim ? "과" : "와";
    case "으로/로":
      return batchim ? "으로" : "로";
    default:
      return "";
  }
}

export function withJosa(word: string, kind: JosaKind): string {
  return `${word}${josa(word, kind)}`;
}
