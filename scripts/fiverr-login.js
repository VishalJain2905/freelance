/**
 * One-time Fiverr login — saves browser session for automated brief scraping.
 * Run: npm run fiverr:login
 */

import "dotenv/config";
import chalk from "chalk";
import { existsSync, mkdirSync } from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { launchBrowser, newPageContext, goto } from "../utils/playwright.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SESSION_FILE = path.join(__dirname, "../config/fiverr-storage.json");

console.log(chalk.bold.cyan("\n🔐 Fiverr Login\n"));
console.log(chalk.white("A browser window will open. Log in to Fiverr manually."));
console.log(chalk.white("When you see your dashboard/briefs page, come back here and press Enter.\n"));

const configDir = path.dirname(SESSION_FILE);
if (!existsSync(configDir)) mkdirSync(configDir, { recursive: true });

const browser = await launchBrowser({ headless: false });
const { context, page } = await newPageContext(browser);

await goto(page, "https://www.fiverr.com/login");

process.stdin.setEncoding("utf8");
await new Promise((resolve) => {
  process.stdin.once("data", resolve);
});

await context.storageState({ path: SESSION_FILE });
await browser.close();

console.log(chalk.green("\n✅ Fiverr session saved."));
console.log(chalk.green("   Now run: npm start\n"));
