import { existsSync } from "fs";
import path from "path";
import { fileURLToPath } from "url";
import logger from "../utils/logger.js";
import { finalizeJobs, isDevRelated } from "../utils/scrapeHelpers.js";
import { launchBrowser, newPageContext, goto } from "../utils/playwright.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SESSION_FILE = path.join(__dirname, "../config/twitter-storage.json");
import { createApplier } from "./_apply.js";

const PLATFORM = "twitter";

const SEARCHES = [
  "hiring developer",
  "need developer",
  "freelance developer",
  "#hiring react",
  "#freelance developer",
];

export async function getNewJobs() {
  if (!existsSync(SESSION_FILE)) {
    logger.warn("Twitter: run npm run twitter:login first (X requires login)", { platform: PLATFORM });
    return [];
  }

  logger.info("Scanning X/Twitter for hiring posts...", { platform: PLATFORM });
  let browser;
  const all = [];

  try {
    browser = await launchBrowser();
    const { page } = await newPageContext(browser, SESSION_FILE);

    for (const q of SEARCHES) {
      const url = `https://x.com/search?q=${encodeURIComponent(q)}&src=typed_query&f=live`;
      await goto(page, url);
      await page.waitForTimeout(4000);

      if (page.url().includes("login")) {
        logger.warn("Twitter session expired — run npm run twitter:login", { platform: PLATFORM });
        break;
      }

      const tweets = await page.evaluate(() => {
        const articles = Array.from(document.querySelectorAll("article"));
        return articles.slice(0, 15).map((el, i) => {
          const text = el.innerText?.trim() || "";
          const linkEl = el.querySelector('a[href*="/status/"]');
          return {
            id: linkEl?.href?.split("/status/")[1]?.split("?")[0] || `tw-${i}`,
            title: text.slice(0, 120),
            description: text,
            link: linkEl?.href || "",
          };
        });
      });

      for (const t of tweets) {
        if (!t.link || !isDevRelated(t.description)) continue;
        if (!/hiring|need|looking for|freelance|project/i.test(t.description)) continue;
        all.push(t);
      }
    }

    return finalizeJobs(all, PLATFORM);
  } catch (err) {
    logger.error(`Twitter scrape failed: ${err.message}`, { platform: PLATFORM });
    return [];
  } finally {
    if (browser) await browser.close();
  }
}

export const applyToJob = createApplier(PLATFORM);

export { SESSION_FILE };
