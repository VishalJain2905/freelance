/**
 * Generic platform login — saves browser session for auto-apply
 * Usage: npm run platform:login freelancer
 */

import "dotenv/config";
import chalk from "chalk";
import { existsSync, mkdirSync } from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { launchBrowser, newPageContext, goto } from "../utils/playwright.js";
import { getSessionPath } from "../utils/autoApply.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const PLATFORMS = {
  freelancer: { login: "https://www.freelancer.com/login" },
  workana: { login: "https://www.workana.com/login" },
  peopleperhour: { login: "https://www.peopleperhour.com/site/login" },
  reddit: { login: "https://www.reddit.com/login" },
  linkedin: { login: "https://www.linkedin.com/login" },
  guru: { login: "https://www.guru.com/login.aspx" },
  truelancer: { login: "https://www.truelancer.com/login" },
  contra: { login: "https://contra.com/login" },
  fiverr: { login: "https://www.fiverr.com/login" },
  twitter: { login: "https://x.com/login" },
};

const platform = process.argv[2];

if (!platform || !PLATFORMS[platform]) {
  console.log(chalk.yellow("\nUsage: npm run platform:login <platform>\n"));
  console.log("Platforms:", Object.keys(PLATFORMS).join(", "));
  process.exit(1);
}

const sessionFile = getSessionPath(platform);
const configDir = path.dirname(sessionFile);
if (!existsSync(configDir)) mkdirSync(configDir, { recursive: true });

console.log(chalk.bold.cyan(`\n🔐 ${platform} Login\n`));
console.log(chalk.white(`Browser opens → log in to ${platform} → press Enter here when done.\n`));

const browser = await launchBrowser({ headless: false });
const { context, page } = await newPageContext(browser);
await goto(page, PLATFORMS[platform].login);

process.stdin.setEncoding("utf8");
await new Promise((r) => process.stdin.once("data", r));

await context.storageState({ path: sessionFile });
await browser.close();

console.log(chalk.green(`\n✅ Session saved: config/${platform}-storage.json`));
console.log(chalk.green("   Set AUTO_APPLY=true in .env and run npm start\n"));
