# Skill Integration Plan for Agent System

## Current Architecture Analysis

### 1. Agent Creation Flow (NewAgent.tsx)
- User enters name, title, role, reportsTo
- Selects adapter type and config
- On submit, calls `agentsApi.hire()` → creates agent
- **Skills are NOT shown during creation**
- After creation, navigates to AgentDetail page

### 2. Skill Assignment (AgentDetail.tsx + SkillsSection.tsx)
- SkillsSection component shows assigned/unassigned skills
- Has "Apply recommended" button based on role categories
- Uses `getRecommendedSkillCategoriesForRole()` to get recommended categories
- Skills are assigned/unassigned individually

### 3. Current Problems
1. **No skill visibility during agent creation** - User can't see what skills will be assigned
2. **Auto-assignment is invisible** - Backend assigns default skills, but user doesn't know
3. **Two separate concepts**:
   - `getRoleDefaultSkills()` in role-defaults.ts (specific skill names)
   - `getRecommendedSkillCategoriesForRole()` in company-templates.ts (skill categories)
4. **No way to customize skills during creation**

---

## Proposed Architecture

## Phase 1: Unify Default Skills System

### 1.1 Consolidate to single source of truth
**Remove:** `getRecommendedSkillCategoriesForRole()` approach
**Keep:** `getRoleDefaultSkills()` with skill names

### 1.2 Update role-defaults.ts with more comprehensive skills
```typescript
export interface RoleDefaults {
  capabilities: string;
  systemPrompt: string;
  defaultSkills: string[];  // Skill names (exact match with DB)
}
```

---

## Phase 2: Add Skill Selection to Agent Creation

### 2.1 New Component: `SkillSelector.tsx`
```typescript
interface SkillSelectorProps {
  role: AgentRole;
  selectedSkillIds: string[];
  onChange: (skillIds: string[]) => void;
}

// Features:
// - Shows "Recommended for {role}" section at top
// - Shows all skills organized by category below
// - Toggle individual skills on/off
// - "Select all recommended" button
// - Search/filter functionality
```

### 2.2 Update NewAgent.tsx
- Add SkillSelector component
- Add selectedSkillIds state
- Pass skillIds to createAgent mutation

### 2.3 Update API
```typescript
// CreateAgentSchema - add optional skillIds
skillIds: z.array(z.string().uuid()).optional()
```

### 2.4 Update Backend Route
```typescript
// In agent creation route
const requestedSkillIds = req.body.skillIds;
const defaultSkillNames = getRoleDefaultSkills(agent.role);

if (requestedSkillIds && requestedSkillIds.length > 0) {
  // Use user-selected skills
  await skillService(db).batchAssignToAgent(agent.id, requestedSkillIds);
} else {
  // Fall back to role defaults
  const allSkills = await skillService(db).listAll();
  const skillIds = allSkills
    .filter(s => defaultSkillNames.includes(s.name))
    .map(s => s.id);
  await skillService(db).batchAssignToAgent(agent.id, skillIds);
}
```

---

## Phase 3: Improve SkillsSection on AgentDetail

### 3.1 Show installed providers
```typescript
// Display which providers have the skill installed
{skill.installedProviders?.map(provider => (
  <span className="badge">{provider}</span>
))}
```

### 3.2 Improve recommended skills display
- Show why skill is recommended (e.g., "Recommended for CTO role")
- Allow quick toggle of all recommended skills

---

## Implementation Order

### Step 1: Create SkillSelector Component
- [ ] Create `ui/src/components/agents/SkillSelector.tsx`
- [ ] Add role-based recommendation display
- [ ] Add category-based skill browser
- [ ] Add search functionality

### Step 2: Integrate into NewAgent
- [ ] Add SkillSelector to NewAgent.tsx
- [ ] Add selectedSkillIds state
- [ ] Update createAgent mutation to include skillIds

### Step 3: Update Backend
- [ ] Add skillIds to createAgentSchema
- [ ] Update agent creation routes to use skillIds if provided
- [ ] Fall back to role defaults if skillIds not provided

### Step 4: Clean up
- [ ] Remove `getRecommendedSkillCategoriesForRole()` (or keep for backward compat)
- [ ] Update SkillsSection to show installedProviders
- [ ] Add translations

---

## Files to Modify

| File | Changes |
|------|---------|
| `packages/shared/src/validators/agent.ts` | Add skillIds to create schema |
| `packages/shared/src/role-defaults.ts` | Review/update default skills per role |
| `server/src/routes/agents.ts` | Handle skillIds in creation routes |
| `ui/src/components/agents/SkillSelector.tsx` | **NEW** - Skill selection component |
| `ui/src/pages/NewAgent.tsx` | Integrate SkillSelector |
| `ui/src/components/agents/SkillsSection.tsx` | Show installedProviders |
| `ui/src/lib/company-templates.ts` | Remove or deprecate getRecommendedSkillCategoriesForRole |

---

## UI Mockup

```
┌─────────────────────────────────────────────────────────────┐
│ Create New Agent                                             │
├─────────────────────────────────────────────────────────────┤
│ Name: [Engineer Agent          ]                            │
│ Title: [Senior Engineer         ]                           │
│ Role: [Engineer ▼]  Reports to: [CEO ▼]                     │
├─────────────────────────────────────────────────────────────┤
│ Adapter: [Claude Local ▼]                                   │
│ Model: [claude-sonnet-4-6 ▼]                                │
├─────────────────────────────────────────────────────────────┤
│ SKILLS                                                       │
│ ┌─────────────────────────────────────────────────────────┐ │
│ │ Recommended for Engineer                    [Select All] │ │
│ │ ┌───────┐ ┌───────┐ ┌───────────┐ ┌─────────┐          │ │
│ │ │ ✓ github │ │ ✓ coding-agent │ │ ○ tmux    │ │ ○ summarize │          │ │
│ │ └───────┘ └───────┘ └───────────┘ └─────────┘          │ │
│ └─────────────────────────────────────────────────────────┘ │
│                                                             │
│ [▼] Development (2 assigned / 5 available)                 │
│     ✓ github          ✓ coding-agent                       │
│     ○ code-review     ○ testing       ○ debugging          │
│                                                             │
│ [▶] Productivity (0 assigned / 3 available)                │
│ [▶] Communication (0 assigned / 2 available)               │
│ [▶] Other (0 assigned / 4 available)                       │
│                                                             │
│ Search: [                    ]                              │
├─────────────────────────────────────────────────────────────┤
│                           [Cancel] [Create Agent]           │
└─────────────────────────────────────────────────────────────┘
```

---

## Success Criteria

1. User can see which skills will be auto-assigned during agent creation
2. User can customize skill selection before creating agent
3. "Select all recommended" provides one-click default assignment
4. Skills are still auto-assigned if user doesn't interact with skill selector
5. AgentDetail page shows which providers have each skill installed
