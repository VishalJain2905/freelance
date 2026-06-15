/**
 * Business Outreach Orchestrator
 *
 * 1. Search small businesses worldwide (Google Maps)
 * 2. Check if they have a website (or broken / social-only)
 * 3. Send a soft pitch offering affordable website + app
 */

import "dotenv/config";
import cron from "node-cron";
import chalk from "chalk";
import { writeFileSync, mkdirSync, existsSync } from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { OUTREACH_CONFIG, pickRandomSearch } from "../config/business-outreach.js";
import { searchBusinesses } from "../platforms/businessDiscovery.js";
import { checkWebsite, isOutreachTarget, getWebsiteSummary } from "../utils/websiteChecker.js";
import {
  generateBusinessPitch,
  generateBusinessEmailSubject,
} from "../agents/business-pitch-agent.js";
import { sendBusinessOutreach } from "../utils/businessSend.js";
import {
  hasContactedBusiness,
  markBusinessContacted,
  getBusinessStats,
} from "../utils/businessStore.js";
import { saveSentBusinessOutreach } from "../utils/businessSentStore.js";
import { canSend, recordSend, currentCount } from "../utils/rateLimiter.js";
import { initWhatsApp, isWhatsAppEnabled } from "../utils/whatsapp.js";
import { shouldAutoApply } from "../utils/autoApply.js";
import logger from "../utils/logger.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DRAFTS_DIR = path.join(__dirname, "../business-outreach/drafts");
if (!existsSync(DRAFTS_DIR)) mkdirSync(DRAFTS_DIR, { recursive: true });

function saveDraft(business, pitch, websiteCheck, subject) {
  const filename = path.join(DRAFTS_DIR, `${business.id}-${Date.now()}.json`);
  writeFileSync(
    filename,
    JSON.stringify(
      {
        business,
        pitch,
        subject,
        website: getWebsiteSummary(websiteCheck),
        websiteCheck,
        savedAt: new Date().toISOString(),
      },
      null,
      2
    )
  );
  return filename;
}

async function processBusiness(business) {
  if (hasContactedBusiness(business.id)) {
    logger.info(`Already contacted: ${business.name}`, { platform: "business-outreach" });
    return;
  }

  const websiteCheck = await checkWebsite(business.website);

  if (!isOutreachTarget(websiteCheck, { targetNoWebsite: OUTREACH_CONFIG.targetNoWebsite })) {
    logger.info(
      `Skipped (has live website): ${business.name} — ${getWebsiteSummary(websiteCheck)}`,
      { platform: "business-outreach" }
    );
    markBusinessContacted(business.id, {
      name: business.name,
      status: "skipped_has_website",
      website: websiteCheck.url,
    });
    return;
  }

  if (!business.phone && !business.email) {
    logger.info(`Skipped (no phone/email): ${business.name}`, { platform: "business-outreach" });
    return;
  }

  if (!canSend("business", OUTREACH_CONFIG.maxPerHour)) {
    logger.warn(`Business outreach rate limit (${OUTREACH_CONFIG.maxPerHour}/hr)`, {
      platform: "business-outreach",
    });
    return;
  }

  const pitch = await generateBusinessPitch(business, websiteCheck);
  const subject = await generateBusinessEmailSubject(business, websiteCheck);

  const draftFile = saveDraft(business, pitch, websiteCheck, subject);
  logger.info(`Draft saved: ${path.basename(draftFile)}`, { platform: "business-outreach" });

  const results = await sendBusinessOutreach({ business, pitch, subject });
  const sent = results.some((r) => r.status === "sent");

  if (sent) {
    const sentFile = saveSentBusinessOutreach({
      business,
      pitch,
      websiteCheck,
      subject,
      results,
    });
    if (sentFile) {
      logger.info(`Sent logged: ${path.basename(sentFile)}`, { platform: "business-outreach" });
    }
    recordSend("business");
  }

  markBusinessContacted(business.id, {
    name: business.name,
    status: sent ? "sent" : results[0]?.status || "draft",
    websiteStatus: websiteCheck.category,
    channels: results.map((r) => r.channel),
  });

  const emoji = sent ? "✅" : "📝";
  console.log(chalk.green(`\n${emoji} ${business.name}`));
  console.log(chalk.gray(`  Website: ${getWebsiteSummary(websiteCheck)}`));
  console.log(chalk.gray(`  Contact: ${business.phone || business.email || "none"}`));
  console.log(chalk.white(pitch.slice(0, 280) + (pitch.length > 280 ? "..." : "")));
  console.log(chalk.gray("─".repeat(60)));
}

async function runCycle() {
  const { query, category, city } = pickRandomSearch();
  console.log(chalk.cyan(`\n[${new Date().toLocaleTimeString()}] Searching: "${query}"`));

  const businesses = await searchBusinesses(query, {
    maxResults: OUTREACH_CONFIG.maxBusinessesPerScan,
  });

  if (!businesses.length) {
    console.log(chalk.yellow("No businesses found this cycle."));
    return;
  }

  console.log(chalk.green(`Found ${businesses.length} businesses. Checking websites...`));

  for (const business of businesses) {
    business.category = business.category || category;
    business.city = business.city || city;
    await processBusiness(business);
    await new Promise((r) => setTimeout(r, 4000));
  }

  const stats = getBusinessStats();
  console.log(
    chalk.blue(
      `\nBusiness outreach → Contacted: ${stats.totalContacted} | Today: ${stats.contactedToday} | Hourly left: ${OUTREACH_CONFIG.maxPerHour - currentCount("business")}`
    )
  );
}

export async function startBusinessOutreach() {
  if (!OUTREACH_CONFIG.enabled) {
    console.log(chalk.yellow("\nBusiness outreach is disabled."));
    console.log(chalk.white("Set BUSINESS_OUTREACH_ENABLED=true in .env and run: npm run business:start\n"));
    return;
  }

  const intervalMins = OUTREACH_CONFIG.scanIntervalMinutes;

  console.log(chalk.bold.magenta("\n╔══════════════════════════════════════╗"));
  console.log(chalk.bold.magenta("║   Business Outreach Agent — Started  ║"));
  console.log(chalk.bold.magenta("╚══════════════════════════════════════╝\n"));
  console.log(chalk.white(`Mode: ${shouldAutoApply() ? "AUTO-SEND" : "DRAFT ONLY (set AUTO_APPLY=true to send)"}`));
  console.log(chalk.white(`Scan: every ${intervalMins} min | Max ${OUTREACH_CONFIG.maxPerHour}/hr`));
  console.log(chalk.white(`Target: businesses WITHOUT website (or broken/social-only)`));
  console.log(chalk.white(`Price pitch: from ${OUTREACH_CONFIG.startingPrice}`));

  if (isWhatsAppEnabled()) {
    initWhatsApp().catch(() => {});
  }

  await runCycle();

  cron.schedule(`*/${intervalMins} * * * *`, runCycle);

  console.log(chalk.green(`\nBusiness agent running. Next scan in ${intervalMins} min. Ctrl+C to stop.\n`));
}
