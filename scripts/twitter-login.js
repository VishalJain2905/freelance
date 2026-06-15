import "dotenv/config";
import chalk from "chalk";
import { existsSync, mkdirSync } from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { launchBrowser, newPageContext, goto } from "../utils/playwright.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SESSION_FILE = path.join(__dirname, "../config/twitter-storage.json");

console.log(chalk.bold.cyan("\n🔐 X/Twitter Login\n"));
console.log(chalk.white("Browser opens → log in to X → search should work → press Enter here.\n"));

if (!existsSync(path.dirname(SESSION_FILE))) mkdirSync(path.dirname(SESSION_FILE), { recursive: true });

const browser = await launchBrowser({ headless: false });
const { context, page } = await newPageContext(browser);
await goto(page, "https://x.com/login");

process.stdin.setEncoding("utf8");
await new Promise((r) => process.stdin.once("data", r));

await context.storageState({ path: SESSION_FILE });
await browser.close();
console.log(chalk.green("\n✅ Twitter session saved. Run npm start\n"));
