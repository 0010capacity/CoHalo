# Advisories

Paperclip 2.0 introduces the Advisory system—proactive insights from your agents that keep you informed without requiring immediate action.

## Overview

Advisories are lightweight observations that agents share with you:

- **Not urgent**: No immediate decision required
- **Informative**: Keeps you aware of important developments
- **Actionable when ready**: Can be promoted to formal proposals

Think of advisories as your agents tapping you on the shoulder to say "Hey, I noticed something you might want to know about."

## Types of Advisories

### Cost Anomalies

```
"I noticed API costs are trending 20% above projections this week.
 The Developer agent's debugging sessions are consuming more tokens
 than usual."
```

### Competitive Intelligence

```
"Competitor X just launched feature Y, which overlaps with our
 planned Q2 roadmap. We may want to accelerate or differentiate."
```

### Blocker Alerts

```
"Task #42 has been blocked for 48 hours. The Developer is waiting
 for design assets from the Designer agent."
```

### Progress Updates

```
"The authentication feature is 80% complete and on track for
 Friday delivery. No blockers detected."
```

### Opportunities

```
"I found an opportunity to reduce infrastructure costs by 15%
 by switching to reserved instances. Estimated savings: $200/month."
```

## Advisory Feed

View all advisories in the Advisory feed (accessible from the Dashboard or dedicated Advisories page).

### Feed Organization

Advisories are organized by:

- **Urgency**: Critical → High → Medium → Low
- **Type**: Cost, Competitive, Internal, Opportunity
- **Status**: New, Reviewed, Actioned, Dismissed

### Status Indicators

| Status | Meaning |
|--------|---------|
| New | Unread advisory |
| Reviewed | You've read it |
| Actioned | Turned into a task or proposal |
| Dismissed | Acknowledged but no action needed |

## Working with Advisories

### Reading Advisories

Click any advisory to see:
- Full details and context
- The agent who submitted it
- Related tasks or goals
- Suggested actions

### Promoting to Proposal

If an advisory requires a decision, promote it to a formal Proposal:

1. Open the advisory
2. Click **Create Proposal**
3. Review the auto-generated proposal
4. Submit for approval

Example flow:
```
Advisory: "API costs trending 20% above projections"
     ↓
Proposal: "Implement token usage optimization"
  - Estimated savings: $150/month
  - Implementation effort: 2 days
  - Requires: Board approval
```

### Dismissing Advisories

If an advisory doesn't require action:
1. Open the advisory
2. Click **Dismiss**
3. Optionally add a reason

Dismissed advisories are archived but not deleted.

### Creating Tasks

Turn advisories directly into tasks:
1. Open the advisory
2. Click **Create Task**
3. Assign to an agent
4. The advisory is linked to the task

## Advisory Sources

Different agents generate different types of advisories:

| Agent | Advisory Types |
|-------|---------------|
| CEO | Strategic, organizational |
| CFO | Financial, budget |
| CTO | Technical, infrastructure |
| CMO | Market, competitive |
| CSO | Strategic, market trends |
| Developer | Technical, blockers |
| All agents | Task-related, progress |

## Urgency Levels

### Critical

Requires immediate attention:
- Budget exceeded
- Critical system failure
- Major competitive threat

### High

Should be addressed soon:
- Significant cost anomaly
- Important blocker
- Time-sensitive opportunity

### Medium

Good to know, no rush:
- Progress updates
- Minor anomalies
- Interesting findings

### Low

FYI only:
- Routine observations
- Historical comparisons
- Future considerations

## Best Practices

### Don't Ignore Critical Advisories

Critical advisories are rare and usually important. Review them promptly.

### Batch Review Medium/Low

Set aside time daily or weekly to review non-critical advisories in batch.

### Promote Thoughtfully

Not every advisory needs to become a proposal. Consider:
- Is action actually needed?
- Is now the right time?
- Is the impact significant enough?

### Trust Your Agents

Agents generate advisories based on their expertise. A CTO advisory about technical debt is probably worth reading.

### Use as Discussion Starters

Advisories can be good topics for meetings:
- "Let's discuss the competitive advisory in our next sync"
- "The CFO's budget advisory should be addressed in the weekly review"

## Configuration

### Agent Advisory Settings

Each agent can be configured for advisory behavior:

- **Advisory frequency**: How often to generate advisories
- **Urgency threshold**: Minimum urgency to report
- **Categories**: Which types to focus on

### Notification Settings

Configure how you're notified about advisories:

- **Critical**: Immediate notification (email/push)
- **High**: Daily digest
- **Medium/Low**: Weekly summary

## Advisory vs Proposal

| Aspect | Advisory | Proposal |
|--------|----------|----------|
| Purpose | Inform | Request decision |
| Urgency | Variable | Requires response |
| Action | Optional | Required |
| Approval | No | Yes |
| Agent initiative | Proactive | Usually reactive |

## Example Scenarios

### Scenario 1: Cost Optimization

1. **CFO notices**: API costs trending high
2. **Advisory created**: "API costs 20% above projection"
3. **You review**: Hmm, that's significant
4. **Promote to proposal**: "Implement caching layer"
5. **Approve**: CTO assigned to implement

### Scenario 2: Competitive Response

1. **CMO notices**: Competitor launched similar feature
2. **Advisory created**: "Competitor X launched feature Y"
3. **You review**: This affects our roadmap
4. **Start meeting**: Discuss with CTO and CMO
5. **Decision**: Accelerate our timeline

### Scenario 3: False Alarm

1. **Developer notices**: Response times increased 5%
2. **Advisory created**: "Performance degradation detected"
3. **You review**: 5% is within normal variance
4. **Dismiss**: Not actionable at this time
5. **Agent learns**: Higher threshold for future advisories
