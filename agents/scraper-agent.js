/**
 * Scraper Agent — scans all job platforms
 */

import "dotenv/config";
import { getNewJobs as linkedinJobs } from "../platforms/linkedin.js";
import { getNewJobs as fiverrJobs } from "../platforms/fiverr.js";
import { getNewJobs as freelancerJobs } from "../platforms/freelancer.js";
import { getNewJobs as guruJobs } from "../platforms/guru.js";
import { getNewJobs as peopleperhourJobs } from "../platforms/peopleperhour.js";
import { getNewJobs as truelancerJobs } from "../platforms/truelancer.js";
import { getNewJobs as workanaJobs } from "../platforms/workana.js";
import { getNewJobs as contraJobs } from "../platforms/contra.js";
import { getNewJobs as redditJobs } from "../platforms/reddit.js";
import { getNewJobs as twitterJobs } from "../platforms/twitter.js";
import { getNewJobs as discordJobs } from "../platforms/discord.js";
import logger from "../utils/logger.js";
import { randomDelay } from "../utils/rateLimiter.js";

const SCANNERS = [
  { key: "reddit", fn: redditJobs },
  { key: "freelancer", fn: freelancerJobs },
  { key: "workana", fn: workanaJobs },
  { key: "linkedin", fn: linkedinJobs },
  { key: "guru", fn: guruJobs },
  { key: "peopleperhour", fn: peopleperhourJobs },
  { key: "truelancer", fn: truelancerJobs },
  { key: "contra", fn: contraJobs },
  { key: "fiverr", fn: fiverrJobs },
  { key: "twitter", fn: twitterJobs },
  { key: "discord", fn: discordJobs },
];

export async function scanAllPlatforms() {
  logger.info("=== Starting platform scan ===");
  const results = { errors: [] };

  for (const { key, fn } of SCANNERS) {
    results[key] = [];
    try {
      results[key] = await fn();
    } catch (err) {
      logger.error(`${key} scan error: ${err.message}`);
      results.errors.push({ platform: key, error: err.message });
    }
    await randomDelay(1500, 3000);
  }

  const total = SCANNERS.reduce((sum, { key }) => sum + (results[key]?.length || 0), 0);
  const summary = SCANNERS.map(({ key }) => `${key}: ${results[key]?.length || 0}`).join(", ");

  logger.info(`=== Scan complete: ${total} new jobs (${summary}) ===`);
  return results;
}

if (process.argv[1]?.includes("scraper-agent")) {
  (async () => {
    const results = await scanAllPlatforms();
    console.log("\nNew jobs:");
    for (const { key } of SCANNERS) {
      for (const j of results[key] || []) {
        console.log(`  [${key}] ${j.title} — ${j.link}`);
      }
    }
  })();
}
