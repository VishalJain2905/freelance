/**
 * WhatsApp login — scan QR code once
 * Run: npm run whatsapp:login
 */

import "dotenv/config";
import chalk from "chalk";
import qrcode from "qrcode-terminal";
import pkg from "whatsapp-web.js";

const { Client, LocalAuth } = pkg;

console.log(chalk.bold.cyan("\n📱 WhatsApp Login\n"));
console.log(chalk.white("Scan the QR code with WhatsApp on your phone:"));
console.log(chalk.white("WhatsApp → Linked Devices → Link a Device\n"));

const client = new Client({
  authStrategy: new LocalAuth({ dataPath: "./config/whatsapp-session" }),
  puppeteer: {
    headless: true,
    args: ["--no-sandbox"],
  },
});

client.on("qr", (qr) => {
  qrcode.generate(qr, { small: true });
  console.log(chalk.yellow("\n↑ Scan this QR with your phone\n"));
});

client.on("ready", async () => {
  console.log(chalk.green("\n✅ WhatsApp connected! Session saved."));
  console.log(chalk.green("   Set WHATSAPP_ENABLED=true in .env and run npm start\n"));
  await client.destroy();
  process.exit(0);
});

client.on("auth_failure", () => {
  console.error(chalk.red("\n❌ Auth failed. Try again.\n"));
  process.exit(1);
});

await client.initialize();
