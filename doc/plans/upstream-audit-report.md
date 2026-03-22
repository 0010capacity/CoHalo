# Paperclip Fork Audit Report: Upstream vs Tauri Migration

> **대상**: 원본 paperclip (github.com/paperclipai/paperclip/master) vs 포크 (tauri-only-migration 브랜치)
> **일자**: 2026-03-21
> **목적**: 마이그레이션 과정에서 손상되거나 누락된 핵심 아키텍처/기능 식별

---

## Executive Summary

Tauri 마이그레이션 과정에서 Node.js 서버 + shared packages 기반 아키텍처를 Rust 백엔드 + 프론트엔드 구조로 전환하면서, **원본의 상당 부분이 누락**되었습니다. 포크는 원본 대비:

- **DB 스키마**: 60개 테이블 중 20개만 존재 (33%)
- **서비스**: 68개 서비스 중 10개만 부분 구현 (15%)
- **라우트/커맨드**: 26개 라우트 중 6개만 부분 구현 (23%)
- **어댑터**: 10개 어댑터 중 2개만 Rust 백엔드 구현 (20%)

---

## 1. CRITICAL: 보안/인프라 손상

### 1.1 인증/인가 시스템 완전 누락
- **원본**: `actorMiddleware` (JWT, bearer token, agent API key, session 검증)
- **포크**: 없음. 모든 Tauri invoke가 인증 없이 접근 가능
- **누락 테이블**: `auth_users`, `auth_sessions`, `auth_accounts`, `auth_verifications`, `company_memberships`, `principal_permission_grants`, `invites`, `join_requests`, `instance_user_roles`

> **참고**: 데스크톱 앱이므로 로컬 실행 환경이라 인증이 덜 중요할 수 있으나, 멀티유저 시나리오나 향후 웹 배포 시 반드시 필요.

### 1.2 입력 검증 미들웨어 누락
- **원본**: Zod 기반 `validate` 미들웨어로 모든 엔드포인트 입력 검증
- **포크**: serde 역직렬화만 있고, 비즈니스 로직 수준의 스키마 검증 없음

### 1.3 시크릿 관리 시스템 누락
- **원본**: AES-256-GCM 암호화 로컬 스토리지, 버전 관리, 로테이션
- **포크**: 완전 누락
- **누락 테이블**: `company_secrets`, `company_secret_versions`

---

## 2. HIGH: 핵심 기능 누락

### 2.1 비용 추적
- **누락 테이블**: `cost_events`, `finance_events`
- **누락 커맨드**: 비용 이벤트 생성, 요약 조회, 프로바이더/에이전트별 분석
- **포크 상태**: `heartbeat_runs`에 `cost_cents` 컬럼이 있어 최소한의 추적은 가능하나, 세분화된 분석 불가

### 2.2 이슈 기능 대폭 축소
- **누락**: 댓글, 첨부파일, 라벨, 읽음 상태, 체크아웃 워크플로우, 문서 연결, 워크 프로덕트
- **누락 테이블**: `issue_comments`, `issue_attachments`, `issue_labels`, `issue_read_states`, `issue_approvals`, `issue_documents`, `issue_work_products`

### 2.3 어댑터 구현 부족
| 어댑터 | 원본 | 포크 |
|--------|------|------|
| claude_local | 완전 구현 | Rust 구현 (부분) |
| process (generic) | 완전 구현 | Rust 구현 (부분) |
| codex_local | 완전 구현 | 모델 목록만 |
| cursor | 완전 구현 | 모델 목록만 |
| opencode_local | 완전 구현 | 모델 목록만 |
| pi_local | 완전 구현 | 모델 목록만 |
| openclaw_gateway | 완전 구현 | 모델 목록만 |
| http (gateway) | 완전 구현 | 없음 |
| gemini_local | 완전 구현 | 없음 |
| hermes_local | 외부 패키지 | 없음 |

**공통 누락 기능** (모든 어댑터):
- `testEnvironment()` - 사전 환경 검증
- `listSkills()` / `syncSkills()` - 스킬 관리
- `sessionCodec` - 세션 복원 인코딩
- `sessionManagement` - 세션 라이프사이클
- `getQuotaWindows()` - 할당량 추적

### 2.4 프론트엔드 API 브릿지 누락
18개 이상의 API 모듈이 HTTP 요청만 수행하고 Tauri invoke가 없어 데스크톱 모드에서 동작 불가:

| 모듈 | 상태 |
|------|------|
| approvals.ts | HTTP only |
| costs.ts | HTTP only |
| activity.ts | HTTP only |
| dashboard.ts | HTTP only |
| heartbeats.ts | HTTP only |
| sidebarBadges.ts | HTTP only |
| goals.ts | HTTP only |
| secrets.ts | HTTP only |
| access.ts | HTTP only |
| chat.ts | HTTP only |
| documents.ts | HTTP only |
| meetings.ts | HTTP only |
| skills.ts | HTTP only |
| advisories.ts | HTTP only |
| messenger.ts | HTTP only |
| oauth.ts | HTTP only |
| skill-catalog.ts | HTTP only |
| skill-learning.ts | HTTP only |

### 2.5 EventEmitter 데드 코드
- `runtime/event_emitter.rs`에 `EventEmitter` 구조체가 존재하나 **인스턴스화되거나 사용되지 않음**
- 프론트엔드로 실시간 이벤트가 전달되지 않음

### 2.6 Goals CRUD 불완전
- **있음**: list, create
- **없음**: get by ID, update, delete
- **누락 컬럼**: `parent_id` (계층 구조), `progress_percent`, `progress_note`, `status_reason`

---

## 3. MEDIUM: 부가 기능 누락

### 3.1 승인(Approval) 워크플로우
- `approvals` 테이블은 존재하나 관리 커맨드 없음
- 댓글(`approval_comments`) 없음

### 3.2 파일 스토리지
- **원본**: 로컬 디스크 + S3 지원, 에셋 업로드, 회사 로고, 이슈 첨부파일
- **포크**: 완전 누락
- **누락 테이블**: `assets`, `company_logos`

### 3.3 메신저 통합
- Discord/Telegram 봇 통합 완전 누락

### 3.4 예산/재무 시스템
- **누락 테이블**: `budget_policies`, `budget_incidents`, `finance_events`
- **누락 타입**: 7개 budget 타입, 6개 finance 타입

### 3.5 루틴(예약 작업) 시스템
- **누락 테이블**: `routines`, `routine_triggers`, `routine_runs`

### 3.6 플러그인 시스템
- **누락 테이블**: `plugins` + 8개 관련 테이블
- **누락 서비스**: 17개 플러그인 서비스 파일

### 3.7 워크스페이스 관리
- **누락 테이블**: `execution_workspaces`, `workspace_operations`, `project_workspaces`

### 3.8 adapter-utils 유틸리티 누락
- `session-compaction.ts` - 세션 압축 정책
- `log-redaction.ts` - 로그 민감 정보 제거
- `billing.ts` - 빌러 추론
- 스킬 파일시스템 관리 (~200줄)
- 템플릿 렌더링 (`renderTemplate`)
- `buildPaperclipEnv` - 환경 변수 구성

### 3.9 DB 백업/시드
- 백업 기능 없음
- 시드 데이터 없음

### 3.10 프론트엔드 누락 컴포넌트 (27개)
- DocumentEditor, DocumentTree, DocumentViewer
- FloatingChat, InstanceSidebar, WorktreeBanner
- BudgetIncidentCard, BudgetPolicyCard, ProviderQuotaCard, QuotaBar
- ScheduleEditor, SkillConfigModal, JsonSchemaForm
- transcript/ 디렉토리 전체 (RunTranscriptView, useLiveRunTranscripts)
- 등

### 3.11 프론트엔드 누락 페이지 (16개)
- InstanceSettings 계열 (3개)
- PluginManager, PluginPage, PluginSettings
- Routines, RoutineDetail
- CompanyExport, CompanyImport, CompanySkills
- ExecutionWorkspaceDetail
- MyIssues, Chat (전용 페이지), NotFound (404)
- RunTranscriptUxLab

---

## 4. LOW: 의도적 차이 (포크만의 추가 기능)

다음은 포크에서 새로 추가된 기능으로, 원본과의 차이가 아닌 확장입니다:

| 추가 기능 | 설명 |
|-----------|------|
| i18n (한국어/영어) | 완전한 다국어 지원 (locales/, useTranslation) |
| Meeting 시스템 | 회의 생성, 참여, 메시지 |
| Chat 시스템 | 실시간 채팅 |
| Advisory 시스템 | 제안/자문 피드 |
| Persona 파일 관리 | Tauri 전용 페르소나 파일 작성 |
| GitHub 연동 | 회사별 GitHub 레포 연결 |
| Org Templates | 조직 템플릿 시스템 |
| Role Defaults | 역할별 시스템 프롬프트, 기본 스킬, 모델 매핑 |

---

## 5. 원본에서 본받아야 할 것 (우선순위별 권장 사항)

### Phase 1: 동작 보장 (현재 앱이 제대로 작동하게)

| # | 항목 | 설명 |
|---|------|------|
| 1 | **EventEmitter 활성화** | `event_emitter.rs`를 실제로 연결하여 실시간 이벤트 전달 |
| 2 | **Goals CRUD 완성** | get, update, delete + 누락 컬럼 추가 |
| 3 | **핵심 API 브릿지** | heartbeats, goals, issues (CRUD 외), approvals 최소 브릿지 |
| 4 | **에러 처리 개선** | 구조화된 에러 컨텍스트, 검증 에러 처리 |

### Phase 2: 코어 기능 복원

| # | 항목 | 설명 |
|---|------|------|
| 5 | **비용 추적** | `cost_events` 테이블 + 커맨드 + 프론트엔드 브릿지 |
| 6 | **이슈 댓글** | `issue_comments` 테이블 + CRUD + 프론트엔드 |
| 7 | **어댑터 환경 검증** | `testEnvironment()` 구현 |
| 8 | **시크릿 관리** | 최소한의 로컬 암호화 스토리지 |
| 9 | **heartbeat_runs 컬럼 보강** | exit_code, signal, usage_json, session_id, stdout/stderr excerpt 등 |

### Phase 3: 워크플로우 강화

| # | 항목 | 설명 |
|---|------|------|
| 10 | **승인 워크플로우** | approvals CRUD + 댓글 |
| 11 | **이슈 라벨** | labels + issue_labels 테이블 |
| 12 | **에이전트 API 키** | `agent_api_keys` 테이블 |
| 13 | **에이전트 설정 리비전** | `agent_config_revisions` 테이블 |
| 14 | **이슈 체크아웃/할당 워크플로우** | 읽음 상태, 체크아웃, 웨이크업 연동 |

### Phase 4: 고급 기능 (필요시)

| # | 항목 | 설명 |
|---|------|------|
| 15 | **루틴 시스템** | 예약 작업 실행 |
| 16 | **예산 관리** | 예산 정책, 인시던트 추적 |
| 17 | **파일 스토리지** | 에셋, 첨부파일, 로고 |
| 18 | **워크스페이스 관리** | 실행 워크스페이스 |
| 19 | **추가 어댑터** | codex, cursor, opencode, pi Rust 백엔드 구현 |
| 20 | **플러그인 시스템** | 확장성 프레임워크 |

---

## 6. 의도적으로 제외해도 무방한 것

다음은 데스크톱 앱 맥락에서 불필요할 수 있는 원본 기능입니다:

| 항목 | 이유 |
|------|------|
| 전체 인증/인가 시스템 | 로컬 데스크톱 앱에서는 불필요 (필요시 나중에 추가) |
| 멀티유저/멤버십 | 단일 사용자 데스크톱 앱 |
| 메신저 (Discord/Telegram) | 서버 기반 기능 |
| HTTP 어댑터 | 로컬 전용 앱에서 불필요 |
| OpenClaw Gateway 어댑터 | 서버 기반 기능 |
| 인스턴스 설정 | 단일 인스턴스 데스크톱 |
| 플러그인 시스템 | 복잡도 대비 효용 낮음 (초기) |
| DB 백업 | SQLite 단일 파일이므로 파일 복사로 충분 |
