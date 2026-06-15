import { scrapeJobList } from "../utils/jobListScraper.js";
import logger from "../utils/logger.js";
import { existsSync } from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SESSION_FILE = path.join(__dirname, "../config/contra-storage.json");
import { createApplier } from "./_apply.js";

const PLATFORM = "contra";

export async function getNewJobs() {
  const url = "https://contra.com/opportunities";

  const jobs = await scrapeJobList({
    platform: PLATFORM,
    url,
    extractJobs: async (page) => {
      await page.waitForTimeout(5000);
      return page.evaluate(() => {
        const links = Array.from(document.querySelectorAll('a[href*="/opportunities/"], a[href*="/project/"]'));
        const out = [];
        const seen = new Set();
        for (const a of links) {
          const href = a.href?.split("?")[0];
          if (!href || seen.has(href) || href.endsWith("/opportunities")) continue;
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

  if (jobs.length === 0 && !existsSync(SESSION_FILE)) {
    logger.warn("Contra: no jobs found — run npm run contra:login if needed", { platform: PLATFORM });
  }
  return jobs;
}

export const applyToJob = createApplier(PLATFORM);

export { SESSION_FILE };
