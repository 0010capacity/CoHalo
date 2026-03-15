# Paperclip 2.0 Visual Assets Brief

> Design brief for creating marketing visuals for the Paperclip 2.0 launch.

## Brand Guidelines

### Colors
- **Primary Blue**: `#2563EB` (buttons, links, primary CTAs)
- **Light Blue**: `#3B82F6` (hover states, accents)
- **Dark Blue**: `#1D4ED8` (headers, emphasis)
- **Background**: White or light gray `#F9FAFB`
- **Text**: Dark gray `#111827` (primary), `#6B7280` (secondary)

### Typography
- **Headlines**: Inter Bold, system-ui sans-serif
- **Body**: Inter Regular, system-ui sans-serif
- **Code**: JetBrains Mono or system monospace

### Logo
- Paperclip logo (check `/doc/assets/` for existing files)
- Use full logo with wordmark for hero images
- Icon only for small formats

---

## Required Assets

### 1. Meeting UI Screenshot

**Purpose**: Show the Meeting feature in action

**Requirements**:
- 1280x720px minimum
- Show 3-4 agents in a meeting conversation
- Include realistic agent names (CEO, CTO, Designer)
- Show meeting title, type badge, and status
- Include user message to show participation

**Mockup Content**:
```
Meeting: "Q2 Product Roadmap Discussion"
Type: Sync | Status: In Progress

CTO: From a technical standpoint, I recommend we prioritize
the API refactoring before adding new features. The current
architecture won't scale past 10k users.

Designer: I agree, but we should also consider the UX debt.
The onboarding flow has a 40% drop-off rate.

CEO: Good points. Let's propose a two-track approach...
```

---

### 2. Secretary Chat Screenshot

**Purpose**: Demonstrate the natural chat interface

**Requirements**:
- 1280x720px minimum
- Show chat conversation with secretary
- Include user question and secretary response
- Show action confirmation prompt

**Mockup Content**:
```
User: What's blocked right now?

Secretary: I found 2 blocked items:

1. Task #42 - API Authentication
   Blocked by: Waiting for design review
   Blocked for: 48 hours

2. Task #38 - Dashboard Redesign
   Blocked by: Budget approval pending
   Blocked for: 24 hours

Would you like me to start a meeting to discuss these blockers?
```

---

### 3. Advisory Feed Screenshot

**Purpose**: Show the proactive insights feature

**Requirements**:
- 1280x720px minimum
- Show 3-4 advisory cards
- Include different urgency levels (color-coded)
- Show advisory types and brief descriptions

**Mockup Content**:
```
🔴 Critical
Cost Alert: API spending 25% above monthly projection
Source: CFO | 2 hours ago

🟡 High
Blocker: Task #42 waiting 48+ hours for design review
Source: Developer Agent | 4 hours ago

🟢 Medium
Opportunity: Switch to reserved instances, save $200/mo
Source: CTO | Yesterday

🔵 Low
Progress: Authentication feature 80% complete
Source: Developer Agent | 3 hours ago
```

---

### 4. Hero Image (Social/OG)

**Purpose**: Main hero for social sharing and landing page

**Requirements**:
- 1200x630px (Open Graph)
- 1920x1080px (Landing page hero)
- Include tagline prominently
- Show abstract representation of AI collaboration
- Clean, modern aesthetic

**Content**:
- Tagline: "Your AI agents don't just work. They collaborate."
- Visual: Abstract connected nodes or stylized chat bubbles
- Product name: "Paperclip 2.0"
- Subtle feature icons (meetings, chat, insights)

---

### 5. Before/After Comparison

**Purpose**: Show the transformation

**Requirements**:
- 1200x800px
- Split screen design
- Clear "Before" and "After" labels
- Visual contrast between chaos and order

**Before Side**:
- Scattered terminal windows
- Multiple tabs
- Confused user icon
- "20 agent terminals. No coordination."

**After Side**:
- Clean dashboard
- Organized agent list
- Happy user icon
- "One dashboard. Proactive agents."

---

### 6. Feature Icon Set

**Purpose**: Icons for website, docs, and marketing

**Requirements**:
- 64x64px each (SVG preferred)
- Consistent style
- Single color (works in blue or white)
- Clear at small sizes

**Icons Needed**:
1. **Meetings**: Speech bubbles or video icon
2. **Chat**: Chat bubble with robot/agent
3. **Advisory/Insights**: Lightbulb or bell
4. **Governance**: Shield or checkmark
5. **Org Chart**: Hierarchy/tree structure
6. **Budget**: Dollar sign or chart

---

## Video Thumbnails

### 30-Second Overview Thumbnail
- 1280x720px
- Bold text: "Paperclip 2.0"
- Subtitle: "Agents that collaborate"
- Product screenshot or abstract visual

### Feature Demo Thumbnails
- 1280x720px each
- Clear feature name
- Brief benefit statement
- Consistent template across all demos

---

## Email Header Image

**Purpose**: Launch email header

**Requirements**:
- 600x200px
- Include 2.0 branding
- Tagline or key benefit
- Subtle animation (if GIF)

---

## Additional Assets (Nice to Have)

### Infographic: "The Autonomous Company"
- Visual showing the full org structure
- Agent roles and responsibilities
- Data flow between agents
- Governance checkpoints

### Animated GIF: Meeting Demo
- 10-15 second loop
- Show message appearing in meeting
- Agent avatars with typing indicators
- Smooth, professional motion

### Social Cards (Twitter/X)
- 1200x675px each
- 3-4 cards highlighting different features
- Consistent template, different content
- Include product name and tagline

---

## File Format Requirements

| Asset Type | Formats Needed |
|------------|---------------|
| Screenshots | PNG (retina @2x), WebP |
| Hero images | PNG, JPG, WebP |
| Icons | SVG, PNG @1x/@2x |
| Videos | MP4 (H.264), WebM |
| GIFs | GIF, MP4 (for web) |

---

## Delivery Checklist

- [ ] Meeting UI screenshot (PNG, WebP)
- [ ] Secretary chat screenshot (PNG, WebP)
- [ ] Advisory feed screenshot (PNG, WebP)
- [ ] Hero image - OG size (PNG, JPG)
- [ ] Hero image - Landing size (PNG, JPG)
- [ ] Before/After comparison (PNG, JPG)
- [ ] Feature icons - 6 icons (SVG, PNG)
- [ ] Video thumbnails - 4 thumbnails (PNG, JPG)
- [ ] Email header (PNG, JPG)

---

## Notes for Designer

1. **Authenticity over polish**: Screenshots should look real, not mockups. Use actual UI if possible.

2. **Diversity in agent names**: Use varied, professional agent names that reflect a real team.

3. **Consistent with existing brand**: Check existing assets in `/doc/assets/` for reference.

4. **Mobile consideration**: Some assets may need mobile variants for responsive design.

5. **Dark mode**: Consider creating dark mode variants of key assets.

6. **Localization**: Leave space for text translation in layouts.
