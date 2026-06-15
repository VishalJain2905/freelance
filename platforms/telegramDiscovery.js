/**
 * Discover freelance/project channels & groups on Telegram via search.
 */

import { readFileSync, writeFileSync, existsSync } from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { Api } from "telegram";
import logger from "../utils/logger.js";
import { hasActionableContact } from "../utils/contactFilter.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DISCOVERY_FILE = path.join(__dirname, "../config/telegram-discovered.json");
const PLATFORM = "telegram";

const DEFAULT_SEARCH_KEYWORDS = [
  "freelance jobs",
  "developer jobs",
  "upwork jobs",
  "web developer hire",
  "remote developer",
  "programming projects",
  "freelancer group",
  "dev jobs india",
  "react developer jobs",
  "software projects",
];

const RELEVANCE_TERMS = [
  "job",
  "jobs",
  "hire",
  "hiring",
  "freelance",
  "developer",
  "dev",
  "project",
  "upwork",
  "fiverr",
  "remote",
  "gig",
  "work",
  "coding",
  "programming",
  "web",
  "software",
];

function loadDiscoveryStore() {
  if (!existsSync(DISCOVERY_FILE)) {
    return { discovered: {}, lastRun: null };
  }
  try {
    return JSON.parse(readFileSync(DISCOVERY_FILE, "utf8"));
  } catch {
    return { discovered: {}, lastRun: null };
  }
}

function saveDiscoveryStore(store) {
  writeFileSync(DISCOVERY_FILE, JSON.stringify(store, null, 2));
}

function getSearchKeywords() {
  const custom = process.env.TELEGRAM_DISCOVERY_KEYWORDS || "";
  if (custom.trim()) {
    return custom.split(",").map((k) => k.trim()).filter(Boolean);
  }
  return DEFAULT_SEARCH_KEYWORDS;
}

function isRelevantChat(chat) {
  const text = `${chat.title || ""} ${chat.username || ""}`.toLowerCase();
  return RELEVANCE_TERMS.some((term) => text.includes(term));
}

function chatToTarget(chat) {
  if (chat.username) return chat.username;
  return null; // private groups without username can't be re-joined by search
}

function shouldRunDiscovery(store) {
  if (process.env.TELEGRAM_AUTO_DISCOVER === "false") return false;
  if (!store.lastRun) return true;

  const intervalHours = parseInt(process.env.TELEGRAM_DISCOVERY_INTERVAL_HOURS || "24");
  const last = new Date(store.lastRun).getTime();
  return Date.now() - last > intervalHours * 60 * 60 * 1000;
}

function normalizeChannelTarget(ch) {
  const trimmed = ch.trim();
  if (trimmed.startsWith("https://t.me/")) {
    const pathPart = trimmed.replace("https://t.me/", "");
    if (pathPart.startsWith("+") || pathPart.startsWith("joinchat/")) return trimmed;
    return pathPart.split("/")[0].replace(/^@/, "");
  }
  return trimmed.replace(/^@/, "");
}

async function joinChannelList(tg, channels) {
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
 * Search Telegram for public channels/groups related to freelance work.
 */
export async function discoverChannels(tg, { force = false } = {}) {
  const store = loadDiscoveryStore();
  if (!force && !shouldRunDiscovery(store)) {
    logger.info("Skipping channel discovery (ran recently)", { platform: PLATFORM });
    return [];
  }

  const keywords = getSearchKeywords();
  const maxJoins = parseInt(process.env.TELEGRAM_MAX_DISCOVERY_JOINS || "10");
  const found = new Map();

  logger.info(`Searching Telegram for project channels (${keywords.length} keywords)...`, {
    platform: PLATFORM,
  });

  for (const keyword of keywords) {
    try {
      const result = await tg.invoke(
        new Api.contacts.Search({ q: keyword, limit: 30 })
      );

      for (const chat of result.chats || []) {
        if (!isRelevantChat(chat)) continue;
        const target = chatToTarget(chat);
        if (!target) continue;

        found.set(target, {
          username: target,
          title: chat.title || target,
          keyword,
          members: chat.participantsCount || 0,
        });
      }
    } catch (err) {
      logger.warn(`Search failed for "${keyword}": ${err.message}`, { platform: PLATFORM });
    }
    await new Promise((r) => setTimeout(r, 2000));
  }

  const configured = (process.env.TELEGRAM_MONITOR_CHATS || "")
    .split(",")
    .map((c) => c.replace(/^@/, "").trim().split("/").pop())
    .filter(Boolean);

  const newChannels = [];
  for (const [username, meta] of found) {
    if (configured.includes(username)) continue;
    if (store.discovered[username]) continue;
    newChannels.push(meta);
  }

  newChannels.sort((a, b) => (b.members || 0) - (a.members || 0));
  const toJoin = newChannels.slice(0, maxJoins);

  if (toJoin.length > 0) {
    logger.info(
      `Found ${newChannels.length} new channels, joining top ${toJoin.length}...`,
      { platform: PLATFORM }
    );
    for (const ch of toJoin) {
      console.log(`  → @${ch.username} (${ch.title}) — found via "${ch.keyword}"`);
    }
    await joinChannelList(tg, toJoin.map((c) => c.username));
  } else {
    logger.info("No new project channels found this discovery run", { platform: PLATFORM });
  }

  for (const ch of toJoin) {
    store.discovered[ch.username] = {
      ...ch,
      joinedAt: new Date().toISOString(),
    };
  }
  store.lastRun = new Date().toISOString();
  saveDiscoveryStore(store);

  return toJoin;
}

/**
 * Global Telegram search for recent job-like messages.
 */
export async function searchGlobalJobPosts(tg, onJobFound, { hasSeenJob, markJobSeen, isJobPost }) {
  const queries = [
    "looking for developer",
    "need developer",
    "hire developer",
    "freelance project",
    "need someone to build",
  ];

  logger.info("Running global Telegram job search...", { platform: PLATFORM });

  for (const query of queries) {
    try {
      const messages = await tg.getMessages(undefined, { search: query, limit: 15 });

      for (const msg of messages) {
        const text = msg.text || msg.message || "";
        const chatId = msg.peerId?.channelId || msg.peerId?.chatId || msg.peerId?.userId;
        const msgId = `tg-global-${chatId}-${msg.id}`;

        if (hasSeenJob(msgId)) continue;
        if (!isJobPost(text)) continue;

        markJobSeen(msgId, { platform: PLATFORM, source: "global-search" });

        let chatName = String(chatId);
        let senderUsername = "unknown";
        try {
          const chat = await tg.getEntity(msg.peerId);
          chatName = chat.username ? `@${chat.username}` : chat.title || chatName;
        } catch {}

        const senderId = msg.fromId?.userId;
        if (senderId) {
          try {
            const sender = await tg.getEntity(senderId);
            senderUsername = sender.username ? `@${sender.username}` : String(senderId);
          } catch {
            senderUsername = String(senderId);
          }
        }

        const job = {
          id: msgId,
          title: text.slice(0, 100) + (text.length > 100 ? "..." : ""),
          description: text,
          platform: PLATFORM,
          chat: chatName,
          messageId: msg.id,
          senderId,
          senderUsername,
          link: chatName.startsWith("@")
            ? `https://t.me/${chatName.slice(1)}/${msg.id}`
            : "",
          source: "global-search",
        };

        logger.info(`Global search hit in ${chatName}: "${job.title}"`, { platform: PLATFORM });

        if (!hasActionableContact(job)) {
          logger.info(`Ignored global hit — no contact info`, { platform: PLATFORM });
          continue;
        }

        if (onJobFound) await onJobFound(job);
      }
    } catch (err) {
      logger.warn(`Global search failed for "${query}": ${err.message}`, { platform: PLATFORM });
    }
    await new Promise((r) => setTimeout(r, 3000));
  }
}

export { DISCOVERY_FILE };
