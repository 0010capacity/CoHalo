# Agent Skill System

에이전트가 스킬을 장착하고 탈거할 수 있는 플러그인 방식의 스킬 시스템.

## Documents

- **[IMPLEMENTATION-PLAN.md](./IMPLEMENTATION-PLAN.md)** - 전체 구현 계획
- **[TEMPLATES.md](./TEMPLATES.md)** - 스킬 작성 템플릿

## Quick Start

### 1. 마이그레이션 실행

```bash
pnpm db:migrate
```

### 2. 기본 스킬 시드

```bash
pnpm db:seed
```

### 3. 스킬 확인

```sql
SELECT name, display_name, category FROM skills ORDER BY category, name;
```

## Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                        UI Layer                              │
│  ┌─────────────┐  ┌─────────────────┐  ┌────────────────┐   │
│  │ Skill       │  │ Agent Skill     │  │ Skill Config   │   │
│  │ Browser     │  │ Panel           │  │ Modal          │   │
│  └─────────────┘  └─────────────────┘  └────────────────┘   │
└─────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────┐
│                        API Layer                             │
│  ┌─────────────────────┐  ┌─────────────────────────────┐   │
│  │ /api/skills         │  │ /api/agents/:id/skills      │   │
│  │ (CRUD)              │  │ (Assignment)                │   │
│  └─────────────────────┘  └─────────────────────────────┘   │
└─────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────┐
│                       DB Layer                               │
│  ┌─────────────┐              ┌─────────────────┐           │
│  │ skills      │◄────────────►│ agent_skills    │           │
│  │ (registry)  │              │ (assignments)   │           │
│  └─────────────┘              └─────────────────┘           │
└─────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────┐
│                     Adapter Layer                            │
│  ┌─────────────────────────────────────────────────────┐    │
│  │ Skill Injection: skills → agent context at runtime  │    │
│  └─────────────────────────────────────────────────────┘    │
└─────────────────────────────────────────────────────────────┘
```

## Default Skills (66개)

| Category | Count | Examples |
|----------|-------|----------|
| social | 1 | xurl (X/Twitter) |
| productivity | 9 | gog, notion, obsidian, apple-notes |
| development | 4 | github, gh-issues, coding-agent, tmux |
| media | 9 | summarize, nano-banana-pro, whisper |
| communication | 6 | discord, slack, himalaya, imsg |
| automation | 6 | blogwatcher, clawhub, skill-creator |
| assistant | 8 | gemini, peekaboo, self-improving-agent |
| system | 5 | weather, mcporter, sonoscli |
| other | 6 | canvas, camsnap, blucli |
| ClawHub popular | +12 | tavily-search, brave-search, api-gateway |

## Key Files

```
packages/db/src/
├── schema/skills.ts        # DB 스키마
├── default-skills.ts       # 기본 스킬 데이터
└── migrations/0027_*.sql   # 마이그레이션

packages/shared/src/
├── types/skill.ts          # 타입 정의
└── validators/skill.ts     # (TODO) Validators

server/src/
├── routes/skills.ts        # (TODO) API 라우트
└── services/skills.ts      # (TODO) 비즈니스 로직

ui/src/
├── pages/Skills.tsx        # (TODO) 스킬 브라우저
└── components/             # (TODO) UI 컴포넌트
```

## Status

- [x] Phase 1: Foundation (DB + Types)
- [ ] Phase 2: API Layer
- [ ] Phase 3: UI Components
- [ ] Phase 4: Adapter Integration
- [ ] Phase 5: Advanced Features
