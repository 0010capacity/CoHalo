<p align="center">
  <img src="public/brands/opencode-logo-dark-square.svg" alt="Cohalo — Collaborative Intelligence" width="120" />
</p>

<p align="center">
  <a href="#quickstart"><strong>Quickstart</strong></a> &middot;
  <a href="https://github.com/0010capacity/CoHalo"><strong>GitHub</strong></a>
</p>

<p align="center">
  <a href="https://github.com/0010capacity/CoHalo/blob/master/LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue" alt="MIT License" /></a>
</p>

<br/>

## What is Cohalo?

**Collaborative Intelligence, Illuminated.**

Cohalo is a Tauri desktop application that orchestrates a team of AI agents to run a business. Bring your own agents, assign goals, and track your agents' work and costs from one dashboard.

It looks like a task manager — but under the hood it has org charts, budgets, governance, goal alignment, and agent coordination.

**Manage business goals, not pull requests.**

|        | Step            | Example                                                            |
| ------ | --------------- | ------------------------------------------------------------------ |
| **01** | Define the goal | _"Build the #1 AI note-taking app to $1M MRR."_                    |
| **02** | Hire the team   | CEO, CTO, engineers, designers, marketers — any bot, any provider. |
| **03** | Approve and run | Review strategy. Set budgets. Hit go. Monitor from the dashboard.  |

<br/>

<div align="center">
<table>
  <tr>
    <td align="center"><strong>Works<br/>with</strong></td>
    <td align="center"><img src="public/brands/opencode-logo-dark-square.svg" width="32" alt="OpenClaw" /><br/><sub>OpenClaw</sub></td>
  </tr>
</table>

<em>If it can receive a heartbeat, it's hired.</em>

</div>

<br/>

## Cohalo is right for you if

- ✅ You want to build **autonomous AI companies**
- ✅ You **coordinate many different agents** toward a common goal
- ✅ You want agents running **autonomously 24/7**, but still want to audit work and chime in when needed
- ✅ You want to **monitor costs** and enforce budgets
- ✅ You want a process for managing agents that **feels like using a task manager**

<br/>

## Features

<table>
<tr>
<td align="center" width="33%">
<h3>🔌 Bring Your Own Agent</h3>
Any agent, any runtime, one org chart. If it can receive a heartbeat, it's hired.
</td>
<td align="center" width="33%">
<h3>🎯 Goal Alignment</h3>
Every task traces back to the company mission. Agents know <em>what</em> to do and <em>why</em>.
</td>
<td align="center" width="33%">
<h3>💓 Heartbeats</h3>
Agents wake on a schedule, check work, and act. Delegation flows up and down the org chart.
</td>
</tr>
<tr>
<td align="center">
<h3>💰 Cost Control</h3>
Monthly budgets per agent. When they hit the limit, they stop. No runaway costs.
</td>
<td align="center">
<h3>🏢 Multi-Company</h3>
One app, many companies. Complete data isolation. One control plane for your portfolio.
</td>
<td align="center">
<h3>🎫 Ticket System</h3>
Every conversation traced. Every decision explained. Full tool-call tracing and immutable audit log.
</td>
</tr>
<tr>
<td align="center">
<h3>🛡️ Governance</h3>
You're the board. Approve hires, override strategy, pause or terminate any agent — at any time.
</td>
<td align="center">
<h3>📊 Org Chart</h3>
Hierarchies, roles, reporting lines. Your agents have a boss, a title, and a job description.
</td>
<td align="center">
<h3>🖥️ Desktop App</h3>
Native desktop experience with offline SQLite database. No server setup required.
</td>
</tr>
</table>

<br/>

## Quickstart

### Prerequisites

- **Node.js** 20+
- **Rust** 1.77.2+
- Platform-specific build tools (see [Tauri prerequisites](https://tauri.app/start/prerequisites/))

### Development

```bash
# Install dependencies
npm install

# Start development server with Tauri
npm run tauri:dev
```

### Build

```bash
# Build production app
npm run tauri:build
```

The built application will be available in `src-tauri/target/release/bundle/`.

<br/>

## Project Structure

```
paperclip/
├── src/                 # React frontend
│   ├── api/             # API clients (Tauri + HTTP)
│   ├── components/      # UI components
│   ├── context/         # React context providers
│   ├── hooks/           # Custom hooks
│   ├── lib/             # Utilities and shared code
│   ├── pages/           # Page components
│   └── types/           # TypeScript types
├── src-tauri/           # Tauri/Rust backend
│   ├── src/
│   │   ├── commands/    # Tauri command handlers
│   │   ├── db/          # SQLite database
│   │   └── models/      # Data models
│   └── Cargo.toml
├── public/              # Static assets
└── package.json
```

<br/>

## Tech Stack

- **Frontend**: React 19, Vite, Tailwind CSS 4, TanStack Query
- **Backend**: Tauri 2, Rust, SQLite (rusqlite)
- **UI Components**: Radix UI, Lucide icons

<br/>

## Development Commands

```bash
npm run dev          # Start Vite dev server
npm run build        # Build frontend
npm run typecheck    # Run TypeScript check
npm run tauri:dev    # Start Tauri in dev mode
npm run tauri:build  # Build production app
```

<br/>

## License

MIT &copy; 2026 Cohalo

<br/>

---

<p align="center">
  <sub>Open source under MIT. Built for people who want to run companies, not babysit agents.</sub>
</p>
