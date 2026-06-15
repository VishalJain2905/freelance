/**
 * Freelance Agent — Entry Point
 *
 * Run: node index.js
 *
 * The agent will:
 *  1. Scan Fiverr, LinkedIn for new jobs every N minutes
 *  2. Monitor Telegram channels in real-time
 *  3. Generate AI pitches with Gemini
 *  4. Save drafts to /pitches folder (or auto-send if AUTO_SEND_PITCHES=true)
 *  5. Notify you on Telegram with each pitch
 */

import "dotenv/config";
import chalk from "chalk";
import { start } from "./agents/orchestrator.js";

process.on("uncaughtException", (err) => {
  console.error(chalk.red(`\nUncaught exception: ${err.message}`));
  console.error(err.stack);
});

process.on("unhandledRejection", (reason) => {
  console.error(chalk.red(`\nUnhandled rejection: ${reason}`));
});

await start();
