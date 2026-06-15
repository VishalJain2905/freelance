/**
 * WhatsApp outreach — send pitches via your WhatsApp account (whatsapp-web.js)
 *
 * Setup once:
 *   npm run whatsapp:login   → scan QR in terminal
 *   WHATSAPP_ENABLED=true in .env
 */

import pkg from "whatsapp-web.js";
import logger from "./logger.js";
import { hasPitched, markPitched } from "./jobStore.js";
import { shouldAutoApply } from "./autoApply.js";
import { getWhatsAppNumber } from "./contactFilter.js";
import { getResumeFilename, getResumePath } from "./resume.js";

const { Client, LocalAuth, MessageMedia } = pkg;

const PLATFORM = "whatsapp";
let client = null;
let isReady = false;
let initPromise = null;

export function isWhatsAppEnabled() {
  return process.env.WHATSAPP_ENABLED === "true";
}

export async function initWhatsApp({ waitForReady = false } = {}) {
  if (!isWhatsAppEnabled()) return null;
  if (isReady && client) return client;
  if (initPromise) return initPromise;

  initPromise = new Promise((resolve) => {
    client = new Client({
      authStrategy: new LocalAuth({ dataPath: "./config/whatsapp-session" }),
      puppeteer: {
        headless: true,
        args: ["--no-sandbox", "--disable-setuid-sandbox"],
      },
    });

    client.on("ready", () => {
      isReady = true;
      logger.info("WhatsApp connected and ready", { platform: PLATFORM });
      resolve(client);
    });

    client.on("authenticated", () => {
      logger.info("WhatsApp authenticated", { platform: PLATFORM });
    });

    client.on("auth_failure", (msg) => {
      logger.error(`WhatsApp auth failed: ${msg}`, { platform: PLATFORM });
      initPromise = null;
      resolve(null);
    });

    client.on("disconnected", () => {
      isReady = false;
      client = null;
      initPromise = null;
      logger.warn("WhatsApp disconnected", { platform: PLATFORM });
    });

    client.initialize().catch((err) => {
      logger.error(`WhatsApp init error: ${err.message}`, { platform: PLATFORM });
      initPromise = null;
      resolve(null);
    });

    if (!waitForReady) {
      // Don't block agent startup — messages wait for ready event
      setTimeout(() => resolve(client), 1000);
    }
  });

  return initPromise;
}

async function waitUntilReady(timeoutMs = 60000) {
  const start = Date.now();
  while (!isReady && Date.now() - start < timeoutMs) {
    await new Promise((r) => setTimeout(r, 1000));
  }
  return isReady;
}

export async function sendPitchWhatsApp({
  phone,
  pitch,
  jobId,
  jobTitle,
  introPrefix,
  attachResume = true,
}) {
  if (!isWhatsAppEnabled()) {
    return { status: "skipped", reason: "disabled" };
  }

  const number = phone?.replace(/\D/g, "").length >= 10 ? phone.replace(/\D/g, "") : getWhatsAppNumber({ phone, whatsapp: phone });
  if (!number) {
    return { status: "skipped", reason: "invalid_number" };
  }

  const pitchKey = `whatsapp-${jobId || number}`;
  if (hasPitched(pitchKey)) {
    logger.info(`Already WhatsApp'd ${number}. Skipping.`, { platform: PLATFORM });
    return { status: "duplicate" };
  }

  if (!shouldAutoApply()) {
    logger.info(`[DRAFT] WhatsApp pitch ready for +${number}`, { platform: PLATFORM });
    return { status: "draft", to: number, pitch };
  }

  await initWhatsApp();
  const ready = await waitUntilReady();
  if (!ready || !client) {
    logger.warn("WhatsApp not ready — run: npm run whatsapp:login", { platform: PLATFORM });
    return { status: "draft", reason: "not_ready" };
  }

  const chatId = `${number}@c.us`;
  const defaultIntro = `Hi! I saw your project${jobTitle ? `: "${jobTitle.slice(0, 80)}"` : ""}.\n\n`;
  const message = (introPrefix ?? defaultIntro) + pitch;

  try {
    await client.sendMessage(chatId, message);

    const resumePath = attachResume ? getResumePath() : null;
    let resumeAttached = false;
    if (resumePath) {
      const media = MessageMedia.fromFilePath(resumePath);
      await client.sendMessage(chatId, media, {
        caption: `Here's my resume — ${getResumeFilename()}`,
      });
      resumeAttached = true;
    }

    markPitched(pitchKey, { to: number, platform: PLATFORM, jobId, resumeAttached });
    logger.info(
      `WhatsApp sent to +${number}${resumeAttached ? " (with resume)" : ""}`,
      { platform: PLATFORM }
    );
    return { status: "sent", to: number, resumeAttached };
  } catch (err) {
    logger.error(`WhatsApp send failed to +${number}: ${err.message}`, { platform: PLATFORM });
    return { status: "error", error: err.message };
  }
}

export async function stopWhatsApp() {
  if (client) {
    await client.destroy();
    client = null;
    isReady = false;
    initPromise = null;
  }
}
