import { scrapeJobList } from "../utils/jobListScraper.js";
import logger from "../utils/logger.js";

import { createApplier } from "./_apply.js";

const PLATFORM = "peopleperhour";

const URLS = [
  "https://www.peopleperhour.com/freelance-jobs/technology-programming",
  "https://www.peopleperhour.com/freelance-jobs/artificial-intelligence",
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
          const links = Array.from(
            document.querySelectorAll('a[href*="/freelance-jobs/"], a[href*="/hourlie/"]')
          );
          const out = [];
          const seen = new Set();
          for (const a of links) {
            const href = a.href?.split("?")[0];
            if (!href || seen.has(href)) continue;
            if (href.endsWith("/technology-programming") || href.endsWith("/artificial-intelligence"))
              continue;
            const title = a.innerText?.trim() || a.getAttribute("title") || "";
            if (title.length < 8) continue;
            seen.add(href);
            out.push({
              id: href.split("/").filter(Boolean).pop(),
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
    logger.warn("PeoplePerHour: no jobs found (page may require login)", { platform: PLATFORM });
  }
  return all;
}

export const applyToJob = createApplier(PLATFORM);
