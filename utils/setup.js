/**
 * Setup utility — run once to verify your environment.
 * Usage: node utils/setup.js
 */

import "dotenv/config";
import chalk from "chalk";

const checks = [
  {
    name: "Gemini API Key",
    key: "GEMINI_API_KEY",
    required: true,
    hint: "Get from https://aistudio.google.com/apikey",
  },
  {
    name: "Resume PDF",
    key: "RESUME_PATH",
    required: false,
    hint: "Path to resume PDF (default: config/Vishal-Resume.pdf)",
  },
  {
    name: "WhatsApp Enabled",
    key: "WHATSAPP_ENABLED",
    required: false,
    hint: "Set true + run npm run whatsapp:login to send pitches on WhatsApp",
  },
  {
    name: "Telegram API ID",
    key: "TELEGRAM_API_ID",
    required: false,
    hint: "Get from https://my.telegram.org/apps (create an app)",
  },
  {
    name: "Telegram API Hash",
    key: "TELEGRAM_API_HASH",
    required: false,
    hint: "Get from https://my.telegram.org/apps (same app page)",
  },
  {
    name: "Telegram Phone",
    key: "TELEGRAM_PHONE",
    required: false,
    hint: "Your phone number with country code, e.g. +919876543210",
  },
  {
    name: "LinkedIn Email",
    key: "LINKEDIN_EMAIL",
    required: false,
    hint: "Your LinkedIn login email",
  },
  {
    name: "LinkedIn Password",
    key: "LINKEDIN_PASSWORD",
    required: false,
    hint: "Your LinkedIn password (stored in .env, never committed to git)",
  },
  {
    name: "Fiverr Username",
    key: "FIVERR_USERNAME",
    required: false,
    hint: "Your Fiverr username",
  },
  {
    name: "SMTP User (Gmail)",
    key: "SMTP_USER",
    required: false,
    hint: "Your Gmail address for outreach emails",
  },
  {
    name: "SMTP Pass (App Password)",
    key: "SMTP_PASS",
    required: false,
    hint: "Generate at myaccount.google.com/apppasswords",
  },
];

console.log(chalk.bold.cyan("\n🔍 Freelance Agent — Environment Check\n"));

let hasErrors = false;
for (const check of checks) {
  const val = process.env[check.key];
  if (val && val.length > 0) {
    console.log(chalk.green(`  ✓ ${check.name}`));
  } else if (check.required) {
    console.log(chalk.red(`  ✗ ${check.name} — REQUIRED`));
    console.log(chalk.gray(`    Hint: ${check.hint}`));
    hasErrors = true;
  } else {
    console.log(chalk.yellow(`  ⚠ ${check.name} — not set (optional)`));
    console.log(chalk.gray(`    Hint: ${check.hint}`));
  }
}

console.log("");
if (hasErrors) {
  console.log(chalk.red("❌ Fix required fields above, then re-run: node utils/setup.js"));
} else {
  console.log(chalk.green("✅ All required fields are set. Run: npm start"));
}

console.log(chalk.gray("\nSettings:"));
console.log(chalk.gray(`  SCAN_INTERVAL_MINUTES = ${process.env.SCAN_INTERVAL_MINUTES || 30}`));
console.log(chalk.gray(`  MAX_PITCHES_PER_HOUR  = ${process.env.MAX_PITCHES_PER_HOUR || 5}`));
console.log(chalk.gray(`  MIN_BUDGET_USD        = ${process.env.MIN_BUDGET_USD || 100}`));
console.log(chalk.gray(`  AUTO_SEND_PITCHES     = ${process.env.AUTO_SEND_PITCHES || "false"}`));
console.log(chalk.gray(`  MAX_JOB_AGE_HOURS     = ${process.env.MAX_JOB_AGE_HOURS || 6}\n`));
