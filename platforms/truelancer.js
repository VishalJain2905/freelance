import { scrapeJobList } from "../utils/jobListScraper.js";
import logger from "../utils/logger.js";

import { createApplier } from "./_apply.js";

const PLATFORM = "truelancer";

const URLS = [
  "https://www.truelancer.com/projects?q=react",
  "https://www.truelancer.com/projects?q=python",
  "https://www.truelancer.com/projects?q=flutter",
];

export async function getNewJobs() {
  const all = [];
  for (const url of URLS) {
    const jobs = await scrapeJobList({
      platform: PLATFORM,
      url,
      extractJobs: async (page) => {
        await page.waitForTimeout(4000);
        return page.evaluate(() => {
          const cards = Array.from(document.querySelectorAll("a"));
          const out = [];
          const seen = new Set();
          for (const a of cards) {
            const href = a.href || "";
            if (!href.includes("truelancer.com") || !href.match(/project|job|work/i)) continue;
            if (href.includes("/projects?q=") || href.includes("/signup")) continue;
            const key = href.split("?")[0];
            if (seen.has(key)) continue;
            const title = a.innerText?.trim();
            if (!title || title.length < 10) continue;
            seen.add(key);
            out.push({
              id: key.split("/").pop(),
              title,
              description: title,
              link: key,
            });
          }
          return out;
        });
      },
    });
    all.push(...jobs);
  }

  if (all.length === 0) {
    logger.warn("Truelancer: no jobs found", { platform: PLATFORM });
  }
  return all;
}

export const applyToJob = createApplier(PLATFORM);
