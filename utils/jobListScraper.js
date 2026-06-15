/**
 * Generic Playwright job list scraper
 */

import { launchBrowser, newPageContext, goto } from "./playwright.js";
import { finalizeJobs, isDevRelated } from "./scrapeHelpers.js";
import logger from "./logger.js";

export async function scrapeJobList({ platform, url, extractJobs, filterDev = true }) {
  let browser;
  try {
    browser = await launchBrowser();
    const { page } = await newPageContext(browser);
    await goto(page, url);
    const raw = await extractJobs(page);
    const jobs = filterDev
      ? raw.filter((j) => isDevRelated(`${j.title} ${j.description || ""}`))
      : raw;
    return finalizeJobs(jobs, platform);
  } catch (err) {
    logger.error(`${platform} scrape failed: ${err.message}`, { platform });
    return [];
  } finally {
    if (browser) await browser.close();
  }
}

export function dedupeByLink(jobs) {
  const seen = new Set();
  return jobs.filter((j) => {
    if (!j.link || seen.has(j.link)) return false;
    seen.add(j.link);
    return true;
  });
}
