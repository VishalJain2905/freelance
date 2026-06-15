import { scrapeJobList } from "../utils/jobListScraper.js";

import { createApplier } from "./_apply.js";

const PLATFORM = "freelancer";
const URL = "https://www.freelancer.com/jobs/software-development/";

export async function getNewJobs() {
  return scrapeJobList({
    platform: PLATFORM,
    url: URL,
    extractJobs: async (page) =>
      page.evaluate(() => {
        const links = Array.from(document.querySelectorAll('a[href*="/projects/"]'));
        const jobs = [];
        const seen = new Set();
        for (const a of links) {
          const href = a.href?.split("?")[0];
          if (!href || seen.has(href)) continue;
          const title = a.innerText?.trim();
          if (!title || title.length < 10 || title.toLowerCase().includes("bid now")) continue;
          seen.add(href);
          jobs.push({
            id: href.split("/").pop(),
            title,
            description: title,
            link: href,
          });
        }
        return jobs.slice(0, 30);
      }),
  });
}

export const applyToJob = createApplier(PLATFORM);
