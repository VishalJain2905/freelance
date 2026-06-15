/**
 * Business Outreach — Entry Point
 *
 * Finds small businesses worldwide, checks their website,
 * and sends a soft pitch offering affordable website + app.
 *
 * Run: npm run business:start
 */

import "dotenv/config";
import chalk from "chalk";
import { startBusinessOutreach } from "./agents/business-orchestrator.js";

process.on("uncaughtException", (err) => {
  console.error(chalk.red(`\nUncaught exception: ${err.message}`));
});

process.on("unhandledRejection", (reason) => {
  console.error(chalk.red(`\nUnhandled rejection: ${reason}`));
});

await startBusinessOutreach();
