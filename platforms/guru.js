import { scrapeJobList } from "../utils/jobListScraper.js";
import logger from "../utils/logger.js";

import { createApplier } from "./_apply.js";

const PLATFORM = "guru";

const URLS = [
  "https://www.guru.com/d/jobs/q/development/",
  "https://www.guru.com/d/jobs/q/react/",
  "https://www.guru.com/d/jobs/q/python/",
];

export async function getNewJobs() {
  const all = [];
  for (const url of URLS) {
    const jobs = await scrapeJobList({
      platform: PLATFORM,
      url,
      extractJobs: async (page) => {
        await page.waitForTimeout(3000);
        return page.evaluate(() => {
          const links = Array.from(
            document.querySelectorAll('a[href*="/job/"], a[href*="/jobs/"]')
          );
          const out = [];
          const seen = new Set();
          for (const a of links) {
            const href = a.href?.split("?")[0];
            if (!href || seen.has(href) || !href.includes("/job")) continue;
            const title = a.innerText?.trim();
            if (!title || title.length < 8) continue;
            seen.add(href);
            out.push({
              id: href.split("/").pop(),
              title,
              description: title,
              link: href,
            });
          }
          return out;
        });
      },
    });
    all.push(...jobs);
  }

  if (all.length === 0) {
    logger.warn("Guru: no jobs found (may need login in browser)", { platform: PLATFORM });
  }
  return all;
}

export const applyToJob = createApplier(PLATFORM);
