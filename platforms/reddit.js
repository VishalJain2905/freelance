import logger from "../utils/logger.js";
import { finalizeJobs, isDevRelated } from "../utils/scrapeHelpers.js";
import { launchBrowser, newPageContext, goto } from "../utils/playwright.js";
import { dedupeByLink } from "../utils/jobListScraper.js";

import { createApplier } from "./_apply.js";

const PLATFORM = "reddit";

const SUBREDDITS = ["forhire", "freelance", "webdev", "freelancedevelopers", "jobbit"];

async function fetchFromPullPush(subreddit) {
  const url = `https://api.pullpush.io/reddit/search/submission/?subreddit=${subreddit}&size=30&sort=desc`;
  const res = await fetch(url, {
    headers: { "User-Agent": "freelance-agent/1.0" },
  });
  if (!res.ok) throw new Error(`PullPush HTTP ${res.status}`);
  const json = await res.json();
  return json.data || [];
}

function postToJob(post, subreddit) {
  const text = `${post.title || ""}\n${post.selftext || ""}`;
  return {
    id: post.id,
    title: post.title,
    description: text,
    link: `https://www.reddit.com${post.permalink}`,
    subreddit,
    platform: PLATFORM,
  };
}

function isHiringPost(post) {
  const title = post.title || "";
  const flair = post.link_flair_text || "";
  return /\[hiring\]/i.test(title) || /^hiring$/i.test(flair);
}

async function fetchFromBrowser(subreddit) {
  let browser;
  try {
    browser = await launchBrowser();
    const { page } = await newPageContext(browser);
    await goto(page, `https://www.reddit.com/r/${subreddit}/search/?q=Hiring&restrict_sr=1&sort=new`);
    await page.waitForTimeout(3000);

    return await page.evaluate((sub) => {
      const links = Array.from(document.querySelectorAll('a[href*="/comments/"]'));
      const jobs = [];
      const seen = new Set();
      for (const a of links) {
        const title = a.innerText?.trim();
        if (!title || !/\[hiring\]/i.test(title)) continue;
        const href = a.href.split("?")[0];
        if (seen.has(href)) continue;
        seen.add(href);
        jobs.push({
          id: href.split("/comments/")[1]?.split("/")[0] || href,
          title,
          description: title,
          link: href,
          subreddit: sub,
        });
      }
      return jobs.slice(0, 20);
    }, subreddit);
  } finally {
    if (browser) await browser.close();
  }
}

export async function getNewJobs() {
  logger.info("Scanning Reddit for [Hiring] dev posts...", { platform: PLATFORM });
  const all = [];

  for (const sub of SUBREDDITS) {
    try {
      const posts = await fetchFromPullPush(sub);
      for (const post of posts) {
        if (!isHiringPost(post)) continue;
        if (!isDevRelated(`${post.title} ${post.selftext || ""}`)) continue;
        all.push(postToJob(post, sub));
      }
    } catch {
      try {
        const browserJobs = await fetchFromBrowser(sub);
        all.push(...browserJobs.filter((j) => isDevRelated(j.description)));
      } catch (err) {
        logger.warn(`Reddit r/${sub} failed: ${err.message}`, { platform: PLATFORM });
      }
    }
  }

  const unique = dedupeByLink(all);
  return finalizeJobs(unique, PLATFORM);
}

export const applyToJob = createApplier(PLATFORM);
