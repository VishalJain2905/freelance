/**
 * Manually search Telegram for freelance channels/groups.
 * Run: npm run telegram:discover
 */

import "dotenv/config";
import chalk from "chalk";
import { discoverChannels, searchGlobalJobPosts } from "../platforms/telegramDiscovery.js";
import { getClient, stopClient } from "../platforms/telegram.js";
import { hasSeenJob, markJobSeen } from "../utils/jobStore.js";

function isJobPost(text) {
  const keywords = ["looking for", "need", "hire", "developer", "project", "freelance", "build"];
  if (!text || text.length < 25) return false;
  const lower = text.toLowerCase();
  return keywords.filter((k) => lower.includes(k)).length >= 2;
}

console.log(chalk.bold.cyan("\n🔍 Telegram Channel Discovery\n"));

try {
  const tg = await getClient();

  const found = await discoverChannels(tg, { force: true });
  console.log(chalk.green(`\nJoined ${found.length} new channels.`));

  console.log(chalk.cyan("\nSearching global messages for job posts...\n"));
  await searchGlobalJobPosts(tg, (job) => {
    console.log(chalk.white(`  → [${job.chat}] ${job.title}`));
  }, { hasSeenJob, markJobSeen, isJobPost });

  console.log(chalk.green("\nDone. Run npm start to monitor all joined channels.\n"));
} catch (err) {
  console.error(chalk.red(`\nDiscovery failed: ${err.message}\n`));
  process.exit(1);
} finally {
  await stopClient();
}
