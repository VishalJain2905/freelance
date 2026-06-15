/**
 * Simple in-memory rate limiter to avoid getting banned from platforms
 * and to cap how many pitches are sent per hour.
 */

const windows = {};

export function canSend(key, maxPerHour) {
  const now = Date.now();
  const windowMs = 60 * 60 * 1000;

  if (!windows[key]) windows[key] = [];

  // purge entries older than 1 hour
  windows[key] = windows[key].filter((ts) => now - ts < windowMs);

  return windows[key].length < maxPerHour;
}

export function recordSend(key) {
  if (!windows[key]) windows[key] = [];
  windows[key].push(Date.now());
}

export function currentCount(key) {
  const now = Date.now();
  const windowMs = 60 * 60 * 1000;
  if (!windows[key]) return 0;
  return windows[key].filter((ts) => now - ts < windowMs).length;
}

export async function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

export function randomDelay(minMs = 2000, maxMs = 6000) {
  return sleep(Math.floor(Math.random() * (maxMs - minMs) + minMs));
}
