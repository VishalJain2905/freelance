/**
 * Telegram Platform Connector — GramJS (Real User Account)
 *
 * Uses YOUR actual Telegram account (not a bot).
 * This means the agent can:
 *   ✓ Join any public/private channel or group automatically
 *   ✓ Read all messages in those groups
 *   ✓ DM the person who posted the project directly
 *   ✓ Appear as YOU — not a suspicious bot
 *
 * Setup:
 *   1. Go to https://my.telegram.org/apps
 *   2. Create an app → get API_ID and API_HASH
 *   3. Fill TELEGRAM_API_ID, TELEGRAM_API_HASH, TELEGRAM_PHONE in .env
 *   4. First run will ask for your OTP (then saves session string to .env)
 *
 * Channels to monitor:
 *   TELEGRAM_MONITOR_CHATS=OGUsers,freelance_dev_jobs,some_private_group
 *   (just the username without @, or the invite link for private groups)
 */

import { Api, TelegramClient } from "telegram";
import { StringSession } from "telegram/sessions/index.js";
import { NewMessage } from "telegram/events/index.js";
import { readFileSync, writeFileSync, existsSync } from "fs";
import path from "path";
import { fileURLToPath } from "url";
import logger from "../utils/logger.js";
import { ask, askRequired } from "../utils/prompt.js";
import { hasSeenJob, markJobSeen } from "../utils/jobStore.js";
import { shouldAutoApply } from "../utils/autoApply.js";
import { hasActionableContact } from "../utils/contactFilter.js";
import { getResumeFilename, getResumePath } from "../utils/resume.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SESSION_FILE = path.join(__dirname, "../config/telegram-session.txt");
const PLATFORM = "telegram";

// ── Keywords that signal a project request ─────────────────────────────────
const JOB_KEYWORDS = [
  "looking for",
  "need a",
  "need someone",
  "hire",
  "developer",
  "dev needed",
  "project",
  "budget",
  "pay",
  "paid",
  "build",
  "create",
  "develop",
  "react",
  "flutter",
  "node",
  "python",
  "api",
  "app",
  "website",
  "bot",
  "automation",
  "freelancer",
  "anyone",
  "dm me",
  "contact me",
  "interested",
];

const DISQUALIFY = ["scam", "spam", "test", "joke", "lol", "haha", "😂", "meme"];

function isJobPost(text) {
  if (!text || text.length < 25) return false;
  const lower = text.toLowerCase();
  if (DISQUALIFY.some((k) => lower.includes(k))) return false;
  const hits = JOB_KEYWORDS.filter((k) => lower.includes(k));
  return hits.length >= 2;
}

function loadSession() {
  if (existsSync(SESSION_FILE)) {
    return readFileSync(SESSION_FILE, "utf8").trim();
  }
  return process.env.TELEGRAM_SESSION || "";
}

function saveSession(sessionString) {
  writeFileSync(SESSION_FILE, sessionString);
  logger.info("Telegram session saved to config/telegram-session.txt", { platform: PLATFORM });
}

let client = null;

export async function getClient() {
  if (client) return client;

  const apiId = parseInt(process.env.TELEGRAM_API_ID || "0");
  const apiHash = process.env.TELEGRAM_API_HASH || "";

  if (!apiId || !apiHash) {
    throw new Error(
      "TELEGRAM_API_ID and TELEGRAM_API_HASH are required.\n" +
        "Get them at https://my.telegram.org/apps"
    );
  }

  const sessionString = loadSession();
  const session = new StringSession(sessionString);

  client = new TelegramClient(session, apiId, apiHash, {
    connectionRetries: 5,
    useWSS: false,
  });

  const hasSession = sessionString.length > 0;

  try {
    if (!hasSession) {
      console.log("\n📱 Telegram login required (one-time only)");
      console.log("   OTP will arrive in your Telegram app — NOT SMS.\n");
    }

    await client.start({
      phoneNumber: async () => {
        const phone = process.env.TELEGRAM_PHONE;
        if (phone) return phone;
        return await askRequired("Enter your Telegram phone number (+91...): ", "Phone number");
      },
      password: async () => {
        console.log("\n🔐 2FA enabled on your account — enter your Telegram password.\n");
        return await askRequired("Enter your 2FA password: ", "2FA password");
      },
      phoneCode: async () => {
        console.log("\n📩 OTP sent! Open Telegram app and check for the login code.\n");
        return await askRequired("Enter OTP from Telegram: ", "OTP");
      },
      onError: (err) => logger.error(`Telegram auth error: ${err.message}`, { platform: PLATFORM }),
    });
  } catch (err) {
    client = null;
    if (err.message === "AUTH_USER_CANCEL" || err.message?.includes("Code is empty")) {
      throw new Error(
        "Telegram login cancelled — OTP was empty. Run: npm run telegram:login"
      );
    }
    throw err;
  }

  // Save session so we don't need to re-login next time
  const newSession = client.session.save();
  saveSession(newSession);

  logger.info(`Logged in as: ${(await client.getMe()).username || "your account"}`, { platform: PLATFORM });
  return client;
}

function normalizeChannelTarget(ch) {
  const trimmed = ch.trim();
  if (trimmed.startsWith("https://t.me/")) {
    const path = trimmed.replace("https://t.me/", "");
    if (path.startsWith("+") || path.startsWith("joinchat/")) return trimmed;
    return path.split("/")[0].replace(/^@/, "");
  }
  return trimmed.replace(/^@/, "");
}

/**
 * Auto-join a list of channels/groups by username or invite link.
 * The agent joins them AS YOU — they see your real profile.
 */
export async function joinChannels(channels) {
  const tg = await getClient();

  for (const ch of channels) {
    try {
      if (ch.startsWith("https://t.me/+") || ch.startsWith("https://t.me/joinchat/")) {
        const hash = ch.includes("+") ? ch.split("+").pop() : ch.split("/").pop();
        await tg.invoke(new Api.messages.ImportChatInvite({ hash }));
        logger.info(`Joined via invite: ${ch}`, { platform: PLATFORM });
      } else {
        const username = normalizeChannelTarget(ch);
        const channel = await tg.getInputEntity(username);
        await tg.invoke(new Api.channels.JoinChannel({ channel }));
        logger.info(`Joined channel: ${username}`, { platform: PLATFORM });
      }
    } catch (err) {
      const msg = err.message || String(err);
      if (
        msg.includes("already") ||
        msg.includes("USER_ALREADY_PARTICIPANT") ||
        msg.includes("INVITE_REQUEST_SENT")
      ) {
        logger.info(`Already in: ${ch}`, { platform: PLATFORM });
      } else {
        logger.warn(`Could not join ${ch}: ${msg}`, { platform: PLATFORM });
      }
    }
    await new Promise((r) => setTimeout(r, 1500));
  }
}

/**
 * DM the person who posted the project — directly as you.
 * This is the pitch delivery for Telegram jobs.
 */
export async function sendDirectMessage(userId, pitch) {
  const tg = await getClient();
  try {
    await tg.sendMessage(userId, { message: pitch });

    const resumePath = getResumePath();
    let resumeAttached = false;
    if (resumePath) {
      await tg.sendFile(userId, {
        file: resumePath,
        caption: `Here's my resume — ${getResumeFilename()}`,
      });
      resumeAttached = true;
    }

    logger.info(
      `DM sent to user ${userId}${resumeAttached ? " (with resume)" : ""}`,
      { platform: PLATFORM }
    );
    return { status: "sent", resumeAttached };
  } catch (err) {
    logger.error(`Failed to DM ${userId}: ${err.message}`, { platform: PLATFORM });
    return { status: "error", error: err.message };
  }
}

/**
 * Send a message to yourself (as a reminder/draft notification).
 */
export async function notifySelf(message) {
  const tg = await getClient();
  try {
    // "me" sends to Saved Messages
    await tg.sendMessage("me", { message });
  } catch (err) {
    logger.warn(`Self-notify failed: ${err.message}`, { platform: PLATFORM });
  }
}

/**
 * Start listening to all monitored channels in real-time.
 * When a job post is detected, calls onJobFound(job) immediately.
 */
export async function startTelegramListener(onJobFound) {
  const apiId = parseInt(process.env.TELEGRAM_API_ID || "0");
  if (!apiId) {
    logger.warn(
      "TELEGRAM_API_ID not set — Telegram listener disabled.\n" +
        "  → Get API credentials at https://my.telegram.org/apps",
      { platform: PLATFORM }
    );
    return null;
  }

  const monitorChats = (process.env.TELEGRAM_MONITOR_CHATS || "")
    .split(",")
    .map((c) => c.trim())
    .filter(Boolean);

  const tg = await getClient();

  // Auto-join configured channels
  if (monitorChats.length > 0) {
    logger.info(`Auto-joining channels: ${monitorChats.join(", ")}`, { platform: PLATFORM });
    await joinChannels(monitorChats);
  }

  // Search Telegram for more project channels/groups and auto-join
  if (process.env.TELEGRAM_AUTO_DISCOVER !== "false") {
    const { discoverChannels, searchGlobalJobPosts } = await import("./telegramDiscovery.js");
    await discoverChannels(tg);

    if (onJobFound) {
      await searchGlobalJobPosts(tg, onJobFound, { hasSeenJob, markJobSeen, isJobPost });
    }
  }

  logger.info("Listening for project posts in real-time...", { platform: PLATFORM });

  tg.addEventHandler(async (event) => {
    const msg = event.message;
    if (!msg) return;

    const text = msg.text || msg.message || "";
    const chatId = msg.peerId?.channelId || msg.peerId?.chatId || msg.peerId?.userId;
    const msgId = `tg-${chatId}-${msg.id}`;

    if (hasSeenJob(msgId)) return;
    if (!isJobPost(text)) return;

    markJobSeen(msgId, { platform: PLATFORM });

    // Get sender info for DMing them
    const senderId = msg.fromId?.userId || msg.peerId?.userId;
    let senderUsername = "";
    try {
      if (senderId) {
        const sender = await tg.getEntity(senderId);
        senderUsername = sender.username ? `@${sender.username}` : String(senderId);
      }
    } catch {
      senderUsername = String(senderId || "unknown");
    }

    // Get chat/channel name
    let chatName = String(chatId);
    try {
      const chat = await tg.getEntity(msg.peerId);
      chatName = chat.username ? `@${chat.username}` : (chat.title || chatName);
    } catch {}

    const job = {
      id: msgId,
      title: text.slice(0, 100) + (text.length > 100 ? "..." : ""),
      description: text,
      platform: PLATFORM,
      chat: chatName,
      messageId: msg.id,
      senderId,
      senderUsername,
      // Direct link to the message
      link: chatName.startsWith("@")
        ? `https://t.me/${chatName.slice(1)}/${msg.id}`
        : `tg://privatepost?channel=${chatId}&post=${msg.id}`,
    };

    logger.info(`Job detected in ${chatName} from ${senderUsername}: "${job.title}"`, { platform: PLATFORM });

    if (!hasActionableContact(job)) {
      logger.info(`Ignored — no email/phone/DM/apply link`, { platform: PLATFORM });
      return;
    }

    if (onJobFound) await onJobFound(job);
  }, new NewMessage({}));

  return tg;
}

/**
 * Apply to a Telegram job: DM the poster directly with the pitch.
 */
export async function applyToJob(job, pitch) {
  if (!job.senderId) {
    logger.warn(`No sender ID for job ${job.id} — cannot DM. Saving draft.`, { platform: PLATFORM });
    return { status: "draft", job, pitch };
  }

  if (shouldAutoApply()) {
    return await sendDirectMessage(job.senderId, pitch);
  }

  logger.info(`[DRAFT] DM pitch ready for ${job.senderUsername}`, { platform: PLATFORM });
  await notifySelf(
    `📝 *New Telegram Job — Draft Pitch*\n\n` +
      `*From:* ${job.senderUsername}\n` +
      `*In:* ${job.chat}\n` +
      `*Post:* ${job.link}\n\n` +
      `*Pitch:*\n${pitch}\n\n` +
      `👆 Copy & paste to DM them, or set AUTO_APPLY=true`
  );
  return { status: "draft", job, pitch };
}

export async function stopClient() {
  if (client) {
    await client.disconnect();
    client = null;
  }
}
