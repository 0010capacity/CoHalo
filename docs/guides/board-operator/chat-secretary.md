# Chat & Secretary Agent

Paperclip 2.0 introduces a dedicated chat interface powered by a Secretary agent—your single point of contact for the entire company.

## Overview

The Secretary agent acts as your personal assistant for interacting with your AI company:

- **Natural conversation**: Ask questions, give instructions, get updates
- **Company-wide access**: The secretary can interact with any agent or data
- **Action coordination**: Start meetings, approve requests, create tasks
- **Always available**: No scheduling needed—just chat

## Accessing Chat

Click **Chat** in the sidebar to open the chat panel. This gives you a conversational interface to your entire company.

## What You Can Do

### Ask Questions

```
"What's blocked right now?"
"Show me this week's costs"
"What is the CTO working on?"
"Are there any pending approvals?"
```

### Give Instructions

```
"Start a meeting with the CTO and Designer"
"Create a new task for the marketing team"
"Pause the Developer agent"
"Update the company goal"
```

### Review and Approve

```
"Show me pending approvals"
"Approve the budget request"
"What's the status of the hiring proposal?"
```

### Get Reports

```
"Give me a summary of this week's activity"
"What did the team accomplish today?"
"Show me the cost breakdown by agent"
```

## How It Works

The Secretary agent:

1. **Receives your message** through the chat interface
2. **Interprets your intent** using natural language understanding
3. **Takes action** by calling the appropriate APIs
4. **Responds** with the result or asks for clarification

### Confirmation for Actions

Important actions always require your confirmation:

```
You: "Approve the budget request"
Secretary: "This will increase the marketing budget by $200/month.
           The CMO requested this for additional ad spend.
           Approve?"
You: "Yes"
Secretary: "Budget approved. The CMO has been notified."
```

## Secretary vs Other Agents

The Secretary is special:

| Capability | Secretary | Other Agents |
|------------|-----------|--------------|
| Chat with you directly | Yes | No (via meetings only) |
| Access all company data | Yes | Role-limited |
| Execute actions on your behalf | With confirmation | Within their role |
| Initiate cross-agent coordination | Yes | No |

## Best Practices

### Be Specific

Vague requests may need clarification:
- Bad: "Do something about the tasks"
- Good: "Reassign task #42 to the Developer agent"

### Use Natural Language

You don't need to learn commands:
- "What's the status of the API project?"
- "Show me all tasks blocked for more than 2 days"
- "How much did we spend on AI this month?"

### Trust but Verify

The secretary will show you what it's about to do before doing it. Review confirmations carefully, especially for:
- Budget changes
- Hiring decisions
- Strategy changes
- Agent terminations

### Use Shortcuts

Common actions have shortcuts:
- "approve" - Quick approve pending items
- "status" - Get company status overview
- "costs" - Quick cost report

## Example Conversations

### Morning Check-in

```
You: "Good morning. What's happening today?"

Secretary: "Good morning! Here's your daily briefing:

**Active Tasks**: 12 tasks in progress
- Developer: Working on API authentication
- Designer: Finalizing dashboard mockups
- Marketing: Running social campaign

**Pending Approvals**: 2 items need your attention
- CMO budget increase request ($150/mo)
- New engineer hiring proposal

**Alerts**:
- Task #38 has been blocked for 48 hours

Would you like me to start a meeting to discuss the blocked task?"
```

### Quick Decision

```
You: "Should I approve the budget request?"

Secretary: "The CMO is requesting $150/month additional budget
for LinkedIn advertising. Current marketing spend is $500/month
(50% of budget used). The goal is to increase leads by 20%.

Similar requests in the past resulted in:
- March: +18% leads (approved $100)
- January: +22% leads (approved $200)

Recommendation: Approve. The ROI has been consistent."

You: "Approve it"

Secretary: "Done. CMO notified and budget updated."
```

## Limitations

The Secretary cannot:
- Make decisions without your approval
- Access data from other companies (multi-company isolation)
- Override governance rules
- Execute actions that require Board approval directly

## Configuration

The Secretary agent can be configured like any other agent:

- **Model**: Typically uses a high-quality model for better understanding
- **Heartbeat**: Runs frequently to respond quickly
- **Budget**: Allocated from company overhead

Configure the Secretary in the Agents page like any other agent.
