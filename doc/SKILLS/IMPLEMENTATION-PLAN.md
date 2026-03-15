# Agent Skill System Implementation Plan

## Overview

에이전트가 스킬을 장착하고 탈거할 수 있는 플러그인 방식의 스킬 시스템 구현 계획.

**Status**: Phase 1 완료 (DB 스키마 + 기본 스킬 데이터)

---

## Phase 1: Foundation (완료)

- [x] DB 스키마 생성 (`skills`, `agent_skills` 테이블)
- [x] 마이그레이션 파일 생성
- [x] 기본 스킬 66개 데이터 준비
- [x] Shared 타입 정의

---

## Phase 2: API Layer

### 2.1 Skills CRUD API

**파일**: `server/src/routes/skills.ts`

```
GET    /api/skills                 # 전체 스킬 목록 (필터: category, enabled)
GET    /api/skills/:id             # 스킬 상세 정보
POST   /api/skills                 # 새 스킬 생성 (커스텀 스킬)
PATCH  /api/skills/:id             # 스킬 수정
DELETE /api/skills/:id             # 스킬 삭제 (커스텀만)
```

### 2.2 Agent-Skills Assignment API

**파일**: `server/src/routes/agent-skills.ts`

```
GET    /api/agents/:agentId/skills           # 에이전트에 장착된 스킬 목록
POST   /api/agents/:agentId/skills           # 스킬 장착
DELETE /api/agents/:agentId/skills/:skillId  # 스킬 탈거
PATCH  /api/agents/:agentId/skills/:skillId  # 스킬 설정 변경 (enabled, config)
```

### 2.3 Services

**파일**: `server/src/services/skills.ts`

```typescript
interface SkillService {
  // 스킬 관리
  listSkills(filter?: SkillFilter): Promise<Skill[]>;
  getSkill(id: string): Promise<Skill | null>;
  createSkill(data: CreateSkill): Promise<Skill>;
  updateSkill(id: string, data: UpdateSkill): Promise<Skill>;
  deleteSkill(id: string): Promise<void>;

  // 에이전트 스킬 관리
  getAgentSkills(agentId: string): Promise<AgentSkill[]>;
  assignSkill(agentId: string, skillId: string, config?: Record<string, unknown>): Promise<AgentSkill>;
  unassignSkill(agentId: string, skillId: string): Promise<void>;
  updateAgentSkillConfig(agentId: string, skillId: string, config: Record<string, unknown>): Promise<AgentSkill>;

  // 스킬 검증
  validateSkillRequirements(skill: Skill): Promise<ValidationResult>;
}
```

### 2.4 Validators

**파일**: `packages/shared/src/validators/skill.ts`

```typescript
export const createSkillSchema = z.object({
  name: z.string().regex(/^[a-z0-9-]+$/),
  displayName: z.string().min(1).max(100),
  description: z.string().min(1).max(500),
  category: z.enum(SKILL_CATEGORIES),
  emoji: z.string().max(10).optional(),
  homepage: z.string().url().optional(),
  requiresBins: z.array(z.string()).default([]),
  requiresEnv: z.array(z.string()).default([]),
  install: z.array(skillInstallSchema).optional(),
  content: z.string().optional(),
});

export const assignSkillSchema = z.object({
  skillId: z.string().uuid(),
  isEnabled: z.boolean().default(true),
  config: z.record(z.unknown()).optional(),
});
```

---

## Phase 3: UI Components

### 3.1 Skill Browser (스킬 탐색기)

**파일**: `ui/src/pages/Skills.tsx`

```
+----------------------------------------------------------+
|  Skills Library                                    [+ New]|
+----------------------------------------------------------+
|  [All] [Social] [Productivity] [Development] [Media] ...  |
+----------------------------------------------------------+
|  🔍 Search skills...                                      |
+----------------------------------------------------------+
|  🐦 X (Twitter) API                    [Social]     [Add] |
|     Post tweets, reply, search...                         |
|  ----------------------------------------------------    |
|  📝 Notion                             [Productivity][Add] |
|     Create and manage pages, databases...                 |
|  ----------------------------------------------------    |
|  🐙 GitHub                             [Development][Add] |
|     Interact with GitHub using gh CLI...                  |
+----------------------------------------------------------+
```

### 3.2 Agent Skill Panel (에이전트 스킬 관리)

**파일**: `ui/src/components/AgentSkillPanel.tsx`

```
+----------------------------------------------------------+
|  Agent Skills                                     [Browse]|
+----------------------------------------------------------+
|  Equipped Skills (5)                                     |
|  ----------------------------------------------------    |
|  🐙 GitHub                              [Config] [Remove] |
|     Status: ✅ Ready                                       |
|  ----------------------------------------------------    |
|  📝 Notion                              [Config] [Remove] |
|     Status: ⚠️ Missing NOTION_API_KEY                     |
|  ----------------------------------------------------    |
|  🐦 X (Twitter)                         [Config] [Remove] |
|     Status: ✅ Ready                                       |
+----------------------------------------------------------+
|  [+ Add Skill]                                           |
+----------------------------------------------------------+
```

### 3.3 Skill Config Modal (스킬 설정 모달)

**파일**: `ui/src/components/SkillConfigModal.tsx`

```
+----------------------------------------------------------+
|  Configure GitHub Skill                              [X] |
+----------------------------------------------------------+
|                                                          |
|  Environment Variables                                   |
|  ----------------------------------------------------    |
|  GITHUB_TOKEN: [••••••••••••••••••] [Test]               |
|                                                          |
|  Required binaries: gh (✅ installed)                    |
|                                                          |
|  [Cancel]                              [Save & Enable]    |
+----------------------------------------------------------+
```

### 3.4 API Client

**파일**: `ui/src/api/skills.ts`

```typescript
export const skillsApi = {
  list: (filter?: SkillFilter) => fetchJSON('/api/skills'),
  get: (id: string) => fetchJSON(`/api/skills/${id}`),
  create: (data: CreateSkill) => fetchJSON('/api/skills', { method: 'POST', body: JSON.stringify(data) }),
  update: (id: string, data: UpdateSkill) => fetchJSON(`/api/skills/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
  delete: (id: string) => fetchJSON(`/api/skills/${id}`, { method: 'DELETE' }),
};

export const agentSkillsApi = {
  list: (agentId: string) => fetchJSON(`/api/agents/${agentId}/skills`),
  assign: (agentId: string, skillId: string, config?: Record<string, unknown>) =>
    fetchJSON(`/api/agents/${agentId}/skills`, { method: 'POST', body: JSON.stringify({ skillId, config }) }),
  unassign: (agentId: string, skillId: string) =>
    fetchJSON(`/api/agents/${agentId}/skills/${skillId}`, { method: 'DELETE' }),
  updateConfig: (agentId: string, skillId: string, config: Record<string, unknown>) =>
    fetchJSON(`/api/agents/${agentId}/skills/${skillId}`, { method: 'PATCH', body: JSON.stringify({ config }) }),
};
```

---

## Phase 4: Adapter Integration

### 4.1 Skill Injection Interface

각 어댑터가 스킬을 에이전트 컨텍스트에 주입할 수 있는 인터페이스 정의.

**파일**: `packages/adapters/types.ts`

```typescript
interface AdapterSkillContext {
  // 에이전트에 장착된 스킬 목록 조회
  getAgentSkills(agentId: string): Promise<AgentSkill[]>;

  // 스킬 내용을 프롬프트 형식으로 변환
  formatSkillsForPrompt(skills: AgentSkill[]): Promise<string>;

  // 스킬 요구사항 검증 (binary, env 등)
  validateSkillRequirements(skill: Skill): Promise<ValidationResult>;
}
```

### 4.2 Claude Local Adapter

**파일**: `packages/adapters/claude-local/src/skill-injection.ts`

```typescript
export async function injectSkills(
  agentId: string,
  skills: AgentSkill[],
  tempDir: string
): Promise<string[]> {
  // 1. 스킬 내용을 SKILL.md 파일로 생성
  // 2. skills/ 디렉토리에 심볼릭 링크 생성
  // 3. --add-dir 플래그용 경로 반환

  const skillPaths: string[] = [];

  for (const agentSkill of skills) {
    if (!agentSkill.isEnabled) continue;

    const skill = agentSkill.skill;
    const skillDir = path.join(tempDir, 'skills', skill.name);
    await fs.mkdir(skillDir, { recursive: true });

    const skillContent = formatSkillMarkdown(skill, agentSkill.config);
    await fs.writeFile(path.join(skillDir, 'SKILL.md'), skillContent);

    skillPaths.push(skillDir);
  }

  return skillPaths;
}
```

### 4.3 Skill Prompt Format

에이전트가 스킬을 인식하고 사용할 수 있는 프롬프트 형식.

````markdown
# Available Skills

You have access to the following skills. Load a skill's full instructions when you need to use it.

## GitHub
- **Name**: github
- **Description**: Interact with GitHub using the `gh` CLI. Use for issues, PRs, CI runs.
- **Status**: ✅ Ready
- **Load**: Read the file at `{skillDir}/github/SKILL.md`

## Notion
- **Name**: notion
- **Description**: Notion API for creating and managing pages, databases, and blocks.
- **Status**: ⚠️ Missing NOTION_API_KEY
- **Load**: Read the file at `{skillDir}/notion/SKILL.md`

## X (Twitter)
- **Name**: xurl
- **Description**: Post tweets, reply, quote, search, read posts, manage followers.
- **Status**: ✅ Ready
- **Load**: Read the file at `{skillDir}/xurl/SKILL.md`
````

### 4.4 Runtime Skill Loading

에이전트가 실행 중에 스킬을 동적으로 로드하는 방식.

1. **초기 컨텍스트**: 스킬 메타데이터만 포함 (이름, 설명, 상태)
2. **온디맨드 로딩**: 에이전트가 특정 스킬이 필요하면 SKILL.md 파일 읽기
3. **토큰 최적화**: 사용하지 않는 스킬은 컨텍스트에서 제외

---

## Phase 5: Advanced Features

### 5.1 Skill Requirements Checker

**파일**: `server/src/services/skill-requirements.ts`

```typescript
interface SkillRequirementCheck {
  skillId: string;
  skillName: string;
  checks: {
    type: 'bin' | 'env' | 'config';
    name: string;
    status: 'pass' | 'fail' | 'warn';
    message: string;
    hint?: string;
  }[];
  overallStatus: 'ready' | 'partial' | 'unavailable';
}

async function checkSkillRequirements(
  skill: Skill,
  agentConfig: AgentConfig
): Promise<SkillRequirementCheck>;
```

### 5.2 Skill Templates

새 스킬을 쉽게 만들 수 있는 템플릿 시스템.

**파일**: `doc/SKILLS/TEMPLATES.md`

```markdown
# Skill Template

---
name: my-custom-skill
description: Brief description of what this skill does and when to use it.
category: other
emoji: 🔧
requiresBins: []
requiresEnv: []
---

# My Custom Skill

Detailed instructions for the agent...

## Quick Reference

| Action | Command |
|--------|---------|
| Do X | `my-cli x` |
| Do Y | `my-cli y` |

## Examples

...
```

### 5.3 Skill Import/Export

ClawHub 또는 다른 소스에서 스킬 가져오기.

```typescript
interface SkillImportResult {
  imported: Skill[];
  skipped: { name: string; reason: string }[];
  errors: { name: string; error: Error }[];
}

async function importSkillsFromUrl(url: string): Promise<SkillImportResult>;
async function importSkillsFromFile(filePath: string): Promise<SkillImportResult>;
```

### 5.4 Skill Usage Analytics

어떤 스킬이 많이 사용되는지 추적.

```typescript
interface SkillUsageStats {
  skillId: string;
  totalAssignments: number;
  activeAgents: number;
  lastUsedAt: Date | null;
  avgSessionsPerDay: number;
}
```

---

## File Structure

```
packages/db/src/
├── schema/
│   └── skills.ts              # 스킬 테이블 스키마
├── default-skills.ts          # 기본 스킬 66개
└── migrations/
    └── 0027_skills_system.sql # 마이그레이션

packages/shared/src/
├── types/
│   └── skill.ts               # Skill 타입 정의
└── validators/
    └── skill.ts               # 스킬 관련 validator

server/src/
├── routes/
│   ├── skills.ts              # 스킬 CRUD API
│   └── agent-skills.ts        # 에이전트 스킬 관리 API
└── services/
    └── skills.ts              # 스킬 비즈니스 로직

ui/src/
├── pages/
│   └── Skills.tsx             # 스킬 브라우저 페이지
├── components/
│   ├── AgentSkillPanel.tsx    # 에이전트 스킬 패널
│   └── SkillConfigModal.tsx   # 스킬 설정 모달
└── api/
    └── skills.ts              # 스킬 API 클라이언트

packages/adapters/
├── types.ts                   # 어댑터 스킬 인터페이스
└── claude-local/src/
    └── skill-injection.ts     # Claude 어댑터 스킬 주입
```

---

## Implementation Order

1. **Phase 2.1-2.4**: API Layer (Services → Routes → Validators)
2. **Phase 3.4**: API Client (UI)
3. **Phase 3.1-3.3**: UI Components
4. **Phase 4.1-4.4**: Adapter Integration
5. **Phase 5.1-5.4**: Advanced Features

---

## Dependencies

- DB 마이그레이션 실행 필요
- `pnpm db:migrate` 실행 후 `pnpm db:seed` 로 기본 스킬 로드

---

## Testing Checklist

- [ ] 스킬 CRUD 동작 확인
- [ ] 에이전트에 스킬 장착/탈거 동작 확인
- [ ] 스킬 요구사항 검증 동작 확인
- [ ] 어댑터에서 스킬 주입 동작 확인
- [ ] UI에서 스킬 관리 동작 확인
