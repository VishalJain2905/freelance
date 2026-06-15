/**
 * Fiverr Platform Connector
 *
 * Fiverr blocks automated login (PerimeterX). Use saved session instead:
 *   npm run fiverr:login   → log in manually once in the browser
 *   npm start              → uses saved session to read briefs
 */

import { existsSync } from "fs";
import path from "path";
import { fileURLToPath } from "url";
import logger from "../utils/logger.js";
import { hasSeenJob, markJobSeen } from "../utils/jobStore.js";
import { randomDelay } from "../utils/rateLimiter.js";
import { launchBrowser, newPageContext, goto } from "../utils/playwright.js";
import { createApplier } from "./_apply.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SESSION_FILE = path.join(__dirname, "../config/fiverr-storage.json");
const PLATFORM = "fiverr";
const BRIEFS_URL = "https://www.fiverr.com/briefs";

export async function getNewJobs() {
  if (!existsSync(SESSION_FILE)) {
    logger.warn(
      "Fiverr session not found. Run: npm run fiverr:login (log in once in the browser window)",
      { platform: PLATFORM }
    );
    return [];
  }

  logger.info("Scanning Fiverr briefs using saved session...", { platform: PLATFORM });

  let browser;
  try {
    browser = await launchBrowser();
    const { page } = await newPageContext(browser, SESSION_FILE);

    await goto(page, BRIEFS_URL);
    await randomDelay(2000, 4000);

    const onLoginPage = page.url().includes("/login");
    if (onLoginPage) {
      logger.warn("Fiverr session expired. Run: npm run fiverr:login", { platform: PLATFORM });
      return [];
    }

    const briefs = await page.evaluate(() => {
      const cards = document.querySelectorAll(
        "[class*='brief'], [class*='request'], article, [data-testid*='brief']"
      );
      return Array.from(cards).map((card) => ({
        title: card.querySelector("h1, h2, h3, .title")?.innerText?.trim() || "Untitled",
        description: card.querySelector("p, .description")?.innerText?.trim() || "",
        budget: card.querySelector("[class*='budget'], [class*='price']")?.innerText?.trim() || "",
        link: card.querySelector("a")?.href || "",
        id:
          card.getAttribute("data-id") ||
          card.querySelector("a")?.href?.split("/").pop() ||
          Math.random().toString(36).slice(2),
      }));
    });

    const newBriefs = [];
    for (const brief of briefs) {
      if (brief.title === "Untitled") continue;
      const jobId = `fiverr-${brief.id}`;
      if (hasSeenJob(jobId)) continue;
      markJobSeen(jobId, { title: brief.title, platform: PLATFORM });
      newBriefs.push({ ...brief, platform: PLATFORM });
    }

    logger.info(`Found ${newBriefs.length} new briefs`, { platform: PLATFORM });
    return newBriefs;
  } catch (err) {
    logger.error(`Fiverr scrape failed: ${err.message}`, { platform: PLATFORM });
    return [];
  } finally {
    if (browser) await browser.close();
  }
}

export const applyToJob = createApplier(PLATFORM);

export { SESSION_FILE };
