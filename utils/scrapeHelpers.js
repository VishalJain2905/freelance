/**
 * Shared helpers for job platform scrapers
 */

import logger from "./logger.js";
import { hasSeenJob, markJobSeen } from "./jobStore.js";

export function finalizeJobs(jobs, platform) {
  const fresh = [];
  for (const job of jobs) {
    const jobId = `${platform}-${job.id}`;
    if (hasSeenJob(jobId)) continue;
    markJobSeen(jobId, { title: job.title, platform });
    fresh.push({ ...job, platform });
  }
  return fresh;
}

export async function safeScrape(platform, fn) {
  try {
    return await fn();
  } catch (err) {
    logger.error(`${platform} scrape failed: ${err.message}`, { platform });
    return [];
  }
}

export const DEV_KEYWORDS = [
  "developer",
  "development",
  "programmer",
  "coding",
  "react",
  "node",
  "python",
  "flutter",
  "fullstack",
  "full stack",
  "backend",
  "frontend",
  "api",
  "web app",
  "mobile app",
  "automation",
  "ai",
  "software",
  "javascript",
  "typescript",
];

export function isDevRelated(text) {
  const lower = (text || "").toLowerCase();
  return DEV_KEYWORDS.some((k) => lower.includes(k));
}
