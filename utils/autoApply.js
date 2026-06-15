/**
 * Auto-apply engine — submits pitch on apply links when AUTO_APPLY=true
 */

import { existsSync } from "fs";
import path from "path";
import { fileURLToPath } from "url";
import logger from "./logger.js";
import { launchBrowser, newPageContext, goto } from "./playwright.js";
import { randomDelay } from "./rateLimiter.js";
import { getResumePath } from "./resume.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CONFIG_DIR = path.join(__dirname, "../config");

export function shouldAutoApply() {
  return process.env.AUTO_APPLY === "true" || process.env.AUTO_SEND_PITCHES === "true";
}

export function getSessionPath(platform) {
  return path.join(CONFIG_DIR, `${platform}-storage.json`);
}

const PROPOSAL_SELECTORS = [
  'textarea[name="description"]',
  'textarea[name="proposal"]',
  'textarea[name="message"]',
  'textarea[name="bid_description"]',
  'textarea[placeholder*="proposal" i]',
  'textarea[placeholder*="describe" i]',
  'textarea[placeholder*="message" i]',
  'textarea[aria-label*="comment" i]',
  'div[contenteditable="true"][role="textbox"]',
  'textarea',
];

const SUBMIT_SELECTORS = [
  'button[type="submit"]',
  'input[type="submit"]',
  'button:has-text("Submit")',
  'button:has-text("Place Bid")',
  'button:has-text("Send Proposal")',
  'button:has-text("Apply")',
  'button:has-text("Post")',
  'button:has-text("Comment")',
  'button:has-text("Send")',
];

async function fillProposal(page, pitch) {
  for (const sel of PROPOSAL_SELECTORS) {
    const loc = page.locator(sel).first();
    if ((await loc.count()) > 0 && (await loc.isVisible().catch(() => false))) {
      await loc.click();
      await loc.fill(pitch);
      return true;
    }
  }

  // contenteditable div (Reddit, some modern UIs)
  const editable = page.locator('div[contenteditable="true"]').first();
  if ((await editable.count()) > 0) {
    await editable.click();
    await page.keyboard.type(pitch.slice(0, 5000));
    return true;
  }

  return false;
}

const FILE_INPUT_SELECTORS = [
  'input[type="file"][accept*="pdf" i]',
  'input[type="file"][name*="resume" i]',
  'input[type="file"][name*="attachment" i]',
  'input[type="file"][name*="cv" i]',
  'input[type="file"]',
];

async function attachResume(page) {
  const resumePath = getResumePath();
  if (!resumePath) return false;

  for (const sel of FILE_INPUT_SELECTORS) {
    const loc = page.locator(sel).first();
    if ((await loc.count()) > 0) {
      try {
        await loc.setInputFiles(resumePath);
        logger.info("Resume attached to apply form", { platform: "auto-apply" });
        return true;
      } catch {
        // try next selector
      }
    }
  }

  return false;
}

async function clickSubmit(page) {
  for (const sel of SUBMIT_SELECTORS) {
    const loc = page.locator(sel).first();
    if ((await loc.count()) > 0 && (await loc.isEnabled().catch(() => false))) {
      await loc.click();
      return true;
    }
  }
  return false;
}

async function applyWithSession(job, pitch, platform) {
  const sessionFile = getSessionPath(platform);

  if (!existsSync(sessionFile)) {
    logger.warn(`No ${platform} session — run: npm run ${platform}:login`, { platform });
    return { status: "draft", reason: "no_session" };
  }

  if (!job.link) {
    return { status: "draft", reason: "no_link" };
  }

  let browser;
  try {
    browser = await launchBrowser();
    const { page } = await newPageContext(browser, sessionFile);

    logger.info(`Auto-applying on ${platform}: ${job.link}`, { platform });
    await goto(page, job.link);
    await randomDelay(2000, 4000);

    if (page.url().includes("login") || page.url().includes("signin")) {
      logger.warn(`${platform} session expired — run: npm run ${platform}:login`, { platform });
      return { status: "draft", reason: "session_expired" };
    }

    // Platform-specific pre-steps
    await runPlatformPreSteps(page, platform, job);

    const filled = await fillProposal(page, pitch);
    if (!filled) {
      logger.warn(`Could not find proposal field on ${platform}`, { platform });
      return { status: "draft", reason: "no_form_field" };
    }

    const resumeAttached = await attachResume(page);

    await randomDelay(1000, 2000);

    // Freelancer bid amount if field exists
    if (platform === "freelancer") {
      const rate = process.env.HOURLY_RATE_USD || "25";
      const bidInput = page.locator('input[name="amount"], input[name="bid_amount"], input[placeholder*="bid" i]').first();
      if ((await bidInput.count()) > 0) {
        await bidInput.fill(rate);
      }
    }

    const submitted = await clickSubmit(page);
    if (!submitted) {
      logger.warn(`Could not find submit button on ${platform}`, { platform });
      return { status: "draft", reason: "no_submit_button" };
    }

    await randomDelay(2000, 3000);
    logger.info(`Applied successfully on ${platform}`, { platform });
    return { status: "sent", link: job.link, resumeAttached };
  } catch (err) {
    logger.error(`Auto-apply failed on ${platform}: ${err.message}`, { platform });
    return { status: "error", error: err.message };
  } finally {
    if (browser) await browser.close();
  }
}

async function runPlatformPreSteps(page, platform, job) {
  if (platform === "freelancer") {
    const bidBtn = page.locator('button:has-text("Bid"), a:has-text("Bid Now"), a:has-text("Place Bid")').first();
    if ((await bidBtn.count()) > 0) {
      await bidBtn.click();
      await randomDelay(1500, 2500);
    }
  }

  if (platform === "workana") {
    const applyBtn = page.locator('a:has-text("Submit proposal"), button:has-text("Submit proposal"), a:has-text("Apply")').first();
    if ((await applyBtn.count()) > 0) {
      await applyBtn.click();
      await randomDelay(1500, 2500);
    }
  }

  if (platform === "peopleperhour") {
    const applyBtn = page.locator('a:has-text("Send proposal"), button:has-text("Send proposal"), a:has-text("Apply")').first();
    if ((await applyBtn.count()) > 0) {
      await applyBtn.click();
      await randomDelay(1500, 2500);
    }
  }

  if (platform === "reddit") {
    // Scroll to comment box
    await page.evaluate(() => window.scrollBy(0, 800));
    await randomDelay(1000, 1500);
  }

  if (platform === "linkedin") {
    const easyApply = page.locator('button:has-text("Easy Apply"), button:has-text("Apply")').first();
    if ((await easyApply.count()) > 0) {
      await easyApply.click();
      await randomDelay(2000, 3000);
    }
  }
}

export async function autoApplyToJob(job, pitch) {
  if (!shouldAutoApply()) {
    return { status: "draft", link: job.link, pitch };
  }

  const sessionPlatforms = [
    "freelancer",
    "workana",
    "peopleperhour",
    "reddit",
    "linkedin",
    "guru",
    "truelancer",
    "contra",
    "fiverr",
    "twitter",
  ];

  if (sessionPlatforms.includes(job.platform)) {
    return applyWithSession(job, pitch, job.platform);
  }

  // Platforms with other apply methods handled elsewhere (telegram, email)
  return { status: "draft", link: job.link, pitch };
}
