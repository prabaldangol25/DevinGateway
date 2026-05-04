# Devin Gateway

A personal AI gateway powered by **Devin CLI** — inspired by [OpenClaw](https://github.com/openclaw/openclaw).

Run Devin on your own machine and reach it from **any channel you already use**: Telegram, Discord, a file-based inbox, or on a cron schedule. No admin privileges required.

---

## What it does

| Feature | Details |
|---|---|
| **Multi-channel** | Telegram bot, Discord bot, file inbox/outbox |
| **Conversation memory** | Per-thread JSON history, persists across restarts |
| **Scheduler** | Replaces `devin-daily.ps1` — run prompts on a cron |
| **Queuing** | Concurrent conversations; each thread is serialized |
| **Graceful shutdown** | Ctrl+C or Task Scheduler stop cleans up properly |
| **No admin** | Runs as a regular user; auto-starts via Task Scheduler user task |

---

## Prerequisites

- **Devin CLI** installed and authenticated (`devin --version`)
- **Node.js >= 18** (`node --version`) — you already have v20
- Nothing else needs to be installed globally

---

## Quick start

### 1. Install dependencies

```powershell
cd C:\Users\pdangol\devin-gateway
npm install
```

### 2. Create your config

```powershell
Copy-Item config.example.json config.json
```

Edit `config.json` — at minimum the `channels.fileInbox` section is pre-configured and works out of the box.

### 3. Start the gateway

**Foreground (see logs in real time):**
```powershell
.\scripts\start.ps1 -Foreground
```

**Background (hidden window, logs to `logs\`):**
```powershell
.\scripts\start.ps1
```

**Stop it:**
```powershell
.\scripts\stop.ps1
```

**Check status and recent logs:**
```powershell
.\scripts\status.ps1
```

---

## Auto-start at login (no admin needed)

Register a user-level Task Scheduler task that starts the gateway every time you log in:

```powershell
.\scripts\install-task.ps1
```

To start it immediately without logging off:
```powershell
Start-ScheduledTask -TaskName "DevinGateway" -TaskPath "\DevinPersonal\"
```

To remove:
```powershell
Unregister-ScheduledTask -TaskName "DevinGateway" -Confirm:$false
```

---

## Channels

### File Inbox (default — no setup needed)

Drop a `.txt` file into `C:\Users\pdangol\inbox\` and the result appears in `C:\Users\pdangol\outbox\` as `<name>-result.txt`. The original is archived in `C:\Users\pdangol\processed\`.

This extends your existing workflow from `file-watcher.ps1`.

**Example:**
```
echo "Summarize C:\Users\pdangol\solana-course\COURSE-PLAN.md in 5 bullets" > C:\Users\pdangol\inbox\summarize.txt
# Wait a moment…
cat C:\Users\pdangol\outbox\summarize-result.txt
```

---

### Telegram

1. Open Telegram → search `@BotFather` → `/newbot` → follow prompts → copy the HTTP API token.
2. Find your numeric user ID: search `@userinfobot` on Telegram → `/start` → note the `Id:` field.
3. Edit `config.json`:
   ```json
   "telegram": {
       "enabled": true,
       "token": "1234567890:ABCDefgh...",
       "allowedUsers": [123456789]
   }
   ```
4. Restart the gateway.

**Bot commands:**
- `/start` — greeting
- `/help` — usage
- `/clear` — wipe conversation memory for this chat
- _(anything else)_ — forwarded to Devin

Long responses are automatically split to respect Telegram's 4096-char limit.

---

### Discord

1. Go to [Discord Developer Portal](https://discord.com/developers/applications) → **New Application** → **Bot** → copy token.
2. Under **Privileged Gateway Intents**, enable **Message Content Intent**.
3. Under **OAuth2 → URL Generator**, select scopes `bot` + permissions `Send Messages`, `Read Message History`, then use the generated URL to invite the bot to your server.
4. Edit `config.json`:
   ```json
   "discord": {
       "enabled": true,
       "token": "YOUR_DISCORD_BOT_TOKEN",
       "prefix": "!devin",
       "allowedUsers": ["YOUR_DISCORD_USER_ID"]
   }
   ```
5. Restart the gateway.

**Usage:**
- In a server channel: `!devin what is the weather in Seattle?`
- In a DM: just type normally (no prefix needed)
- `clear` — wipe conversation memory for this channel/DM

---

## Scheduler

Replaces and extends `devin-daily.ps1`. Jobs run on a cron schedule using the system timezone.

```json
"scheduler": {
    "jobs": [
        {
            "name": "Morning Briefing",
            "schedule": "0 8 * * 1-5",
            "promptFile": "C:\\Users\\pdangol\\prompts\\morning-briefing.txt",
            "outputFile": "C:\\Users\\pdangol\\devin-logs\\morning-briefing.md"
        },
        {
            "name": "Hourly inbox check",
            "schedule": "*/30 * * * *",
            "promptFile": "C:\\Users\\pdangol\\prompts\\inbox-check.txt"
        }
    ]
}
```

**Cron cheat-sheet:**

| Expression | Meaning |
|---|---|
| `0 8 * * 1-5` | Weekdays at 8:00 AM |
| `*/30 * * * *` | Every 30 minutes |
| `0 9 * * *` | Daily at 9:00 AM |
| `0 0 * * 0` | Sundays at midnight |

---

## Memory

Each conversation has its own JSON file in `devin-gateway/memory/`. The last 20 messages are kept and included as context with every new message to the same thread.

Conversation IDs follow this pattern:
- `telegram:<chatId>`
- `discord:dm:<userId>` or `discord:<channelId>`
- `file:<basename>` (file inbox — one per filename)
- `scheduler:<job-name>`

To clear a conversation manually:
```js
// In Node REPL:
const Memory = require('./src/memory');
new Memory('./memory').clear('telegram:123456789');
```

Or just delete the file from `devin-gateway/memory/`.

---

## Adding skills

Skills are Markdown files that give Devin extra context. The built-in `gateway-assistant` skill (in `skills/gateway-assistant/SKILL.md`) describes the gateway environment.

To add a new skill, create `skills/<name>/SKILL.md` following the [Devin skills format](https://docs.devin.ai/skills) and reference it in your prompts or system prompt.

---

## Architecture

```
gateway.js              entry point — wires everything together
src/
  core.js               Gateway class — routes messages, holds memory + runner
  devin-runner.js       spawns `devin -p --prompt-file` and captures output
  memory.js             per-conversation JSON history
  queue.js              per-key sequential queue (no parallel Devin calls/thread)
  logger.js             timestamped console logger
  scheduler.js          node-cron wrapper
  channels/
    file-inbox.js       chokidar watcher on inbox/
    telegram.js         node-telegram-bot-api long-polling
    discord.js          discord.js gateway client
scripts/
  start.ps1             start in background
  stop.ps1              stop
  status.ps1            show PID + recent logs
  install-task.ps1      register at-logon Task Scheduler task (no admin)
skills/
  gateway-assistant/    Devin skill for gateway-aware context
memory/                 conversation history (git-ignored)
logs/                   gateway logs (git-ignored)
```

---

## vs. OpenClaw

| OpenClaw | Devin Gateway |
|---|---|
| TypeScript gateway with full channel SDK | Node.js gateway wrapping Devin CLI |
| 25+ messaging channels built-in | Telegram, Discord, file inbox (extensible) |
| Native LLM provider support | Uses Devin CLI (handles model routing) |
| Plugin/extension system | Devin skills system + this JS codebase |
| Docker, VPS, Nix support | Runs locally as a user process on Windows |
| Requires npm/pnpm install + onboard wizard | `npm install`, copy config, done |

---

## Troubleshooting

**"config.json not found"** — copy `config.example.json` to `config.json` first.

**Telegram bot not responding** — verify the token is correct; check `logs/` for errors.

**"Devin exited with code 1"** — run `devin auth` to make sure Devin is authenticated.

**High CPU / memory** — Devin processes are spawned per message and exit when done; the gateway itself is very lightweight.

**Vulnerabilities in `npm audit`** — the issues are in `node-telegram-bot-api`'s transitive `request` dependency (deprecated but not exploitable in this local use-case). Upgrade path is to migrate to `telegraf` when needed.
