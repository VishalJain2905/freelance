/**
 * Orchestrator Agent
 *
 * The brain that ties everything together:
 *  1. Scans all platforms for new jobs
 *  2. Generates AI pitches for each job
 *  3. Sends pitches (or saves drafts) based on AUTO_SEND_PITCHES setting
 *  4. Notifies you on Telegram for each pitch
 *  5. Runs on a cron schedule
 */

import "dotenv/config";
import cron from "node-cron";
import chalk from "chalk";
import { scanAllPlatforms } from "./scraper-agent.js";
import { generatePitch, generateEmailSubjectLine } from "./pitch-agent.js";
import { applyToJob as fiverrApply } from "../platforms/fiverr.js";
import { applyToJob as linkedinApply } from "../platforms/linkedin.js";
import { applyToJob as freelancerApply } from "../platforms/freelancer.js";
import { applyToJob as guruApply } from "../platforms/guru.js";
import { applyToJob as peopleperhourApply } from "../platforms/peopleperhour.js";
import { applyToJob as truelancerApply } from "../platforms/truelancer.js";
import { applyToJob as workanaApply } from "../platforms/workana.js";
import { applyToJob as contraApply } from "../platforms/contra.js";
import { applyToJob as redditApply } from "../platforms/reddit.js";
import { applyToJob as twitterApply } from "../platforms/twitter.js";
import { applyToJob as discordApply } from "../platforms/discord.js";
import { startTelegramListener, notifySelf, applyToJob as telegramApply } from "../platforms/telegram.js";
import { sendPitchEmail } from "../platforms/emailOutreach.js";
import { canSend, recordSend, currentCount } from "../utils/rateLimiter.js";
import { hasPitched, markPitched, getPitchStats } from "../utils/jobStore.js";
import { hasActionableContact, getContactSummary } from "../utils/contactFilter.js";
import { sendDirectOutreach } from "../utils/directOutreach.js";
import { saveSentPitch } from "../utils/sentPitchStore.js";
import { initWhatsApp, isWhatsAppEnabled } from "../utils/whatsapp.js";
import logger from "../utils/logger.js";
import { writeFileSync, mkdirSync, existsSync } from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DRAFTS_DIR = path.join(__dirname, "../pitches");
if (!existsSync(DRAFTS_DIR)) mkdirSync(DRAFTS_DIR, { recursive: true });

const MAX_PER_HOUR = parseInt(process.env.MAX_PITCHES_PER_HOUR || "5");
const AUTO_APPLY = process.env.AUTO_APPLY === "true" || process.env.AUTO_SEND_PITCHES === "true";

const platformAppliers = {
  fiverr: fiverrApply,
  linkedin: linkedinApply,
  freelancer: freelancerApply,
  guru: guruApply,
  peopleperhour: peopleperhourApply,
  truelancer: truelancerApply,
  workana: workanaApply,
  contra: contraApply,
  reddit: redditApply,
  twitter: twitterApply,
  discord: discordApply,
  telegram: telegramApply,
};

function saveDraft(job, pitch, contacts = "") {
  const filename = path.join(
    DRAFTS_DIR,
    `${job.platform}-${Date.now()}.json`
  );
  writeFileSync(
    filename,
    JSON.stringify({ job, pitch, contacts, savedAt: new Date().toISOString() }, null, 2)
  );
  return filename;
}

async function processSingleJob(job) {
  const pitchId = `${job.platform}-${job.id}`;

  if (!hasActionableContact(job)) {
    logger.info(
      `Skipped (no contact info): "${(job.title || "").slice(0, 60)}..." — ${job.chat || job.platform}`,
      { platform: job.platform }
    );
    return;
  }

  if (hasPitched(pitchId)) {
    logger.info(`Already pitched job ${job.id}. Skipping.`, { platform: job.platform });
    return;
  }

  if (!canSend("global", MAX_PER_HOUR)) {
    logger.warn(
      `Rate limit reached (${MAX_PER_HOUR}/hr). Will retry next cycle.`,
      { platform: job.platform }
    );
    return;
  }

  const pitch = await generatePitch(job, job.platform);
  if (!pitch) return;

  const contacts = getContactSummary(job);

  // Save draft to file always
  const draftFile = saveDraft(job, pitch, contacts);
  logger.info(`Draft saved: ${path.basename(draftFile)}`, { platform: job.platform });

  // Apply via platform-specific method
  const applier = platformAppliers[job.platform];
  let applyResult = { status: "draft" };

  if (applier) {
    applyResult = await applier(job, pitch);
  } else if (job.platform === "email") {
    const subject = await generateEmailSubjectLine(job);
    applyResult = await sendPitchEmail({
      to: job.email,
      toName: job.name,
      subject,
      pitch,
      jobId: job.id,
    });
  }

  // Email + WhatsApp when contact info is in the job post
  const outreach = await sendDirectOutreach(job, pitch);

  const result =
    applyResult.status === "sent" || outreach?.some((r) => r.status === "sent")
      ? { status: "sent", apply: applyResult, channels: outreach }
      : applyResult;

  const sentFile = saveSentPitch({ job, pitch, contacts, applyResult, outreach });
  if (sentFile) {
    logger.info(`Sent pitch logged: ${path.basename(sentFile)}`, { platform: job.platform });
  }

  markPitched(pitchId, {
    platform: job.platform,
    title: job.title,
    status: result.status,
    link: job.link,
  });
  recordSend("global");

  // Notify self on Telegram (for non-Telegram jobs — Telegram jobs handle their own notify)
  if (job.platform !== "telegram") {
    const statusEmoji = result.status === "sent" ? "✅" : "📝";
    await notifySelf(
      `${statusEmoji} *New ${AUTO_APPLY ? "applied" : "draft ready"}*\n\n` +
        `*Platform:* ${job.platform.toUpperCase()}\n` +
        `*Job:* ${job.title}\n` +
        `*Link:* ${job.link || "N/A"}\n\n` +
        `*Pitch preview:*\n${pitch.slice(0, 300)}${pitch.length > 300 ? "..." : ""}`
    );
  }

  console.log(
    chalk.green(`\n✓ [${job.platform.toUpperCase()}] Pitch ${result.status}: ${job.title}`)
  );
  console.log(chalk.cyan(`  Contact: ${contacts}`));
  console.log(chalk.gray("─".repeat(60)));
  console.log(chalk.white(pitch));
  console.log(chalk.gray("─".repeat(60)));
}

async function runCycle() {
  console.log(chalk.cyan(`\n[${new Date().toLocaleTimeString()}] Starting scan cycle...`));

  // Scan all web platforms
  const scan = await scanAllPlatforms();
  const allJobs = Object.entries(scan)
    .filter(([key]) => key !== "errors")
    .flatMap(([, jobs]) => jobs);

  // Telegram jobs arrive in real-time via event handler — no polling needed here

  if (allJobs.length === 0) {
    console.log(chalk.yellow("No new jobs this cycle."));
    return;
  }

  console.log(chalk.green(`Found ${allJobs.length} new jobs. Generating pitches...`));

  for (const job of allJobs) {
    await processSingleJob(job);
    // Small delay between pitches to avoid OpenAI rate limits
    await new Promise((r) => setTimeout(r, 3000));
  }

  const stats = getPitchStats();
  console.log(
    chalk.blue(
      `\nStats → Seen: ${stats.totalSeen} | Total Pitched: ${stats.totalPitched} | Today: ${stats.pitchedToday} | Hourly remaining: ${MAX_PER_HOUR - currentCount("global")}`
    )
  );
}

export async function start() {
  const intervalMins = parseInt(process.env.SCAN_INTERVAL_MINUTES || "30");

  console.log(chalk.bold.cyan("\n╔══════════════════════════════════════╗"));
  console.log(chalk.bold.cyan("║   Freelance Agent — Started          ║"));
  console.log(chalk.bold.cyan("╚══════════════════════════════════════╝\n"));
  console.log(chalk.white(`Mode: ${AUTO_APPLY ? "AUTO-APPLY (submits on apply links)" : "DRAFT (review before applying)"}`));
  console.log(chalk.white(`Scan interval: every ${intervalMins} minutes`));
  console.log(chalk.white(`Max pitches/hr: ${MAX_PER_HOUR}`));
  console.log(chalk.white(`Contact filter: ON — only pitch if email/phone/DM/apply link exists`));

  const telegramConfigured = !!(process.env.TELEGRAM_API_ID && process.env.TELEGRAM_API_HASH && process.env.TELEGRAM_PHONE);
  if (telegramConfigured) {
    const chats = (process.env.TELEGRAM_MONITOR_CHATS || "").split(",").map((c) => c.trim()).filter(Boolean);
    console.log(chalk.white(`Telegram: real-time listener (channels: ${chats.join(", ") || "none"})`));
  } else {
    console.log(chalk.yellow("Telegram: disabled — add TELEGRAM_API_ID, TELEGRAM_API_HASH, TELEGRAM_PHONE to .env"));
  }
  console.log("");

  if (isWhatsAppEnabled()) {
    console.log(chalk.white("WhatsApp: enabled — run npm run whatsapp:login if not connected"));
    initWhatsApp().catch(() => {});
  }

  // Start Telegram listener
  try {
    await startTelegramListener(async (job) => {
      await processSingleJob(job);
    });
  } catch (err) {
    console.log(chalk.yellow(`\n⚠️  Telegram failed: ${err.message}`));
    console.log(chalk.yellow("   Run this first: npm run telegram:login"));
    console.log(chalk.yellow("   Then restart: npm start\n"));
  }

  // Run immediately on start
  await runCycle();

  // Schedule recurring scans
  const cronExpr = `*/${intervalMins} * * * *`;
  cron.schedule(cronExpr, async () => {
    await runCycle();
  });

  console.log(chalk.green(`\nAgent running. Next scan in ${intervalMins} minutes. Press Ctrl+C to stop.\n`));
}
