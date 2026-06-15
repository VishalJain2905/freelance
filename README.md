# Freelance Agent 🤖

An AI-powered agent that automatically finds freelance dev projects and writes personalized pitches for you — on Upwork, Fiverr, LinkedIn, Telegram, and via cold email.

## What It Does

1. **Scans** Upwork (RSS), Fiverr (Playwright scraper), LinkedIn (Playwright scraper), and Telegram channels every N minutes
2. **Filters** jobs by age, minimum budget, and relevance
3. **Generates** tailored AI pitches using GPT-4o — tuned per platform's style
4. **Saves drafts** to `/pitches` folder for your review
5. **Notifies you** on Telegram with a preview of every pitch
6. **Auto-sends** if you set `AUTO_SEND_PITCHES=true` (off by default for safety)

---

## Quick Start

### 1. Install Dependencies

```bash
cd freelance-agent
npm install
npx playwright install chromium   # for Fiverr & LinkedIn scraping
```

### 2. Configure Environment

```bash
cp .env.example .env
nano .env   # fill in your keys
```

**Required:**
- `OPENAI_API_KEY` — for pitch generation

**Optional but recommended:**
- `TELEGRAM_BOT_TOKEN` + `TELEGRAM_MY_CHAT_ID` — to receive pitch notifications
- `LINKEDIN_EMAIL` + `LINKEDIN_PASSWORD` — for LinkedIn job scanning
- `FIVERR_USERNAME` + `FIVERR_PASSWORD` — for Fiverr brief scanning
- `SMTP_USER` + `SMTP_PASS` — for cold email outreach

### 3. Verify Setup

```bash
node utils/setup.js
```

### 4. Run the Agent

```bash
npm start          # production
npm run dev        # auto-restart on file changes
```

---

## Key Settings (`.env`)

| Variable | Default | Description |
|---|---|---|
| `SCAN_INTERVAL_MINUTES` | `30` | How often to scan all platforms |
| `MAX_PITCHES_PER_HOUR` | `5` | Rate limit for pitches sent |
| `MIN_BUDGET_USD` | `100` | Skip jobs below this budget |
| `MAX_JOB_AGE_HOURS` | `6` | Skip jobs older than N hours |
| `AUTO_SEND_PITCHES` | `false` | Set to `true` to auto-apply (use carefully!) |
| `OPENAI_MODEL` | `gpt-4o` | GPT model to use |

---

## Folder Structure

```
freelance-agent/
├── index.js                  ← entry point
├── agents/
│   ├── orchestrator.js       ← main control loop
│   ├── pitch-agent.js        ← AI pitch generator (GPT-4o)
│   └── scraper-agent.js      ← aggregates all platforms
├── platforms/
│   ├── upwork.js             ← RSS feed parser
│   ├── fiverr.js             ← Playwright scraper
│   ├── linkedin.js           ← Playwright scraper
│   ├── telegram.js           ← real-time channel monitor
│   └── emailOutreach.js      ← cold email sender
├── config/
│   ├── profile.js            ← YOUR skills, bio, portfolio
│   └── leads.json            ← email outreach targets
├── utils/
│   ├── logger.js             ← winston logger
│   ├── jobStore.js           ← dedup & pitch tracking
│   ├── rateLimiter.js        ← per-hour rate limiting
│   └── setup.js              ← env verification
├── pitches/                  ← auto-saved pitch drafts (JSON)
├── logs/                     ← agent.log, pitches.log
└── .env                      ← your secrets (never commit!)
```

---

## Customizing Your Profile

Edit `config/profile.js` to update:
- Your name, bio, skills, experience
- Portfolio project examples
- Hourly rate
- Preferred project types

The AI uses this to generate highly relevant, personalized pitches.

---

## Platform Notes

### Upwork
Uses the public RSS feed — no API approval needed. Covers multiple skill categories.
To apply, the agent opens the job link; Upwork API approval needed for auto-apply.

### Fiverr
Logs into your account and reads Buyer Briefs. Works headless by default.

### LinkedIn
Logs into your account and scans contract/remote job postings.

### Telegram
Your bot monitors channels you specify in `TELEGRAM_MONITOR_CHATS`.
Add your bot to those channels as an admin to receive messages.
The agent then DMs you on Telegram with each detected job + pitch.

### OGUsers / Other Telegram Channels
Add `@OGUsers` or any channel username to `TELEGRAM_MONITOR_CHATS` (comma-separated).
The bot filters messages that look like project requests based on keywords.

### Cold Email
Add leads to `config/leads.json` and the agent will generate + send personalized emails.

---

## Safety

- `AUTO_SEND_PITCHES=false` by default — review drafts in `/pitches` folder first
- Rate limited to `MAX_PITCHES_PER_HOUR` to avoid platform bans
- Job deduplication prevents sending the same pitch twice
- Random delays between actions to appear human-like

---

## Tech Stack

- **Node.js** (ES Modules)
- **OpenAI GPT-4o** — pitch writing
- **Playwright** — Fiverr & LinkedIn scraping
- **node-telegram-bot-api** — Telegram monitoring
- **node-cron** — scheduling
- **nodemailer** — email outreach
- **winston** — logging
# freelance
