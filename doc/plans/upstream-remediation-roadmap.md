# Paperclip Fork → 원본 기능 이식 로드맵

> **대상**: 원본 paperclip (github.com/paperclipai/paperclip/master) → 포크 (tauri-only-migration 브랜치)
> **일자**: 2026-03-21
> **앱 특성**: macOS 메뉴바 앱. 백그라운드 상시 실행, 하트비트 기반 에이전트 자율 작업
> **원칙**: 원본의 단일 사용자 기능은 모두 이식. 멀티유저 전용 기능만 제외.

---

## 앱 아키텍처 이해

```
┌─────────────────────────────────────────────────┐
│  macOS Menu Bar App (Tauri)                     │
│  ┌──────────┐  ┌──────────────┐  ┌───────────┐  │
│  │ Menubar  │  │  WebView UI  │  │ System    │  │
│  │ Tray     │  │  (React)     │  │ Tray Icon │  │
│  └──────────┘  └──────┬───────┘  └───────────┘  │
│                       │ invoke()                │
│  ┌────────────────────┴──────────────────────┐  │
│  │  Rust Backend (Tauri Commands)            │  │
│  │  ┌─────────┐ ┌──────────┐ ┌────────────┐  │  │
│  │  │ Agents  │ │Heartbeat │ │  Adapter   │  │  │
│  │  │ CRUD    │ │ Scheduler│ │  Runtime   │  │  │
│  │  └─────────┘ └──────────┘ └────────────┘  │  │
│  │  ┌─────────┐ ┌──────────┐ ┌────────────┐  │  │
│  │  │Messenger│ │ Secrets  │ │  Storage   │  │  │
│  │  │Discord/ │ │ Encrypted│ │  Local FS  │  │  │
│  │  │Telegram │ │          │ │            │  │  │
│  │  └─────────┘ └──────────┘ └────────────┘  │  │
│  │  ┌─────────┐ ┌──────────┐ ┌────────────┐  │  │
│  │  │ Routines│ │ Budgets  │ │  Events    │  │  │
│  │  │ Cron    │ │ Cost     │ │  Emitter   │  │  │
│  │  └─────────┘ └──────────┘ └────────────┘  │  │
│  └────────────────────┬──────────────────────┘  │
│                       │ SQLite                  │
│  ┌────────────────────┴──────────────────────┐  │
│  │  Database (cohalo.db)                     │  │
│  └───────────────────────────────────────────┘  │
└─────────────────────────────────────────────────┘
```

### 핵심 동작 시나리오
1. 앱이 백그라운드에서 실행 중
2. Heartbeat 스케줄러가 주기적으로 에이전트를 실행
3. 에이전트가 CLI (claude/codex/cursor 등)를 통해 실제 작업 수행
4. 결과를 DB에 기록하고 프론트엔드에 실시간 이벤트 전달
5. 메신저(Discord/Telegram)를 통해 사용자에게 알림/보고
6. 사용자가 메뉴바에서 UI를 열어 상태 확인, 지시 변경

---

## 감사 요약: 원본 대비 누락 현황

| 영역 | 원본 | 포크 | 커버리지 |
|------|------|------|----------|
| DB 테이블 | 60개 | 20개 | 33% |
| 서비스 로직 | 68개 | ~10개 (부분) | 15% |
| 라우트/커맨드 | 26개 | ~6개 (부분) | 23% |
| 어댑터 백엔드 | 10개 | 2개 (부분) | 20% |
| 프론트엔드 API 브릿지 | 24개 | 6개 (invoke) | 25% |

---

## 제외 항목 (멀티유저 전용)

다음만 의도적으로 제외. 나머지는 모두 이식 대상:

| 제외 항목 | 이유 |
|-----------|------|
| `auth_users/sessions/accounts/verifications` | Better Auth 기반 멀티유저 인증 |
| `company_memberships` | 회사별 멀티유저 멤버십 |
| `principal_permission_grants` | 사용자별 RBAC 권한 |
| `invites` / `join_requests` | 회사 초대/가입 워크플로우 |
| `instance_user_roles` | 인스턴스 관리자 역할 |
| Board Claim / CEO 승인 절차 | 멀티유저 보드 점유 |
| `http` 어댑터 | 원격 게이트웨이 (서버 전용) |
| `openclaw_gateway` 어댑터 | 원격 게이트웨이 (서버 전용) |

> **주의**: 에이전트 간 통신을 위한 `agent_api_keys`는 단일 사용자 앱에서도 에이전트 인증에 필요하므로 이식 대상에 포함.

---

## Phase 0: 기반 인프라 복원 (모든 Phase의 전제 조건)

> EventEmitter, 에러 처리, 입력 검증 없이는 다른 작업이 불안정함.

### 0.1 EventEmitter 활성화
- **문제**: `runtime/event_emitter.rs`가 데드 코드. 실시간 이벤트 전달 안 됨.
- **작업**:
  - `lib.rs`에서 `EventEmitter`를 `manage()`로 Tauri state에 등록
  - `State<EventEmitter>`를 커맨드에서 주입받아 사용
  - 에이전트 실행, 하트비트 완료, 이슈 상태 변경 등 주요 이벤트에서 `emit_*()` 호출
  - 프론트엔드 `useTauriEvents.ts` hook이 실제 이벤트를 수신하도록 연결
- **원본 참조**: `server/src/services/live-events.ts` → `subscribeCompanyLiveEvents()`
- **관련 파일**: `src-tauri/src/runtime/event_writer.rs`, `src-tauri/src/lib.rs`

### 0.2 에러 처리 체계 구축
- **문제**: `error.rs`의 `AppError`이 문자열만 직렬화. 구조화된 컨텍스트 없음.
- **작업**:
  - `AppError`에 에러 코드, 필드명, 상세 메시지 포함
  - serde 직렬화 시 `{ code, message, field?, details? }` 구조 반환
  - 프론트엔드에서 에러 코드 기반 사용자 메시지 매핑
- **원본 참조**: `server/src/errors.ts`, `server/src/middleware/error-handler.ts`

### 0.3 입력 검증
- **문제**: Tauri 커맨드에 비즈니스 로직 수준 검증 없음.
- **작업**:
  - 각 커맨드의 입력 구조체에 `serde` validation attribute 추가
  - 커스텀 검증이 필요한 필드는 커맨드 진입점에서 수동 검증
  - 공통 검증 헬퍼 (필수 문자열, ID 형식 등) 모듈화
- **원본 참조**: `server/src/middleware/validate.ts` (Zod 스키마)
- **포크 참조**: `src/lib/shared/validators/` (기존 Zod 스키마를 Rust validation으로 변환)

### 0.4 로그 시스템 강화
- **작업**:
  - `tauri_plugin_log` 구성 강화 (파일 로깅, 로테이션)
  - 민감 정보 (API 키, 시크릿 값) 자동 마스킹
  - 하트비트 실행 로그 구조화
- **원본 참조**: `server/src/middleware/logger.ts`, `packages/adapter-utils/src/log-redaction.ts`

---

## Phase 1: 코어 CRUD 완성 (앱 기본 동작 보장)

> UI에서 기본 엔티티를 완전히 관리할 수 있게 만드는 단계.

### 1.1 Goals CRUD 완성
- **현재**: list, create만 있음
- **추가**: `get_goal`, `update_goal`, `delete_goal` 커맨드
- **스키마**: `goals` 테이블에 컬럼 추가
  - `parent_id` TEXT (자기 참조, 계층 구조)
  - `progress_percent` INTEGER DEFAULT 0
  - `progress_note` TEXT
  - `status_reason` TEXT
- **프론트엔드**: `goals.ts` API 브릿지 (invoke 추가)
- **원본 참조**: `server/src/routes/goals.ts`, `server/src/services/goals.ts`

### 1.2 Issues 하위 기능
- **1.2.1 이슈 댓글**
  - 테이블: `issue_comments` (id, issue_id, author_type, author_id, body, created_at, updated_at)
  - 커맨드: `list_issue_comments`, `create_issue_comment`, `update_issue_comment`, `delete_issue_comment`
  - 프론트엔드: `CommentThread.tsx` 연결
  - 원본: `server/src/routes/issues.ts` (comments 섹션)

- **1.2.2 이슈 라벨**
  - 테이블: `labels` (id, company_id, name, color), `issue_labels` (issue_id, label_id)
  - 커맨드: `list_labels`, `create_label`, `delete_label`, `set_issue_labels`
  - 프론트엔드: `FilterBar.tsx` 라벨 필터 연결
  - 원본: `server/src/routes/issues.ts` (labels 섹션)

- **1.2.3 이슈 읽음 상태**
  - 테이블: `issue_read_states` (issue_id, read_at)
  - 커맨드: `mark_issue_read`, `mark_all_issues_read`, `get_unread_issue_count`
  - 프론트엔드: 사이드바 배지에 미읽음 수 표시
  - 원본: `server/src/routes/issues.ts` (read states 섹션)

### 1.3 Approvals CRUD
- **현재**: 테이블만 있고 커맨드 없음
- **테이블 보강**: `approvals`에 `payload` TEXT, `resolved_by` TEXT, `resolved_at` TEXT 추가
- **테이블 추가**: `approval_comments` (id, approval_id, author_type, author_id, body, created_at)
- **커맨드**:
  - `list_approvals`, `get_approval`, `create_approval`
  - `resolve_approval` (approve/reject), `add_approval_comment`
- **프론트엔드**: `approvals.ts` API 브릿지
- **원본 참조**: `server/src/routes/approvals.ts`, `server/src/services/approvals.ts`

### 1.4 Heartbeats API 브릿지
- **현재**: 커맨드는 있으나 프론트엔드가 HTTP로만 호출
- **작업**: `heartbeats.ts`에 invoke 브릿지 추가
- **대상 메서드**: `get_heartbeat_runs`, `get_heartbeat_run`, `get_heartbeat_run_events`, `cancel_heartbeat_run`, `get_agent_runtime_state`, `reset_agent_session`
- **원본 참조**: `server/src/routes/agents.ts` (heartbeat 섹션)

### 1.5 Activity Log API 브릿지
- **현재**: 테이블 있고 커맨드 없음
- **커맨드**: `list_activities` (회사별, 필터: entity_type, entity_id, agent_id, limit, offset)
- **프론트엔드**: `activity.ts` API 브릿지
- **원본 참조**: `server/src/routes/activity.ts`, `server/src/services/activity-log.ts`

### 1.6 Dashboard API 브릿지
- **커맨드**: `get_dashboard_summary` (에이전트 수, 활성 에이전트, 이슈 통계, 최근 비용)
- **프론트엔드**: `dashboard.ts` API 브릿지
- **원본 참조**: `server/src/routes/dashboard.ts`, `server/src/services/dashboard.ts`

### 1.7 Sidebar Badges API 브릿지
- **커맨드**: `get_sidebar_badges` (미읽음 이슈, 대기 승인, 활성 에이전트 수 등)
- **프론트엔드**: `sidebarBadges.ts` API 브릿지
- **원본 참조**: `server/src/routes/sidebar-badges.ts`, `server/src/services/sidebar-badges.ts`

---

## Phase 2: 하트비트 & 에이전트 런타임 강화

> 백그라운드 자율 작업의 핵심. 에이전트가 안정적으로 실행되고 결과를 남기게 만듦.

### 2.1 heartbeat_runs 컬럼 보강
- **현재**: 기본 컬럼만 있어 실행 상태 추적 불완전
- **추가 컬럼**:
  - `trigger_detail` TEXT (어떤 트리거로 실행되었는지)
  - `exit_code` INTEGER
  - `signal` INTEGER (프로세스 종료 시그널)
  - `usage_json` TEXT (토큰 사용량 JSON)
  - `result_json` TEXT (실행 결과 JSON)
  - `session_id_before` TEXT
  - `session_id_after` TEXT
  - `stdout_excerpt` TEXT (마지막 N바이트)
  - `stderr_excerpt` TEXT
  - `error_code` TEXT
  - `process_pid` INTEGER
  - `process_started_at` TEXT
  - `retry_of_run_id` TEXT
  - `process_loss_retry_count` INTEGER DEFAULT 0
- **원본 참조**: `packages/db/src/schema/heartbeat_runs.ts`

### 2.2 heartbeat_run_events 개선
- **현재**: 기본 이벤트 타입만 지원
- **확인**: 이벤트 타입이 원본과 일치하는지 검증
- **필요시 추가**: 텍스트 출력, 도구 호출, 비용 기록 등 이벤트 타입

### 2.3 에이전트 설정 리비전
- **테이블**: `agent_config_revisions` (id, agent_id, config_json, revision_note, created_by, created_at)
- **용도**: 에이전트 설정 변경 이력 추적. 롤백 가능.
- **커맨드**: `list_agent_config_revisions`, `get_agent_config_revision`, `restore_agent_config_revision`
- **자동 기록**: `update_agent` 커맨드에서 변경 전 설정을 자동 저장
- **원본 참조**: `server/src/routes/agents.ts` (config revision 섹션)

### 2.4 에이전트 API 키
- **테이블**: `agent_api_keys` (id, agent_id, key_hash, label, last_used_at, created_at, revoked_at)
- **용도**: 에이전트 간 통신 인증 (멀티유저가 아닌 에이전트 인증용)
- **커맨드**: `create_agent_api_key`, `list_agent_api_keys`, `revoke_agent_api_key`
- **원본 참조**: `server/src/routes/agents.ts` (API keys 섹션)

### 2.5 에이전트 상세 정보 커맨드
- **현재**: `get_agent`가 있으나 일부 필드 누락 가능
- **확인 항목**:
  - `pause_reason`, `paused_at` 컬럼 (원본 migration 0032/0038)
  - 런타임 상태 조합 (heartbeat + runtime_state + task_sessions)
- **원본 참조**: `server/src/services/agents.ts`

### 2.6 Run Log Store
- **현재**: 하트비트 이벤트만 저장
- **추가**: 전체 실행 로그를 파일로 저장하고 DB에 참조만 보관
  - `heartbeat_runs`에 `log_store`, `log_ref`, `log_bytes`, `log_sha256`, `log_compressed` 컬럼 추가
  - 로그 파일은 Tauri app data 디렉토리에 저장
- **원본 참조**: `server/src/services/run-log-store.ts`

---

## Phase 3: 비용 & 예산 관리

> API 사용 비용을 추적하고 예산을 관리하는 시스템.

### 3.1 비용 이벤트 시스템
- **테이블**: `cost_events`
  ```
  id, company_id, agent_id, heartbeat_run_id,
  provider TEXT,      -- "anthropic", "openai" 등
  model TEXT,         -- "claude-sonnet-4-6" 등
  billing_type TEXT,  -- "api", "credits" 등
  input_tokens INTEGER,
  output_tokens INTEGER,
  cache_read_tokens INTEGER,
  cache_creation_tokens INTEGER,
  cost_cents INTEGER,
  currency TEXT DEFAULT 'usd',
  context_window INTEGER,
  max_output_tokens INTEGER,
  created_at TEXT
  ```
- **커맨드**:
  - `list_cost_events` (필터: agent_id, provider, model, 기간)
  - `get_cost_summary` (회사별, 에이전트별, 프로바이더별 집계)
  - `create_cost_event` (하트비트 완료 시 자동 생성)
- **자동 기록**: 에이전트 실행 완료 시 토큰 사용량에서 자동 생성
- **프론트엔드**: `costs.ts` API 브릿지
- **원본 참조**: `server/src/routes/costs.ts`, `server/src/services/costs.ts`

### 3.2 재무 이벤트 (선택)
- **테이블**: `finance_events` (id, company_id, event_type, provider, amount_cents, description, created_at)
- **원본 참조**: `server/src/services/finance.ts`
- **참고**: 단일 사용자 데스크톱 앱에서는 cost_events로 충분할 수 있음. 필요시 도입.

### 3.3 예산 정책 (선택)
- **테이블**: `budget_policies` (id, company_id, name, monthly_limit_cents, alert_threshold_percent, is_active, created_at)
- **테이블**: `budget_incidents` (id, company_id, budget_policy_id, incident_type, details_json, resolved_at, created_at)
- **원본 참조**: `server/src/services/budgets.ts`
- **참고**: 초기에는 단순 monthly_limit_cents를 `companies` 테이블에 추가하는 것으로 충분할 수 있음.

---

## Phase 4: 시크릿 관리

> API 키 등 민감 정보를 안전하게 저장하고 어댑터에서 참조.

### 4.1 시크릿 스토리지
- **테이블**: `company_secrets`
  ```
  id, company_id, key TEXT UNIQUE,       -- "ANTHROPIC_API_KEY"
  value_encrypted BLOB,                   -- AES-256-GCM 암호화
  value_iv BLOB,                          -- 초기화 벡터
  value_tag BLOB,                         -- 인증 태그
  provider TEXT DEFAULT 'local',          -- 확장 가능
  version INTEGER DEFAULT 1,
  rotated_at TEXT,
  created_at TEXT, updated_at TEXT
  ```
- **테이블**: `company_secret_versions` (id, company_secret_id, value_encrypted, value_iv, value_tag, version, created_at)
- **암호화 방식**: SQLite + AES-256-GCM (OS 키체인에서 마스터 키 관리)
  - macOS: Keychain
  - Windows: Windows Credential Manager
  - Linux: libsecret / 파일 기반
- **커맨드**:
  - `list_secrets` (값은 마스킹하여 반환)
  - `get_secret` (복호화하여 반환)
  - `create_secret`, `update_secret`
  - `rotate_secret` (이전 버전 보관)
  - `delete_secret`
- **어댑터 연동**: `buildPaperclipEnv()`에서 시크릿 참조 해석 (`secret_ref: "ANTHROPIC_API_KEY"` → 실제 값)
- **프론트엔드**: `secrets.ts` API 브릿지
- **원본 참조**: `server/src/secrets/local-encrypted-provider.ts`, `server/src/routes/secrets.ts`

### 4.2 시크릿 참조 시스템
- 어댑터 설정에서 `secret_ref` 필드 지원
- 예: `{ "env": { "ANTHROPIC_API_KEY": { "secret_ref": "ANTHROPIC_API_KEY" } } }`
- 커맨드 실행 시 시크릿 값을 환경 변수에 주입
- **원본 참조**: `packages/adapter-utils/src/server-utils.ts` → `buildPaperclipEnv()`

---

## Phase 5: 어댑터 런타임 강화

> 다양한 CLI 에이전트를 안정적으로 실행하는 핵심 시스템.

### 5.1 claude_local 어댑터 완성
- **현재**: 기본 실행만 가능
- **추가 기능**:
  - **로그인 감지**: `detectClaudeLoginRequired()` - stdout에서 로그인 필요 패턴 감지
  - **세션 재시도**: 알 수 없는 세션 에러 시 자동 재시도
  - **최대 턴 감지**: `isClaudeMaxTurnsResult()` 감지
  - **스킬 디렉토리**: `buildSkillsDir()` - 에이전트 스킬을 `.claude/skills/`에 심링크
  - **워크스페이스 컨텍스트**: CWD, 소스, 전략, 브랜치 등 전체 워크스페이스 해석
  - **빌러 추론**: `inferOpenAiCompatibleBiller()` (openrouter 감지)
- **원본 참조**: `packages/adapters/claude-local/src/server/execute.ts`

### 5.2 process (generic) 어댑터 완성
- **현재**: 기본 프로세스 실행만 가능
- **추가 기능**:
  - **템플릿 렌더링**: `{{path}}`, `{{agent_id}}` 등 변수 치환
  - **환경 변수 구성**: 시크릿 참조 해석, PAPERCLIP_* 환경 변수 주입
  - **graceful shutdown**: SIGTERM → grace period → SIGKILL 시퀀스
  - **출력 파싱 개선**: 다중 포맷 지원 (JSON, 텍스트, 스트리밍)
- **원본 참조**: `server/src/adapters/process/execute.ts`, `packages/adapter-utils/src/server-utils.ts`

### 5.3 codex_local 어댑터 Rust 구현
- **기능**:
  - `codex` CLI 실행 (stdin으로 프롬프트 전달)
  - stdout 파싱 (텍스트 + JSON 혼합 출력)
  - 세션 관리
  - 모델 동적 조회 (`codex models`)
- **원본 참조**: `packages/adapters/codex-local/src/server/`

### 5.4 cursor 어댑터 Rust 구현
- **기능**:
  - `agent` CLI 실행 (`agent --print --output-format stream-json`)
  - 다중 포맷 stdout 파싱
  - 신뢰(trust) 관리
  - 모델 동적 조회 (`agent models --json`)
- **원본 참조**: `packages/adapters/cursor-local/src/server/`

### 5.5 opencode_local 어댑터 Rust 구현
- **기능**:
  - `opencode` CLI 실행
  - JSON 출력 파싱
  - 모델 동적 조회 (`opencode models`)
- **원본 참조**: `packages/adapters/opencode-local/src/server/`

### 5.6 pi_local 어댑터 Rust 구현
- **기능**:
  - `pi` CLI 실행
  - 모델 동적 조회 (`pi --list-models`)
- **원본 참조**: `packages/adapters/pi-local/src/server/`

### 5.7 gemini_local 어댑터 (신규)
- **원본에 존재**: `packages/adapters/gemini-local/`
- **기능**: Gemini CLI 실행, 할당량 조회
- **참고**: 원본에서도 최근 추가된 어댑터

### 5.8 어댑터 공통 기능
- **testEnvironment()**: 모든 어댑터에 사전 환경 검증
  - CLI 존재 확인
  - API 키 감지
  - CWD 유효성
  - hello probe 실행
- **커맨드**: `test_adapter_environment(adapter_type, agent_id?)`
- **원본 참조**: 각 어댑터의 `test.ts`

### 5.9 세션 관리
- **세션 압축 정책**: 긴 세션의 트랜스크립트를 요약하여 컨텍스트 윈도우 절약
- **원본 참조**: `packages/adapter-utils/src/session-compaction.ts`
- **참고**: 초기에는 구현 생략 가능. 세션 길이가 문제가 될 때 도입.

### 5.10 로그 마스킹
- **기능**: 트랜스크립트와 로그에서 홈 경로, API 키 등 민감 정보 자동 마스킹
- **원본 참조**: `packages/adapter-utils/src/log-redaction.ts`

---

## Phase 6: 메신저 통합

> 백그라운드 에이전트가 사용자에게 Discord/Telegram으로 알림/보고.

### 6.1 메신저 아키텍처
```
┌─────────────┐     ┌──────────────────┐     ┌─────────────┐
│  Agent Run  │────▶│  Messenger       │────▶│  Discord    │
│  (heartbeat)│     │  Service         │     │  Bot API    │
│             │     │                  │     ├─────────────┤
│             │     │  ┌────────────┐  │     │  Telegram   │
│             │     │  │ Channel    │  │     │  Bot API    │
└─────────────┘     │  │ Router     │  │     └─────────────┘
                    │  └────────────┘  │
                    │  ┌────────────┐  │
                    │  │ Token      │  │
                    │  │ Crypto     │  │
                    │  └────────────┘  │
                    └──────────────────┘
```

### 6.2 채널 추상화
- **테이블**: `messenger_channels`
  ```
  id, company_id, channel_type TEXT,  -- "discord", "telegram"
  channel_name TEXT,
  config_encrypted BLOB,              -- 봇 토큰, 채널 ID 등
  is_active BOOLEAN DEFAULT true,
  created_at TEXT, updated_at TEXT
  ```
- **테이블**: `messenger_sessions`
  ```
  id, channel_id, agent_id,
  external_thread_id TEXT,            -- Discord thread ID / Telegram chat ID
  created_at TEXT, updated_at TEXT
  ```
- **커맨드**:
  - `list_messenger_channels`, `create_messenger_channel`, `delete_messenger_channel`
  - `test_messenger_channel` (연결 테스트)
  - `list_messenger_sessions`, `create_messenger_session`
- **원본 참조**: `server/src/messenger/channels.ts`

### 6.3 Discord 수신기
- **기능**:
  - Discord 봇으로 메시지 수신
  - 에이전트 세션으로 라우팅
  - 에이전트 응답을 Discord에 전송
- **구현**: Rust에서 Discord Gateway WebSocket 또는 webhooks 사용
- **원본 참조**: `server/src/messenger/discord-receiver.ts`

### 6.4 Telegram 수신기
- **기능**:
  - Telegram 봇으로 메시지 수신
  - 에이전트 세션으로 라우팅
  - 에이전트 응답을 Telegram에 전송
- **구현**: Rust에서 Telegram Bot API (long polling 또는 webhooks)
- **원본 참조**: `server/src/messenger/telegram-receiver.ts`

### 6.5 세션 라우팅
- **기능**: 수신 메시지를 적절한 에이전트 세션으로 전달
- **원본 참조**: `server/src/messenger/session-routing.ts`

### 6.6 토큰 암호화
- **기능**: 봇 토큰 등을 안전하게 저장
- **원본 참조**: `server/src/messenger/token-crypto.ts`

### 6.7 프론트엔드
- **API 브릿지**: `messenger.ts`에 invoke 추가
- **컴포넌트**: `MessengerSettings.tsx` 채널 설정 UI (이미 존재)
- **원본 참조**: `server/src/routes/messenger.ts`

---

## Phase 7: 루틴 & 예약 작업

> 주기적/이벤트 기반 자율 작업 실행.

### 7.1 루틴 시스템
- **테이블**: `routines`
  ```
  id, company_id, name TEXT, description TEXT,
  agent_id TEXT,                    -- 실행할 에이전트
  prompt_template TEXT,             -- 실행 프롬프트 템플릿
  is_active BOOLEAN DEFAULT true,
  created_at TEXT, updated_at TEXT
  ```
- **테이블**: `routine_triggers`
  ```
  id, routine_id, trigger_type TEXT,  -- "cron", "interval", "on_event"
  cron_expr TEXT,                    -- "0 9 * * 1-5" (크론 표현식)
  interval_seconds INTEGER,          -- 300 (5분 간격)
  event_type TEXT,                   -- "issue.created", "approval.resolved"
  is_active BOOLEAN DEFAULT true,
  created_at TEXT
  ```
- **테이블**: `routine_runs`
  ```
  id, routine_id, trigger_id,
  heartbeat_run_id TEXT,             -- 실행된 하트비트 참조
  status TEXT DEFAULT 'pending',     -- pending, running, completed, failed
  error_message TEXT,
  started_at TEXT, completed_at TEXT
  ```
- **커맨드**:
  - `list_routines`, `create_routine`, `update_routine`, `delete_routine`
  - `create_routine_trigger`, `delete_routine_trigger`
  - `list_routine_runs` (실행 이력)
  - `trigger_routine` (수동 실행)
- **스케줄러**: Rust tokio 기반 크론 스케줄러 (background task)
  - `tokio-cron-scheduler` 크레이트 사용
  - 앱 시작 시 활성 트리거를 로드하고 스케줄 등록
  - 이벤트 기반 트리거는 EventEmitter에서 구독
- **프론트엔드**:
  - `Routines.tsx`, `RoutineDetail.tsx` 페이지 (원본에서 복사)
  - `ScheduleEditor.tsx` 컴포넌트 (크론 표현식 에디터)
- **원본 참조**: `server/src/services/cron.ts`, `server/src/services/routines.ts`, `server/src/routes/routines.ts`

---

## Phase 8: 파일 스토리지 & 문서

> 로컬 파일 시스템 기반 에셋 및 문서 관리.

### 8.1 로컬 파일 스토리지
- **디렉토리 구조**:
  ```
  ~/Library/Application Support/co.cohalo.app/
  ├── cohalo.db
  ├── assets/
  │   ├── companies/{company_id}/
  │   │   ├── logo.png
  │   │   └── attachments/
  │   └── documents/{company_id}/
  └── logs/
  ```
- **테이블**: `assets`
  ```
  id, company_id, file_name TEXT, mime_type TEXT,
  file_path TEXT, file_size_bytes INTEGER,
  uploaded_by_type TEXT, uploaded_by_id TEXT,
  created_at TEXT
  ```
- **커맨드**:
  - `upload_asset` (바이너리 + 메타데이터)
  - `get_asset` (파일 경로 반환)
  - `delete_asset`
- **원본 참조**: `server/src/storage/local-disk-provider.ts`, `server/src/routes/assets.ts`

### 8.2 이슈 첨부파일
- **테이블**: `issue_attachments` (id, issue_id, asset_id, file_name, created_at)
- **커맨드**: `list_issue_attachments`, `upload_issue_attachment`, `delete_issue_attachment`
- **원본 참조**: `server/src/routes/issues.ts` (attachments 섹션)

### 8.3 문서 시스템 개선
- **현재**: `company_documents` + `document_versions` 테이블 존재
- **보강**:
  - `issue_documents` 테이블 추가 (이슈-문서 연결)
  - 문서 버전 관리 개선
  - 에이전트가 문서를 읽고 수정할 수 있게
- **원본 참조**: `server/src/services/documents.ts`

---

## Phase 9: 워크플로우 & 자동화

### 9.1 이슈 체크아웃/할당 워크플로우
- **기능**:
  - 에이전트가 이슈를 "체크아웃" (작업 시작 선언)
  - 다른 에이전트가 이미 체크아웃한 이슈는 중복 작업 방지
  - 완료 시 자동 릴리즈
  - 대기 중인 이슈에 에이전트 자동 할당
- **커맨드**: `checkout_issue`, `release_issue`, `auto_assign_issues`
- **이벤트 연동**: 체크아웃/릴리즈 시 EventEmitter로 알림
- **원본 참조**: `server/src/services/issues.ts` (checkout 섹션)

### 9.2 이슈-승인 연결
- **테이블**: `issue_approvals` (issue_id, approval_id)
- **기능**: 이슈 완료 시 승인 요청 자동 생성, 승인 시 이슈 상태 자동 변경
- **원본 참조**: `server/src/services/issue-approvals.ts`

### 9.3 에이전트 Hiring 워크플로우
- **기능**:
  - 새 에이전트 생성 시 CEO 승인 필요 (설정 가능)
  - 승인 프로세스 → 에이전트 활성화
  - `hire_hook`: 에이전트 활성화 시 초기 설정 자동 구성
- **원본 참조**: `server/src/services/hire-hook.ts`

### 9.4 워크 프로덕트
- **테이블**: `issue_work_products`
  ```
  id, issue_id, heartbeat_run_id,
  product_type TEXT,  -- "code_change", "document", "analysis"
  title TEXT, description TEXT,
  status TEXT DEFAULT 'pending',
  created_at TEXT, updated_at TEXT
  ```
- **원본 참조**: `server/src/services/work-products.ts`

---

## Phase 10: 프론트엔드 완성

> 누락된 컴포넌트, 페이지, 훅 복원.

### 10.1 트랜스크립트 뷰어
- **누락**: `components/transcript/` 전체 디렉토리
- **복원**:
  - `RunTranscriptView.tsx` - 실행 트랜스크립트 렌더링
  - `useLiveRunTranscripts.ts` - 실시간 트랜스크립트 구독
- **필요성**: 백그라운드 에이전트 실행을 실시간으로 모니터링하려면 필수
- **원본 참조**: `ui/src/components/transcript/`

### 10.2 문서 에디터
- **누락**: `DocumentEditor.tsx`, `DocumentTree.tsx`, `DocumentViewer.tsx`
- **복원**: 마크다운 기반 문서 편집/조회
- **원본 참조**: `ui/src/components/DocumentEditor.tsx`

### 10.3 라벨/필터 UI
- **개선**: `FilterBar.tsx`에 라벨 필터 연결 (Phase 1.2.2 라벨 테이블 필요)

### 10.4 404 페이지
- **누락**: `NotFound.tsx`
- **복원**: 간단한 404 페이지

### 10.5 스킬 관리 UI
- **누락**: `SkillConfigModal.tsx` (스킬 상세 설정)
- **이미 존재**: `SkillCatalog.tsx`, `SkillDetailModal.tsx`, `SkillLearnProgress.tsx`
- **API 브릿지**: `skills.ts`, `skill-catalog.ts`, `skill-learning.ts`에 invoke 추가

### 10.6 프론트엔드 API 브릿지 정리
- Phase 1-8에서 추가된 모든 커맨드에 대해 프론트엔드 API 브릿지 연결
- HTTP fallback 패턴 일관화:
  ```typescript
  if (isTauri()) {
    return invoke<ResultType>("command_name", { args });
  }
  return api.get<ResultType>("/api/path");
  ```

---

## Phase 11: 미들웨어 & 크로스커팅

### 11.1 Agent JWT 인증
- **목적**: 에이전트 간 통신 시 JWT 기반 인증
- **테이블**: `agent_api_keys` (Phase 2.4에서 생성)
- **기능**:
  - 에이전트용 JWT 발행/검증
  - 페이로드에 agent_id, company_id, 권한 포함
  - 만료 시간 관리
- **원본 참조**: `server/src/agent-auth-jwt.ts`

### 11.2 리소스 접근 제어
- **목적**: 단일 사용자 앱이지만 에이전트 간 리소스 접근 제어
- **기능**:
  - 에이전트가 자신의 회사 리소스만 접근 가능
  - 커맨드에서 agent_id → company_id 매핑 검증
- **참고**: `actorMiddleware`를 완전히 복원할 필요는 없으나, 기본 접근 검증은 필요

### 11.3 스킬 파일시스템 관리
- **기능**:
  - 에이전트별 스킬 디렉토리 관리
  - 스킬 파일 심링크/복사
  - 스킬 설치/동기화
- **원본 참조**: `packages/adapter-utils/src/server-utils.ts` (skill 관련 함수들)

---

## Phase 12: 고급 기능 (선택)

### 12.1 실행 워크스페이스
- **테이블**: `execution_workspaces`, `workspace_operations`, `project_workspaces`
- **참고**: 데스크톱 앱에서는 단일 로컬 워크스페이스로 충분할 수 있음

### 12.2 플러그인 시스템
- **참고**: 복잡도가 높음. 다른 Phase가 안정화된 후 고려

### 12.3 인스턴스 설정
- **테이블**: `instance_settings`
- **기능**: 앱 전체 설정 관리 (테마, 언어, 알림 설정 등)
- **참고**: Tauri의 설정 API로 대체 가능한 부분도 있음

---

## 이식 우선순위 매트릭스

```
긴급도 ↑
  │  Phase 0 (기반)  ───  Phase 1 (CRUD)  ───  Phase 2 (런타임)
  │  Phase 4 (시크릿) ───  Phase 5 (어댑터) ───  Phase 6 (메신저)
  │
  │  Phase 7 (루틴)  ───  Phase 3 (비용)   ───  Phase 8 (파일)
  │
  │  Phase 9 (워크플로우) ── Phase 10 (프론트엔드) ─ Phase 11 (미들웨어)
  │
  │  Phase 12 (고급)
  └─────────────────────────────────────────────────────────→ 복잡도
```

### 추천 진행 순서

1. **Phase 0** → 모든 것의 전제조건. EventEmitter가 없으면 실시간 모니터링이 안 됨.
2. **Phase 1** → 앱이 최소한 CRUD로 동작하게.
3. **Phase 2** → 에이전트 실행 결과를 제대로 추적.
4. **Phase 4** → 시크릿 없이는 API 키를 하드코딩해야 함.
5. **Phase 5** → claude 외 어댑터 사용 가능하게.
6. **Phase 6** → 백그라운드 작업 결과를 메신저로 알림.
7. **Phase 7** → 정기 자율 작업 실행.
8. **Phase 3** → 비용 추적으로 API 사용량 관리.
9. **Phase 8-12** → 점진적 완성.

---

## 원본 참조 파일 인덱스

| 분류 | 원본 경로 |
|------|-----------|
| 라우트 | `server/src/routes/*.ts` (16개 파일) |
| 서비스 | `server/src/services/*.ts` (68개 파일) |
| 어댑터 (서버) | `server/src/adapters/*.ts` |
| 어댑터 (패키지) | `packages/adapters/*/src/server/` |
| 어댑터 유틸 | `packages/adapter-utils/src/` |
| DB 스키마 | `packages/db/src/schema/*.ts` |
| DB 마이그레이션 | `packages/db/src/migrations/` (44개) |
| 미들웨어 | `server/src/middleware/*.ts` (6개) |
| 시크릿 | `server/src/secrets/*.ts` (5개) |
| 스토리지 | `server/src/storage/*.ts` (5개) |
| 메신저 | `server/src/messenger/*.ts` (6개) |
| 실시간 | `server/src/realtime/live-events-ws.ts` |
| 공유 타입 | `packages/shared/src/types/*.ts` (28개) |
| 공용 검증 | `packages/shared/src/validators/*.ts` (22개) |
