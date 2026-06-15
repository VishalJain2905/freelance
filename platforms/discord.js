/**
 * Discord — public job boards that post to web (Discord itself needs bot/user in servers).
 * Scrapes known public Discord job listing sites + optional invite pages from env.
 */

import logger from "../utils/logger.js";
import { finalizeJobs, isDevRelated } from "../utils/scrapeHelpers.js";
import { launchBrowser, newPageContext, goto } from "../utils/playwright.js";

import { createApplier } from "./_apply.js";

const PLATFORM = "discord";

const JOB_BOARD_URLS = [
  "https://www.reddit.com/r/discordjobs/new/",
  "https://www.reddit.com/r/gameDevClassifieds/search/?q=Hiring&restrict_sr=1&sort=new",
];

export async function getNewJobs() {
  logger.info("Scanning Discord-related job boards...", { platform: PLATFORM });
  let browser;
  const all = [];

  try {
    browser = await launchBrowser();
    const { page } = await newPageContext(browser);

    for (const url of JOB_BOARD_URLS) {
      try {
        await goto(page, url);
        await page.waitForTimeout(3000);

        const posts = await page.evaluate(() => {
          return Array.from(document.querySelectorAll('a[href*="/comments/"]'))
            .map((a) => ({
              title: a.innerText?.trim(),
              link: a.href.split("?")[0],
            }))
            .filter((p) => p.title && p.title.length > 15 && /hiring|paid|commission|\$/i.test(p.title))
            .slice(0, 15);
        });

        for (const p of posts) {
          if (!isDevRelated(p.title)) continue;
          all.push({
            id: p.link.split("/comments/")[1]?.split("/")[0] || p.link,
            title: p.title,
            description: p.title,
            link: p.link,
          });
        }
      } catch (err) {
        logger.warn(`Discord board scrape failed: ${err.message}`, { platform: PLATFORM });
      }
    }

    return finalizeJobs(all, PLATFORM);
  } catch (err) {
    logger.error(`Discord scrape failed: ${err.message}`, { platform: PLATFORM });
    return [];
  } finally {
    if (browser) await browser.close();
  }
}

export const applyToJob = createApplier(PLATFORM);
