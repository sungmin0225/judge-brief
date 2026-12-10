# CUSTOMIZE: 사후 심사 브리프 모듈 (`judge-brief`)

행사마다 이 저장소를 복제해 심사 맥락, 문체 지침, 브랜드, 샘플 문구를 바꿔 쓰기 위한 안내입니다. 집계 로직(`lib/scoring.ts`)과 응답 파서(`lib/parse.ts`)는 원칙적으로 그대로 두고, 심사 기준이나 입력 형식이 다를 때만 손댑니다.

- 확인 기준일: 2026-12-10
- 스택: Next.js 16 App Router, React 19, TypeScript, Tailwind CSS 4, 클로드 API(선택)
- 화면: `/` 단일 화면
- API: `POST /api/analyze` (Node 런타임, 최대 60초), `GET /api/analyze`는 서버 키 설정 여부만 응답
- 기본 동작: API 키가 없으면 규칙 기반 데모 분석으로 끝까지 동작하고, 클로드 Pro 복붙 경로도 그대로 쓸 수 있습니다.

---

## 1. 바꾸는 곳 한눈에 보기

| 순서 | 파일 | 대상 | 바꿀 내용 |
| --- | --- | --- | --- |
| 1 | `lib/sample-data.ts` | `SAMPLE_TITLE`, `SAMPLE_CSV`, `EXAMPLE_TABLE`, `COLUMN_GUIDE` | 샘플 행사명, 샘플 점수, 입력 안내 |
| 2 | `lib/brief-prompt.ts` | `ANALYSIS_GUIDE` | 심사 맥락, 문체, 문장 길이 지침 |
| 3 | `lib/brief-prompt.ts` | `BRIEF_SCHEMA`의 `awards` | 시상 팀 수와 사유서 필드 |
| 4 | `lib/scoring.ts` | 만점 추정과 편차 기준 | 편차 주의 판정 |
| 5 | `lib/parse.ts` | 열 이름 별칭 | 우리 행사 점수 표의 열 이름 |
| 6 | `lib/claude.ts` | `DEFAULT_MODEL`, `ANTHROPIC_MODEL` | 사용할 클로드 모델 |
| 7 | `app/layout.tsx` | `metadata` | 서비스명, 설명, 작성자 표기 |
| 8 | `app/page.tsx` | `SiteHeader`, `SiteFooter` | 화면 브랜드명, 버전 표기, 개인 저장소 링크, 푸터 문구 |
| 9 | `components/JudgeBriefApp.tsx` | 기본 제목 `"해커톤 본선 심사"` | 브리프 제목 기본값 |
| 10 | `app/globals.css` | `--color-brand`, `--color-brand-ink`, `--color-brand-soft` | 대표 색 |
| 11 | `next.config.ts` | 보안 헤더 | 이 저장소에는 아직 없다. 배포 전에 추가 |
| 12 | `.env.example` | 환경변수 목록 | 서버 키와 모델 |

이 모듈만 다른 세 모듈과 달리 `noindex` 설정이 없고 `app/robots.ts`도 없습니다. 7장을 먼저 처리하세요.

---

## 2. 샘플 문구 교체

`lib/sample-data.ts`는 화면에서 `샘플 데이터로 체험하기`를 눌렀을 때 쓰는 가상 데이터입니다.

- `SAMPLE_TITLE`: 샘플 행사명. 실제 행사명은 화면 제목 입력칸에서 참가자가 직접 넣습니다.
- `SAMPLE_CSV`: 6팀, 심사위원 4명, 24건의 가상 점수와 코멘트입니다.
- `EXAMPLE_TABLE`: 입력 형식 안내에 보이는 작은 표입니다.
- `COLUMN_GUIDE`: 입력 안내 카드에 보이는 열 설명입니다.

샘플은 실제 점수와 섞이지 않게 가상이라고 표시되어 있습니다. 실제 행사 데이터는 화면에서 올리거나 붙여넣습니다.

---

## 3. 심사 맥락과 문체

`lib/brief-prompt.ts`의 `ANALYSIS_GUIDE`는 클로드 API와 클로드 Pro 복붙이 함께 쓰는 지침입니다. 한 곳만 고치면 두 경로에 같이 반영됩니다.

바꿀 만한 부분:

- 첫 문장의 역할 정의 (해커톤 심사 운영 담당자, 공모전 심사위원, 사내 아이디어 평가 등)
- 시상 사유서 문장 수와 사회자 멘트 문장 수
- 피드백 메일의 길이와 어투
- 편차가 큰 팀을 언급하는 방식
- 금지 표현 (과장, 감탄, 비교 우위 표현)

지침에는 이미 아래 규칙이 들어 있습니다. 유지하세요.

- 모든 문장은 한국어로 씁니다.
- 주어진 숫자만 사용하고, 데이터에 없는 사실을 만들지 않습니다.
- 점수 근거(평균, 최저, 최고, 점수 폭, 표준편차)를 문장에 넣습니다.
- 가운뎃점 기호를 쓰지 않습니다.
- 팀 이름 받침에 맞춰 조사를 하나만 씁니다.
- 팀별 강점 3개와 보완점 3개를 한 문장씩 씁니다.

시상 팀 수를 바꾸려면 `BRIEF_SCHEMA`의 `awards` 설명과 `lib/demo-analysis.ts`의 규칙 기반 결과를 함께 고칩니다. 스키마만 바꾸면 데모 모드와 클로드 Pro 응답의 팀 수가 어긋납니다.

---

## 4. 집계와 편차 기준

`lib/scoring.ts`:

- 만점은 데이터에서 추정합니다. 최고 점수가 5 이하면 5점, 10 이하면 10점, 그 밖에는 100점 기준입니다.
- 편차 주의는 점수 폭이 만점의 15퍼센트 이상이거나 표준편차가 7퍼센트 이상일 때 표시합니다 (100점 기준 폭 15점, 표준편차 7점).
- 순위는 평균 점수 내림차순이고, 같은 평균은 같은 순위입니다.
- 채점자가 한 명뿐인 팀은 편차 점검에서 제외하고, 심사위원 수가 다른 팀은 경고로 알려 줍니다.

기준을 바꾸면 `tests/aggregation.test.ts`의 기대값도 같이 고쳐야 합니다. 기준을 바꾸지 않으면 테스트는 그대로 통과합니다.

---

## 5. 입력 형식

첫 줄이 열 이름입니다.

| 열 이름 | 별칭 | 필수 |
| --- | --- | --- |
| `팀` | `팀명`, `팀이름`, `참가팀`, `team`, `teamname`, `name` | 필수 |
| `심사위원` | `심사위원명`, `심사위원이름`, `평가자`, `평가위원`, `judge` | 선택 |
| `점수` | `총점`, `득점`, `평점`, `score`, `점수100`, `100점` | 필수 |
| `코멘트` | `의견`, `평`, `비고`, `메모`, `comment`, `note` | 선택 |

별칭은 `lib/parse.ts`의 `TEAM_ALIASES`, `JUDGE_ALIASES`, `SCORE_ALIASES`, `COMMENT_ALIASES`에 있습니다. 우리 행사 점수 표가 다른 이름을 쓰면 여기에 추가합니다.

두 가지 표 형식을 자동으로 구분합니다.

- 긴 형식: 한 줄에 한 팀, 한 심사위원의 점수
- 넓은 형식: 심사위원 이름을 열로 두고 팀마다 한 줄

쉼표, 탭, 세미콜론 구분과 따옴표로 감싼 값, 줄바꿈이 들어간 코멘트를 처리합니다. `88점`처럼 단위가 붙어도 읽습니다.

---

## 6. 브랜드와 화면 문구

`app/layout.tsx`:

```ts
export const metadata: Metadata = {
  title: "심사 브리프 | 2027 OO 공모전",
  description: "심사 점수 표를 올리면 팀별 집계와 시상 사유서, 피드백 초안을 만듭니다.",
  robots: { index: false, follow: false },
};
```

- `metadata.authors`에 들어 있는 개인 계정 표기를 행사 운영팀 표기로 바꿉니다.
- `metadata.keywords`의 서비스 이름도 행사에 맞게 고칩니다.

`app/page.tsx`:

- `SiteHeader`의 서비스명과 `v0.1` 표기를 행사 브랜드로 바꿉니다.
- GitHub 링크는 개인 저장소 주소가 박혀 있습니다. 공개 화면에 필요 없으면 제거하고, 행사 저장소로 바꿀 경우 비공개 저장소 주소는 넣지 않습니다.
- `SiteFooter`의 도구 소개 문구를 행사 안내로 바꿉니다.

`components/JudgeBriefApp.tsx`의 기본 제목 `"해커톤 본선 심사"`는 점수 표를 올리기 전에 보이는 제목입니다. 행사명으로 바꿉니다.

색은 `app/globals.css`의 `--color-brand`, `--color-brand-ink`, `--color-brand-soft`, `--color-warn` 토큰만 바꿉니다.

---

## 7. 보안 설정 (다른 모듈과 다른 부분)

이 저장소의 `next.config.ts`에는 보안 헤더가 없고, `app/robots.ts`도 없습니다. 공개 배포 전에 아래를 추가합니다.

`next.config.ts`:

```ts
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "same-origin" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Robots-Tag", value: "noindex, nofollow" },
        ],
      },
      {
        source: "/api/:path*",
        headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }],
      },
    ];
  },
};

export default nextConfig;
```

`app/robots.ts`:

```ts
import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: "*", disallow: "/" }],
  };
}
```

이 모듈은 운영자 로그인이 없습니다. 화면을 아는 사람은 누구나 점수 표를 올릴 수 있으므로, 실제 심사 데이터로 쓰려면 아래 중 하나를 택합니다.

- Vercel의 비밀번호 보호(Password Protection)를 켠다.
- 접근 암호를 두는 간단한 미들웨어를 추가한다.
- 행사 종료 후 바로 배포를 내린다.

---

## 8. 환경변수와 클로드 연결

| 이름 | 필수 | 설명 |
| --- | --- | --- |
| `ANTHROPIC_API_KEY` | 선택 | 서버에서 쓸 클로드 API 키. 없으면 데모 분석 |
| `ANTHROPIC_MODEL` | 선택 | 사용할 모델. 기본값은 `lib/claude.ts`의 `DEFAULT_MODEL` |

키를 넣는 방법은 세 가지이고 위쪽이 우선합니다.

1. 서버 환경변수 `ANTHROPIC_API_KEY`
2. 화면의 API 키 직접 입력 (요청 본문으로만 전달하고 서버에 저장하지 않음)
3. 키가 없으면 규칙 기반 데모 분석

API 키를 저장소나 문서에 적지 않습니다. 클로드 Pro 구독과 API 키는 별개이므로, API 키 없이 쓰려면 화면의 클로드 Pro 복붙 경로를 쓰면 됩니다.

---

## 9. 검증

```bash
npm test
npm run typecheck
npm run lint
npm run build
```

화면에서 확인할 것:

- 샘플 데이터로 6팀 순위와 편차 2팀이 표시된다.
- CSV 업로드와 표 붙여넣기가 같은 결과를 낸다.
- 클로드 Pro 프롬프트 복사와 답변 붙여넣기로 대시보드가 채워진다.
- 형식이 어긋난 답변을 넣으면 무엇을 고쳐야 하는지 안내가 나온다.
- 빈 입력은 400, 잘못된 키는 401 안내를 받는다.
- 마크다운 복사와 `.md` 내려받기가 동작한다.
- 화면 문구와 결과 문장에 가운뎃점이 없다.

배포 후 확인:

```bash
curl -I https://<도메인>/ | grep -i -E "x-robots|x-frame|referrer"
curl -s https://<도메인>/api/analyze | head
```

---

## 10. 다른 모듈에서 넘어오는 데이터

- 사전 등록 모듈의 기업명, 1:1 매칭 모듈의 기업명, 대화카드 모듈의 참가자 소속이 심사 표의 `팀` 이름과 같아야 결과가 자연스럽습니다.
- 심사 점수는 심사위원이 따로 채점한 표로 받습니다. 다른 모듈에서 자동으로 넘어오지 않습니다.
- 대화카드 모듈의 메모와 진행 결과는 브리프 작성 참고 자료로만 쓰고, 점수로 환산하지 않습니다.

---

## 11. 되돌리기와 주의

- 점수 표를 바꾸면 브라우저에서 다시 집계합니다. 서버 호출은 브리프를 만들 때 한 번입니다.
- 붙여넣은 클로드 Pro 답변은 브라우저에서만 읽고 서버로 보내지 않습니다.
- 응답에 빠진 팀이나 항목은 규칙 기반 결과로 채우고 그 사실을 브리프 상단에 표시합니다. 채워진 부분을 그대로 시상식에 쓰지 말고 확인하세요.
- 샘플 데이터를 실제 데이터로 착각하지 않도록, 실제 점수를 올리기 전에 `지우기`로 표를 비웁니다.
- Vercel 함수 실행 시간은 60초입니다. 팀 수가 아주 많으면 분석이 잘릴 수 있으니 팀을 나눠 브리프를 만듭니다.
