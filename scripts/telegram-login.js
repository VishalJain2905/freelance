/**
 * One-time Telegram login.
 * Run: npm run telegram:login
 *
 * Saves session to config/telegram-session.txt so npm start won't ask OTP again.
 */

import "dotenv/config";
import chalk from "chalk";
import { startTelegramListener, stopClient } from "../platforms/telegram.js";

console.log(chalk.bold.cyan("\n🔐 Telegram Login\n"));
console.log(chalk.white("OTP will come in your Telegram app (not SMS)."));
console.log(chalk.white("After login, session is saved — you won't need OTP again.\n"));

try {
  await startTelegramListener();
  console.log(chalk.green("\n✅ Telegram login successful! Session saved."));
  console.log(chalk.green("   Now run: npm start\n"));
} catch (err) {
  console.error(chalk.red(`\n❌ Login failed: ${err.message}\n`));
  process.exit(1);
} finally {
  await stopClient();
}
