/**
 * LinkedIn Platform Connector
 *
 * Scrapes public LinkedIn job listings — no login required.
 * Login-based scraping is unreliable (CAPTCHA, timeouts), so we use guest search.
 */

import logger from "../utils/logger.js";
import { hasSeenJob, markJobSeen } from "../utils/jobStore.js";
import { randomDelay } from "../utils/rateLimiter.js";
import { launchBrowser, newPageContext, goto } from "../utils/playwright.js";

import { createApplier } from "./_apply.js";

const PLATFORM = "linkedin";

const SEARCH_QUERIES = [
  "freelance react node developer remote",
  "contract python backend developer remote",
  "flutter developer freelance",
  "AI automation developer contract",
  "fullstack developer freelance remote",
];

function buildSearchUrl(query) {
  const encoded = encodeURIComponent(query);
  return `https://www.linkedin.com/jobs/search/?keywords=${encoded}&f_JT=C&f_WT=2&sortBy=DD`;
}

async function scrapeLinkedInJobs(page, url) {
  await goto(page, url);
  await randomDelay(2000, 4000);

  await page.evaluate(() => window.scrollBy(0, 1200));
  await randomDelay(1500, 2500);

  const jobs = await page.evaluate(() => {
    const cards = document.querySelectorAll(
      ".job-card-container, .jobs-search-results__list-item, [data-occludable-job-id], .base-search-card"
    );

    return Array.from(cards).map((card) => {
      const titleEl = card.querySelector(".job-card-list__title, .base-search-card__title, h3");
      const companyEl = card.querySelector(".job-card-container__company-name, .base-search-card__subtitle, h4");
      const locationEl = card.querySelector(".job-card-container__metadata-item, .job-search-card__location");
      const linkEl = card.querySelector("a[href*='/jobs/view/']");
      const jobId =
        card.getAttribute("data-occludable-job-id") ||
        linkEl?.href?.match(/\/jobs\/view\/(\d+)/)?.[1] ||
        linkEl?.href ||
        Math.random().toString(36).slice(2);

      return {
        id: jobId,
        title: titleEl?.innerText?.trim() || "Untitled",
        company: companyEl?.innerText?.trim() || "",
        location: locationEl?.innerText?.trim() || "",
        link: linkEl?.href || "",
        platform: "linkedin",
      };
    });
  });

  return jobs.filter((j) => j.title !== "Untitled" && j.link);
}

export async function getNewJobs() {
  logger.info("Scanning LinkedIn (public job search, no login)...", { platform: PLATFORM });

  let browser;
  try {
    browser = await launchBrowser();
    const { page } = await newPageContext(browser);

    const allJobs = [];
    for (const query of SEARCH_QUERIES) {
      const url = buildSearchUrl(query);
      const jobs = await scrapeLinkedInJobs(page, url);
      await randomDelay(2000, 4000);

      for (const job of jobs) {
        const jobId = `linkedin-${job.id}`;
        if (hasSeenJob(jobId)) continue;
        markJobSeen(jobId, { title: job.title, platform: PLATFORM });
        allJobs.push(job);
      }
    }

    logger.info(`Found ${allJobs.length} new LinkedIn jobs`, { platform: PLATFORM });
    return allJobs;
  } catch (err) {
    logger.error(`LinkedIn scrape failed: ${err.message}`, { platform: PLATFORM });
    return [];
  } finally {
    if (browser) await browser.close();
  }
}

export const applyToJob = createApplier(PLATFORM);
