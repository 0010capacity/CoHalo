# Claw-Empire → Paperclip 기능 통합 작업 가이드

다음 세션에서 이 문서를 읽고 바로 작업을 이어가세요.

---

## 작업 개요

Claw-Empire에서 4가지 기능을 Paperclip에 통합 중 (게이미케이션 제외)

1. **OAuth 통합** - GitHub Copilot, Google/Antigravity
2. **메신저 통합** - Telegram, Discord
3. **워크플로우 팩** - 6개 팩
4. **스킬 라이브러리 강화** - skills.sh 연동

---

## 진행 상태

### 1. OAuth (100% 완료) ✅

**생성된 파일:**
- `packages/db/src/schema/oauth.ts` - DB 스키마 (5개 테이블)
- `server/src/oauth/helpers.ts` - 암호화, PKCE
- `server/src/oauth/providers.ts` - OAuthService 클래스
- `server/src/oauth/index.ts` - Export
- `server/src/routes/oauth.ts` - API 라우트
- `ui/src/api/oauth.ts` - API 클라이언트
- `ui/src/components/oauth/OAuthSettings.tsx` - 프론트엔드

**수정된 파일:**
- `packages/db/src/schema/index.ts` - OAuth export 추가
- `server/src/routes/index.ts` - oauthRoutes export 추가
- `server/src/app.ts` - oauthRoutes 등록
- `ui/src/api/index.ts` - oauthApi export 추가

---

### 2. 메신저 (100% 완료) ✅

**생성된 파일:**

**DB 스키마 (이전 완료):**
- `packages/db/src/schema/messenger.ts` - DB 스키마 (4개 테이블)
  - `messengerChannels` - 채널 설정 (토큰 암호화 저장)
  - `messengerSessions` - 세션-에이전트 라우팅
  - `messengerReceiverState` - 폴링 상태 추적
  - `inboxMessages` - 수신 메시지 저장

**서버 구현:**
- `server/src/messenger/token-crypto.ts` - 토큰 암호화/복호화
- `server/src/messenger/channels.ts` - 채널 정의 (telegram, discord)
- `server/src/messenger/token-hint.ts` - 토큰 키 빌딩
- `server/src/messenger/session-routing.ts` - 세션-에이전트 라우팅 (Drizzle)
- `server/src/messenger/telegram-receiver.ts` - Telegram 폴링 리시버
- `server/src/messenger/discord-receiver.ts` - Discord 폴링 리시버
- `server/src/messenger/index.ts` - Export
- `server/src/routes/messenger.ts` - 채널/세션 CRUD API
- `server/src/routes/inbox.ts` - 메시지 수신 웹훅

**프론트엔드:**
- `ui/src/api/messenger.ts` - API 클라이언트
- `ui/src/components/messenger/MessengerSettings.tsx` - 설정 UI

**수정된 파일:**
- `packages/db/src/schema/index.ts` - messenger export 추가
- `server/src/routes/index.ts` - messengerRoutes, inboxRoutes export 추가
- `server/src/app.ts` - messengerRoutes, inboxRoutes 등록
- `ui/src/api/index.ts` - messengerApi export 추가

**주요 기능:**
- Telegram/Discord 봇 토큰 암호화 저장
- 채널별 세션 구성 (Chat ID / Channel ID)
- 에이전트 라우팅 (메시지를 특정 에이전트로 전달)
- 폴링 기반 메시지 수신 (SQLite → Drizzle ORM 변환)
- 수신 메시지 inbox_messages 테이블에 저장

---

### 3. 워크플로우 팩 (100% 완료) ✅

**생성된 파일:**

**DB 스키마:**
- `packages/db/src/schema/workflow-packs.ts` - DB 스키마 (workflowPacks 테이블)
- `packages/db/src/migrations/0028_workflow_packs.sql` - 마이그레이션

**서버 구현:**
- `server/src/workflow-packs/definitions.ts` - 6개 팩 정의
- `server/src/workflow-packs/execution-guidance.ts` - 실행 가이드 (video_preprod 전용)
- `server/src/workflow-packs/classifier.ts` - 태스크 분류기
- `server/src/workflow-packs/index.ts` - Export
- `server/src/services/workflow-packs.ts` - 서비스 로직
- `server/src/routes/workflow-packs.ts` - API 라우트

**프론트엔드:**
- `ui/src/api/workflow-packs.ts` - API 클라이언트
- `ui/src/pages/WorkflowPacks.tsx` - 워크플로우 팩 페이지

**수정된 파일:**
- `packages/db/src/schema/projects.ts` - defaultPackKey 컬럼 추가
- `packages/db/src/schema/index.ts` - workflowPacks export 추가
- `packages/db/src/migrations/meta/_journal.json` - 마이그레이션 등록
- `packages/shared/src/types/workflow-pack.ts` - 타입 정의
- `packages/shared/src/types/index.ts` - 타입 export 추가
- `packages/shared/src/validators/workflow-pack.ts` - 검증 스키마
- `packages/shared/src/validators/index.ts` - 검증 export 추가
- `server/src/services/index.ts` - workflowPackService export 추가
- `server/src/routes/index.ts` - workflowPackRoutes export 추가
- `server/src/app.ts` - workflowPackRoutes 등록
- `ui/src/api/index.ts` - workflowPacksApi export 추가
- `ui/src/App.tsx` - WorkflowPacks 페이지 라우트 추가
- `ui/src/locales/en/pages.json` - 영어 번역 추가
- `ui/src/locales/ko/pages.json` - 한국어 번역 추가

**주요 기능:**
- 6개 워크플로우 팩: development, novel, report, video_preprod, web_research_report, roleplay
- 태스크 설명 기반 자동 분류 (키워드 매칭)
- 프로젝트별 기본 팩 설정
- video_preprod 팩 전용 실행 가이드 (다국어 지원)
- 커스텀 팩 생성/수정/삭제 (빌트인 팩은 수정 불가)

---

### 4. 스킬 라이브러리 강화 (100% 완료) ✅

**생성된 파일:**

**DB 스키마:**
- `packages/db/src/schema/skills.ts` - skillLearningHistory 테이블 추가
- `packages/db/src/migrations/0029_skill_learning_history.sql` - 마이그레이션

**서버 구현:**
- `server/src/services/skill-catalog.ts` - skills.sh 연동 (목록, 상세, 캐시)
- `server/src/services/skill-learning.ts` - npx skills 실행, job 관리, history 관리
- `server/src/routes/skill-catalog.ts` - 스킬 카탈로그 API 라우트
- `server/src/routes/skill-learning.ts` - 스킬 학습 API 라우트

**프론트엔드:**
- `ui/src/api/skill-catalog.ts` - 스킬 카탈로그 API 클라이언트
- `ui/src/api/skill-learning.ts` - 스킬 학습 API 클라이언트
- `ui/src/components/skills/SkillCatalog.tsx` - 스킬 카탈로그 UI
- `ui/src/components/skills/SkillDetailModal.tsx` - 스킬 상세 모달
- `ui/src/components/skills/SkillLearnProgress.tsx` - 스킬 학습 진행 상황 표시

**수정된 파일:**
- `packages/db/src/schema/index.ts` - 새로운 타입 export 추가
- `packages/db/src/migrations/meta/_journal.json` - 마이그레이션 등록
- `server/src/services/index.ts` - 새로운 서비스 export 추가
- `server/src/routes/index.ts` - 새로운 라우트 export 추가
- `server/src/app.ts` - 새로운 라우트 등록
- `ui/src/api/index.ts` - 새로운 API export 추가

**주요 기능:**
- skills.sh에서 스킬 목록 및 상세 정보 가져오기 (캐싱 포함)
- npx skills add 명령어로 스킬 학습 실행 (비동기 job 관리)
- 학습 진행 상황 실시간 추적 (폴링)
- 학습 이력 DB 저장 (180일 보관)
- 다중 프로바이더 지원 (claude, codex, gemini, opencode, kimi)
- 보안 감사 결과 표시 (Gen Agent Trust Hub, Socket, Snyk)

---

## 환경 변수 추가 필요

```bash
# OAuth
OAUTH_ENCRYPTION_SECRET=    # 또는 BETTER_AUTH_SECRET 사용
OAUTH_GITHUB_CLIENT_ID=     # 선택 (기본값 있음)
OAUTH_GOOGLE_CLIENT_ID=     # 선택 (기본값 있음)

# 메신저
INBOX_WEBHOOK_SECRET=       # 웹훅 인증용
```

---

## SQLite → Drizzle 변환 가이드

| SQLite | Drizzle |
|--------|---------|
| `db.prepare(sql).get(params)` | `db.select().from(t).where(eq(t.col, val))` |
| `db.prepare(sql).all(params)` | `db.select().from(t).where(...)` |
| `db.prepare(sql).run(params)` | `db.insert(t).values(...)` / `db.update(t).set(...).where(...)` |
| `db.prepare(sql).run()` | `db.delete(t).where(...)` |
| `unixepoch()*1000` | `new Date()` |
| `TEXT` (JSON) | `jsonb().$type<T>()` |

---

## 빌드 수정 내역 (2026-03-15)

TypeScript 빌드 오류 수정:

1. **packages/shared/src/index.ts** - 워크플로우 팩 검증 스키마 export 추가
   - `createWorkflowPackSchema`, `updateWorkflowPackSchema` 등

2. **server/src/routes/skill-learning.ts** - `skillLearning` → `skillLearningService` 수정

3. **server/src/services/index.ts** - 중복 `SkillRequirementCheck` 타입 제거

4. **server/src/routes/inbox.ts** - express 타입 import 수정 (`express.Request` → `Request`)

5. **server/src/oauth/providers.ts** - `private db` → `public db` (외부 접근 허용)

6. **server/src/services/skill-learning.ts** - 타입 수정
   - Line 172: `pruneSkillLearningHistory(now.getTime())`
   - Line 347: `row.status as SkillLearnStatus`

7. **server/src/services/workflow-packs.ts** - 타입 캐스팅 추가
   - `data.promptPreset as WorkflowPromptPreset` 등

---

## 다음 세션 시작 명령어

```
doc/INTEGRATION-PROGRESS.md 파일을 읽고, 워크플로우 팩 구현부터 이어서 진행해줘.
```
