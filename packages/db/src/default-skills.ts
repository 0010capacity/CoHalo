/**
 * Default skills bundled with Paperclip
 * Based on OpenClaw bundled skills + ClawHub popular skills
 */

export interface DefaultSkill {
  name: string;
  displayName: string;
  description: string;
  category: string;
  emoji?: string;
  homepage?: string;
  requiresBins: string[];
  requiresEnv: string[];
  install?: Array<{
    id: string;
    kind: "brew" | "npm" | "go" | "uv" | "download";
    formula?: string;
    package?: string;
    module?: string;
    url?: string;
    bins: string[];
    label: string;
    os?: ("darwin" | "linux" | "win32")[];
  }>;
  // Path to the skill content file (relative to bundled-skills directory)
  contentPath?: string;
}

export const DEFAULT_SKILLS: DefaultSkill[] = [
  // === SOCIAL MEDIA ===
  {
    name: "xurl",
    displayName: "X (Twitter) API",
    description:
      "Post tweets, reply, quote, search, read posts, manage followers, send DMs, upload media, or interact with any X API v2 endpoint. Use when the user wants to post to X/Twitter.",
    category: "social",
    emoji: "🐦",
    homepage: "https://github.com/xdevplatform/xurl",
    requiresBins: ["xurl"],
    requiresEnv: [],
    install: [
      {
        id: "brew",
        kind: "brew",
        formula: "xdevplatform/tap/xurl",
        bins: ["xurl"],
        label: "Install xurl (brew)",
      },
      {
        id: "npm",
        kind: "npm",
        package: "@xdevplatform/xurl",
        bins: ["xurl"],
        label: "Install xurl (npm)",
      },
    ],
  },
  {
    name: "discord",
    displayName: "Discord",
    description:
      "Interact with Discord servers. Send messages, manage channels, and interact with Discord bots.",
    category: "communication",
    emoji: "💬",
    requiresBins: [],
    requiresEnv: ["DISCORD_TOKEN"],
  },
  {
    name: "slack",
    displayName: "Slack",
    description:
      "Interact with Slack workspaces. Send messages, manage channels, and interact with Slack bots.",
    category: "communication",
    emoji: "💼",
    requiresBins: [],
    requiresEnv: ["SLACK_TOKEN"],
  },

  // === PRODUCTIVITY ===
  {
    name: "gog",
    displayName: "Google Workspace",
    description:
      "Google Workspace CLI for Gmail, Calendar, Drive, Contacts, Sheets, and Docs. Use when interacting with Google services.",
    category: "productivity",
    emoji: "谷歌",
    homepage: "https://github.com/steipete/gog",
    requiresBins: ["gog"],
    requiresEnv: ["GOOGLE_APPLICATION_CREDENTIALS"],
  },
  {
    name: "notion",
    displayName: "Notion",
    description:
      "Notion API for creating and managing pages, databases, and blocks. Use when the user wants to interact with Notion.",
    category: "productivity",
    emoji: "📝",
    homepage: "https://developers.notion.com",
    requiresBins: [],
    requiresEnv: ["NOTION_API_KEY"],
  },
  {
    name: "obsidian",
    displayName: "Obsidian",
    description:
      "Work with Obsidian vaults (plain Markdown notes) and automate via obsidian-cli.",
    category: "productivity",
    emoji: "💎",
    requiresBins: ["obsidian"],
    requiresEnv: [],
  },
  {
    name: "apple-notes",
    displayName: "Apple Notes",
    description: "Interact with Apple Notes on macOS.",
    category: "productivity",
    emoji: "🍎",
    requiresBins: [],
    requiresEnv: [],
  },
  {
    name: "apple-reminders",
    displayName: "Apple Reminders",
    description: "Interact with Apple Reminders on macOS.",
    category: "productivity",
    emoji: "☑️",
    requiresBins: [],
    requiresEnv: [],
  },
  {
    name: "bear-notes",
    displayName: "Bear Notes",
    description: "Interact with Bear Notes app.",
    category: "productivity",
    emoji: "🐻",
    requiresBins: [],
    requiresEnv: [],
  },
  {
    name: "things-mac",
    displayName: "Things 3",
    description: "Interact with Things 3 task manager on macOS.",
    category: "productivity",
    emoji: "✅",
    requiresBins: [],
    requiresEnv: [],
  },
  {
    name: "trello",
    displayName: "Trello",
    description: "Interact with Trello boards, lists, and cards.",
    category: "productivity",
    emoji: "📋",
    requiresBins: [],
    requiresEnv: ["TRELLO_API_KEY", "TRELLO_TOKEN"],
  },
  {
    name: "1password",
    displayName: "1Password",
    description: "Interact with 1Password vaults and items.",
    category: "productivity",
    emoji: "🔐",
    requiresBins: ["op"],
    requiresEnv: [],
  },

  // === DEVELOPMENT ===
  {
    name: "github",
    displayName: "GitHub",
    description:
      "Interact with GitHub using the `gh` CLI. Use `gh issue`, `gh pr`, `gh run`, and `gh api` for issues, PRs, CI runs, and advanced queries.",
    category: "development",
    emoji: "🐙",
    homepage: "https://cli.github.com",
    requiresBins: ["gh"],
    requiresEnv: ["GITHUB_TOKEN"],
  },
  {
    name: "gh-issues",
    displayName: "GitHub Issues",
    description:
      "Specialized skill for managing GitHub issues - create, update, close, and search issues.",
    category: "development",
    emoji: "🐛",
    requiresBins: ["gh"],
    requiresEnv: ["GITHUB_TOKEN"],
  },
  {
    name: "coding-agent",
    displayName: "Coding Agent",
    description:
      "General coding assistant capabilities - code review, debugging, refactoring, and implementation.",
    category: "development",
    emoji: "💻",
    requiresBins: [],
    requiresEnv: [],
  },
  {
    name: "tmux",
    displayName: "tmux",
    description: "Manage tmux sessions, windows, and panes.",
    category: "development",
    emoji: "🖥️",
    requiresBins: ["tmux"],
    requiresEnv: [],
  },

  // === MEDIA ===
  {
    name: "summarize",
    displayName: "Summarize",
    description:
      "Summarize URLs or files with the summarize CLI (web, PDFs, images, audio, YouTube).",
    category: "media",
    emoji: "📄",
    homepage: "https://github.com/steipete/summarize",
    requiresBins: ["summarize"],
    requiresEnv: [],
  },
  {
    name: "nano-banana-pro",
    displayName: "Nano Banana Pro",
    description:
      "Generate/edit images with Nano Banana Pro (Gemini 3 Pro Image). Use for image create/modify requests including edits.",
    category: "media",
    emoji: "🍌",
    homepage: "https://github.com/steipete/nano-banana-pro",
    requiresBins: [],
    requiresEnv: ["GEMINI_API_KEY"],
  },
  {
    name: "openai-image-gen",
    displayName: "OpenAI Image Generation",
    description: "Generate images using OpenAI's DALL-E models.",
    category: "media",
    emoji: "🎨",
    requiresBins: [],
    requiresEnv: ["OPENAI_API_KEY"],
  },
  {
    name: "nano-pdf",
    displayName: "Nano PDF",
    description: "Edit PDFs with natural-language instructions using the nano-pdf CLI.",
    category: "media",
    emoji: "📑",
    requiresBins: ["nano-pdf"],
    requiresEnv: [],
  },
  {
    name: "video-frames",
    displayName: "Video Frames",
    description: "Extract frames from video files.",
    category: "media",
    emoji: "🎬",
    requiresBins: ["ffmpeg"],
    requiresEnv: [],
  },
  {
    name: "gifgrep",
    displayName: "GIF Search",
    description: "Search and find GIFs for various purposes.",
    category: "media",
    emoji: "🎬",
    requiresBins: [],
    requiresEnv: [],
  },

  // === AUDIO/VOICE ===
  {
    name: "openai-whisper",
    displayName: "Whisper (Local)",
    description: "Local speech-to-text with the Whisper CLI (no API key required).",
    category: "media",
    emoji: "🎤",
    requiresBins: ["whisper"],
    requiresEnv: [],
  },
  {
    name: "openai-whisper-api",
    displayName: "Whisper API",
    description: "Speech-to-text using OpenAI's Whisper API.",
    category: "media",
    emoji: "🎤",
    requiresBins: [],
    requiresEnv: ["OPENAI_API_KEY"],
  },
  {
    name: "sherpa-onnx-tts",
    displayName: "Sherpa ONNX TTS",
    description: "Text-to-speech using Sherpa ONNX (local, no API key).",
    category: "media",
    emoji: "🔊",
    requiresBins: ["sherpa-onnx-tts"],
    requiresEnv: [],
  },
  {
    name: "voice-call",
    displayName: "Voice Call",
    description: "Make and manage voice calls.",
    category: "communication",
    emoji: "📞",
    requiresBins: [],
    requiresEnv: [],
  },

  // === AUTOMATION ===
  {
    name: "blogwatcher",
    displayName: "Blog Watcher",
    description:
      "Monitor blogs and RSS/Atom feeds for updates using the blogwatcher CLI.",
    category: "automation",
    emoji: "📰",
    homepage: "https://github.com/Hyaxia/blogwatcher",
    requiresBins: ["blogwatcher"],
    requiresEnv: [],
    install: [
      {
        id: "go",
        kind: "go",
        module: "github.com/Hyaxia/blogwatcher/cmd/blogwatcher@latest",
        bins: ["blogwatcher"],
        label: "Install blogwatcher (go)",
      },
    ],
  },
  {
    name: "clawhub",
    displayName: "ClawHub",
    description: "Interact with ClawHub skill registry - discover, install, and manage skills.",
    category: "automation",
    emoji: "🦞",
    homepage: "https://clawhub.com",
    requiresBins: [],
    requiresEnv: [],
  },
  {
    name: "skill-creator",
    displayName: "Skill Creator",
    description:
      "Guide for creating effective skills. Use when users want to create a new skill or update an existing one.",
    category: "automation",
    emoji: "🛠️",
    requiresBins: [],
    requiresEnv: [],
  },
  {
    name: "healthcheck",
    displayName: "Health Check",
    description: "Run health checks on various systems and services.",
    category: "automation",
    emoji: "🏥",
    requiresBins: [],
    requiresEnv: [],
  },
  {
    name: "session-logs",
    displayName: "Session Logs",
    description: "Access and manage session logs.",
    category: "automation",
    emoji: "📋",
    requiresBins: [],
    requiresEnv: [],
  },
  {
    name: "auto-updater",
    displayName: "Auto Updater",
    description:
      "Automatically update Clawdbot and all installed skills once daily. Runs via cron, checks for updates, applies them.",
    category: "automation",
    emoji: "🔄",
    requiresBins: [],
    requiresEnv: [],
  },

  // === ASSISTANT/AI ===
  {
    name: "gemini",
    displayName: "Gemini CLI",
    description: "Use Gemini CLI for coding assistance and Google search lookups.",
    category: "assistant",
    emoji: "♊️",
    requiresBins: ["gemini"],
    requiresEnv: ["GEMINI_API_KEY"],
    install: [
      {
        id: "brew",
        kind: "brew",
        formula: "gemini-cli",
        bins: ["gemini"],
        label: "Install Gemini CLI (brew)",
      },
    ],
  },
  {
    name: "peekaboo",
    displayName: "Peekaboo",
    description: "Take screenshots and analyze screen content.",
    category: "assistant",
    emoji: "👁️",
    requiresBins: [],
    requiresEnv: [],
  },
  {
    name: "sag",
    displayName: "Self-Improving Agent",
    description:
      "Captures learnings, errors, and corrections to enable continuous improvement.",
    category: "assistant",
    emoji: "🧠",
    requiresBins: [],
    requiresEnv: [],
  },
  {
    name: "model-usage",
    displayName: "Model Usage",
    description: "Track and report on AI model usage and costs.",
    category: "assistant",
    emoji: "📊",
    requiresBins: [],
    requiresEnv: [],
  },
  {
    name: "design-taste-frontend",
    displayName: "Design Taste Frontend",
    description:
      "Senior UI/UX Engineer. Architect digital interfaces overriding default LLM biases. Enforces metric-based rules, strict component architecture, CSS hardware acceleration, and balanced design engineering.",
    category: "assistant",
    emoji: "🎨",
    requiresBins: [],
    requiresEnv: [],
    contentPath: "design-taste-frontend.md",
  },

  // === SYSTEM ===
  {
    name: "weather",
    displayName: "Weather",
    description: "Get current weather and forecasts (no API key required).",
    category: "system",
    emoji: "🌤️",
    homepage: "https://github.com/steipete/weather-cli",
    requiresBins: ["weather"],
    requiresEnv: [],
  },
  {
    name: "mcporter",
    displayName: "MCP Porter",
    description:
      "Use the mcporter CLI to list, configure, auth, and call MCP servers/tools directly (HTTP or stdio).",
    category: "system",
    emoji: "🔌",
    requiresBins: ["mcporter"],
    requiresEnv: [],
  },
  {
    name: "oracle",
    displayName: "Oracle DB",
    description: "Interact with Oracle databases.",
    category: "system",
    emoji: "🗄️",
    requiresBins: [],
    requiresEnv: ["ORACLE_CONNECTION_STRING"],
  },

  // === SMART HOME ===
  {
    name: "sonoscli",
    displayName: "Sonos",
    description: "Control Sonos speakers (discover/status/play/volume/group).",
    category: "system",
    emoji: "🔊",
    requiresBins: ["sonoscli"],
    requiresEnv: [],
  },
  {
    name: "spotify-player",
    displayName: "Spotify",
    description: "Control Spotify playback.",
    category: "system",
    emoji: "🎵",
    requiresBins: [],
    requiresEnv: ["SPOTIFY_ACCESS_TOKEN"],
  },
  {
    name: "openhue",
    displayName: "Philips Hue",
    description: "Control Philips Hue lights.",
    category: "system",
    emoji: "💡",
    requiresBins: [],
    requiresEnv: ["HUE_BRIDGE_IP", "HUE_API_KEY"],
  },

  // === COMMUNICATION ===
  {
    name: "himalaya",
    displayName: "Himalaya Email",
    description: "Email client CLI for managing emails.",
    category: "communication",
    emoji: "📧",
    requiresBins: ["himalaya"],
    requiresEnv: [],
  },
  {
    name: "imsg",
    displayName: "iMessage",
    description: "Interact with iMessage on macOS.",
    category: "communication",
    emoji: "💬",
    requiresBins: [],
    requiresEnv: [],
  },
  {
    name: "bluebubbles",
    displayName: "BlueBubbles",
    description: "Interact with BlueBubbles (iMessage bridge).",
    category: "communication",
    emoji: "💙",
    requiresBins: [],
    requiresEnv: [],
  },
  {
    name: "wacli",
    displayName: "WhatsApp CLI",
    description: "Interact with WhatsApp via CLI.",
    category: "communication",
    emoji: "📱",
    requiresBins: ["wacli"],
    requiresEnv: [],
  },

  // === OTHER ===
  {
    name: "canvas",
    displayName: "Canvas LMS",
    description: "Interact with Canvas Learning Management System.",
    category: "other",
    emoji: "🎓",
    requiresBins: [],
    requiresEnv: ["CANVAS_API_URL", "CANVAS_API_TOKEN"],
  },
  {
    name: "camsnap",
    displayName: "Camera Snap",
    description: "Take camera snapshots.",
    category: "other",
    emoji: "📷",
    requiresBins: [],
    requiresEnv: [],
  },
  {
    name: "blucli",
    displayName: "BluCLI",
    description: "Blue CLI utilities.",
    category: "other",
    emoji: "🔵",
    requiresBins: ["blucli"],
    requiresEnv: [],
  },
  {
    name: "eightctl",
    displayName: "8ctl",
    description: "8ctl utility tool.",
    category: "other",
    emoji: "8️⃣",
    requiresBins: ["eightctl"],
    requiresEnv: [],
  },
  {
    name: "goplaces",
    displayName: "Go Places",
    description: "Location and places utilities.",
    category: "other",
    emoji: "📍",
    requiresBins: [],
    requiresEnv: [],
  },
  {
    name: "ordercli",
    displayName: "Order CLI",
    description: "Order management CLI.",
    category: "other",
    emoji: "📦",
    requiresBins: ["ordercli"],
    requiresEnv: [],
  },
  {
    name: "songsee",
    displayName: "SongSee",
    description: "Music related utilities.",
    category: "other",
    emoji: "🎶",
    requiresBins: [],
    requiresEnv: [],
  },

  // === CLAWHUB POPULAR SKILLS ===
  {
    name: "self-improving-agent",
    displayName: "Self-Improving Agent",
    description:
      "Captures learnings, errors, and corrections to enable continuous improvement. Use when a command or operation fails unexpectedly.",
    category: "assistant",
    emoji: "🧠",
    requiresBins: [],
    requiresEnv: [],
  },
  {
    name: "find-skills",
    displayName: "Find Skills",
    description:
      "Helps users discover and install agent skills when they ask questions like 'how do I do X', 'find a skill for X'.",
    category: "automation",
    emoji: "🔍",
    requiresBins: [],
    requiresEnv: [],
  },
  {
    name: "proactive-agent",
    displayName: "Proactive Agent",
    description:
      "Transform AI agents from task-followers into proactive partners that anticipate needs and continuously improve.",
    category: "assistant",
    emoji: "🚀",
    requiresBins: [],
    requiresEnv: [],
  },
  {
    name: "ontology",
    displayName: "Ontology",
    description:
      "Typed knowledge graph for structured agent memory and composable skills. Use for creating/querying entities.",
    category: "assistant",
    emoji: "🕸️",
    requiresBins: [],
    requiresEnv: [],
  },
  {
    name: "skill-vetter",
    displayName: "Skill Vetter",
    description:
      "Security-first skill vetting for AI agents. Use before installing any skill from ClawHub, GitHub, or other sources.",
    category: "system",
    emoji: "🛡️",
    requiresBins: [],
    requiresEnv: [],
  },
  {
    name: "api-gateway",
    displayName: "API Gateway",
    description:
      "Connect to 100+ APIs (Google Workspace, Microsoft 365, GitHub, Notion, Slack, Airtable, HubSpot, etc.) with managed OAuth.",
    category: "automation",
    emoji: "🌐",
    requiresBins: [],
    requiresEnv: [],
  },
  {
    name: "tavily-search",
    displayName: "Tavily Web Search",
    description:
      "AI-optimized web search via Tavily API. Returns concise, relevant results for AI agents.",
    category: "assistant",
    emoji: "🔍",
    requiresBins: [],
    requiresEnv: ["TAVILY_API_KEY"],
  },
  {
    name: "brave-search",
    displayName: "Brave Search",
    description:
      "Web search and content extraction via Brave Search API. Use for searching documentation, facts, or any web content.",
    category: "assistant",
    emoji: "🦁",
    requiresBins: [],
    requiresEnv: ["BRAVE_API_KEY"],
  },
  {
    name: "agent-browser",
    displayName: "Agent Browser",
    description:
      "A fast Rust-based headless browser automation CLI that enables AI agents to navigate, click, type, and snapshot pages.",
    category: "automation",
    emoji: "🌐",
    requiresBins: ["agent-browser"],
    requiresEnv: [],
  },
  {
    name: "humanizer",
    displayName: "Humanizer",
    description:
      "Remove signs of AI-generated writing from text. Use when editing or reviewing text to make it sound more natural.",
    category: "assistant",
    emoji: "✍️",
    requiresBins: [],
    requiresEnv: [],
  },
  {
    name: "automation-workflows",
    displayName: "Automation Workflows",
    description:
      "Design and implement automation workflows to save time and scale operations. Covers Zapier, Make, n8n.",
    category: "automation",
    emoji: "⚡",
    requiresBins: [],
    requiresEnv: [],
  },
  {
    name: "free-ride",
    displayName: "Free Ride",
    description:
      "Manages free AI models from OpenRouter for OpenClaw. Automatically ranks models by quality, configures fallbacks.",
    category: "assistant",
    emoji: "🆓",
    requiresBins: [],
    requiresEnv: [],
  },
];

/**
 * Get all skill names
 */
export function getDefaultSkillNames(): string[] {
  return DEFAULT_SKILLS.map((s) => s.name);
}

/**
 * Get skill by name
 */
export function getDefaultSkill(name: string): DefaultSkill | undefined {
  return DEFAULT_SKILLS.find((s) => s.name === name);
}
