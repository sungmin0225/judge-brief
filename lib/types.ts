/** 심사 결과 한 줄: 한 팀을 한 심사위원이 채점한 기록 */
export type ScoreRow = {
  team: string;
  judge: string;
  score: number;
  comment?: string;
};

export type TeamJudgeScore = {
  judge: string;
  score: number;
  comment?: string;
};

/** 팀별 집계 결과 */
export type TeamAggregate = {
  team: string;
  judgeCount: number;
  total: number;
  average: number;
  min: number;
  max: number;
  range: number;
  stdev: number;
  rank: number;
  /** 심사위원 간 점수 편차가 기준을 넘은 팀 */
  deviation: boolean;
  scores: TeamJudgeScore[];
};

/** 심사위원별 성향 */
export type JudgeStat = {
  judge: string;
  judged: number;
  average: number;
  /** 전체 평균 대비 차이(점). 양수면 후한 편 */
  delta: number;
  min: number;
  max: number;
};

export type Aggregation = {
  rows: ScoreRow[];
  teams: TeamAggregate[];
  judges: JudgeStat[];
  judgeNames: string[];
  /** 점수 만점 추정치 (5, 10, 100) */
  scale: number;
  thresholds: {
    range: number;
    stdev: number;
  };
  deviationTeamCount: number;
  overall: {
    teamCount: number;
    judgeCount: number;
    rowCount: number;
    average: number;
    topAverage: number;
    bottomAverage: number;
  };
  warnings: string[];
};

export type AwardDraft = {
  rank: number;
  team: string;
  /** 시상 사유서 */
  citation: string;
  /** 사회자 발표 멘트 */
  announcement: string;
};

export type TeamFeedback = {
  team: string;
  strengths: string[];
  improvements: string[];
  note: string;
};

export type FeedbackEmail = {
  team: string;
  subject: string;
  body: string;
};

export type Analysis = {
  overall: {
    headline: string;
    summary: string;
    highlights: string[];
    cautions: string[];
  };
  awards: AwardDraft[];
  teams: TeamFeedback[];
  emails: FeedbackEmail[];
};

export type AnalyzeMode = "claude" | "claude-pro" | "demo";

export type AnalyzeResponse = {
  mode: AnalyzeMode;
  model: string;
  notice?: string;
  analysis: Analysis;
};

/** 클라이언트가 /api/analyze 로 보내는 집계 요약 */
export type AnalyzePayload = {
  title: string;
  scale: number;
  thresholds: { range: number; stdev: number };
  judgeNames: string[];
  teams: {
    team: string;
    rank: number;
    average: number;
    total: number;
    min: number;
    max: number;
    range: number;
    stdev: number;
    deviation: boolean;
    judgeCount: number;
    scores: TeamJudgeScore[];
  }[];
  judges: JudgeStat[];
  overall: Aggregation["overall"];
  demo?: boolean;
  apiKey?: string;
};
