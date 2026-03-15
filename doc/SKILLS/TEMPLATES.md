# Skill Templates

스킬을 쉽게 만들 수 있는 템플릿 모음.

---

## Basic Skill Template

```markdown
---
name: my-skill
description: Brief description of what this skill does. Include "use when" triggers for routing.
category: other
emoji: 🔧
homepage: https://example.com
requiresBins: []
requiresEnv: []
install: []
---

# My Skill

Detailed instructions for the agent to follow when using this skill.

## Quick Reference

| Action | Command |
|--------|---------|
| Do X | `my-cli x` |
| Do Y | `my-cli y` |

## Examples

### Example 1: Basic Usage

```bash
my-cli do-something --option value
```

### Example 2: Advanced Usage

```bash
my-cli advanced --config ./config.json
```

## Notes

- Important considerations
- Common pitfalls to avoid
```

---

## CLI Tool Skill Template

API 키나 CLI 도구가 필요한 스킬용 템플릿.

```markdown
---
name: my-cli-skill
description: Interact with MyService using the my-cli tool. Use when the user wants to do X, Y, or Z with MyService.
category: productivity
emoji: ⚡
homepage: https://myservice.com/docs
requiresBins:
  - my-cli
requiresEnv:
  - MYSERVICE_API_KEY
install:
  - id: brew
    kind: brew
    formula: my-cli
    bins:
      - my-cli
    label: Install my-cli (brew)
  - id: npm
    kind: npm
    package: my-cli
    bins:
      - my-cli
    label: Install my-cli (npm)
---

# My CLI Skill

Interact with MyService using the `my-cli` command-line tool.

## Prerequisites

1. Install the CLI: `brew install my-cli` or `npm install -g my-cli`
2. Set your API key: `export MYSERVICE_API_KEY=your-key`
3. Verify installation: `my-cli --version`

## Quick Reference

| Action | Command |
|--------|---------|
| List items | `my-cli list` |
| Get item | `my-cli get <id>` |
| Create item | `my-cli create --name "..."` |
| Update item | `my-cli update <id> --name "..."` |
| Delete item | `my-cli delete <id>` |

## Common Workflows

### List and Filter

```bash
# List all items
my-cli list

# Filter by status
my-cli list --filter "status=active"

# Output as JSON
my-cli list --format json
```

### Create New Item

```bash
my-cli create \
  --name "My Item" \
  --description "Item description" \
  --tags "tag1,tag2"
```

## Error Handling

- `401 Unauthorized`: Check your MYSERVICE_API_KEY
- `404 Not Found`: Verify the item ID exists
- `429 Rate Limited`: Wait and retry with exponential backoff

## Security Notes

- Never log or print the API key
- Use environment variables, not hardcoded values
- Rotate keys periodically
```

---

## API Integration Skill Template

REST API 직접 호출이 필요한 스킬용 템플릿.

```markdown
---
name: my-api-skill
description: Interact with MyAPI service. Use when the user wants to manage resources via MyAPI.
category: automation
emoji: 🌐
homepage: https://api.example.com/docs
requiresBins: []
requiresEnv:
  - MYAPI_BASE_URL
  - MYAPI_TOKEN
---

# My API Skill

Direct REST API integration with MyAPI service.

## Authentication

All requests require Bearer token authentication:

```bash
curl -H "Authorization: Bearer $MYAPI_TOKEN" \
     -H "Content-Type: application/json" \
     "$MYAPI_BASE_URL/endpoint"
```

## Endpoints

### GET /resources

List all resources.

```bash
curl -X GET \
  -H "Authorization: Bearer $MYAPI_TOKEN" \
  "$MYAPI_BASE_URL/resources"
```

Response:
```json
{
  "data": [
    { "id": "1", "name": "Resource 1" }
  ]
}
```

### POST /resources

Create a new resource.

```bash
curl -X POST \
  -H "Authorization: Bearer $MYAPI_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"name": "New Resource"}' \
  "$MYAPI_BASE_URL/resources"
```

### GET /resources/:id

Get a specific resource.

```bash
curl -X GET \
  -H "Authorization: Bearer $MYAPI_TOKEN" \
  "$MYAPI_BASE_URL/resources/123"
```

### PATCH /resources/:id

Update a resource.

```bash
curl -X PATCH \
  -H "Authorization: Bearer $MYAPI_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"name": "Updated Name"}' \
  "$MYAPI_BASE_URL/resources/123"
```

### DELETE /resources/:id

Delete a resource.

```bash
curl -X DELETE \
  -H "Authorization: Bearer $MYAPI_TOKEN" \
  "$MYAPI_BASE_URL/resources/123"
```

## Error Codes

| Code | Meaning | Action |
|------|---------|--------|
| 400 | Bad Request | Check request body format |
| 401 | Unauthorized | Verify token is valid |
| 403 | Forbidden | Check permissions |
| 404 | Not Found | Verify resource ID |
| 429 | Rate Limited | Wait and retry |
| 500 | Server Error | Retry with backoff |
```

---

## Social Media Skill Template

소셜 미디어 플랫폼 연동용 템플릿.

```markdown
---
name: social-platform
description: Post, reply, and interact on SocialPlatform. Use when the user wants to post content, reply to posts, or manage their social presence.
category: social
emoji: 📱
homepage: https://developer.socialplatform.com
requiresBins:
  - social-cli
requiresEnv:
  - SOCIAL_PLATFORM_TOKEN
---

# Social Platform Skill

Interact with SocialPlatform using the social-cli tool.

## Quick Reference

| Action | Command |
|--------|---------|
| Post | `social-cli post "Hello world!"` |
| Reply | `social-cli reply <post-id> "Reply text"` |
| Delete | `social-cli delete <post-id>` |
| Search | `social-cli search "query" -n 10` |
| Timeline | `social-cli timeline -n 20` |

## Posting

### Simple Post

```bash
social-cli post "Hello, world!"
```

### Post with Media

```bash
# Upload media first
social-cli media upload photo.jpg
# Note the media_id from response

# Post with media
social-cli post "Check this out!" --media-id <media-id>
```

### Reply to Post

```bash
social-cli reply 1234567890 "Great point!"
```

### Quote Post

```bash
social-cli quote 1234567890 "My thoughts on this..."
```

## Reading

### Get Single Post

```bash
social-cli read 1234567890
```

### Search Posts

```bash
social-cli search "golang" -n 10
social-cli search "from:user" -n 20
social-cli search "#hashtag lang:en" -n 15
```

## Engagement

```bash
# Like
social-cli like 1234567890

# Unlike
social-cli unlike 1234567890

# Repost
social-cli repost 1234567890
```

## Best Practices

- Check rate limits before bulk operations
- Use media upload for images/videos
- Preview posts before publishing when possible
```

---

## Category Guidelines

스킬 카테고리 선택 가이드:

| Category | Use When |
|----------|----------|
| `social` | Social media platforms (Twitter, LinkedIn, etc.) |
| `productivity` | Productivity tools (Notion, Obsidian, calendars) |
| `communication` | Messaging, email, team chat (Slack, Discord) |
| `development` | Dev tools, version control, CI/CD |
| `media` | Image/video/audio processing |
| `automation` | Workflows, scheduling, automation |
| `data` | Databases, analytics, reporting |
| `assistant` | AI assistant features, memory, learning |
| `system` | OS utilities, device control |
| `other` | Doesn't fit other categories |
