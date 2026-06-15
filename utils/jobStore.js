/**
 * Simple file-based job store to track seen jobs and prevent duplicate pitches.
 */

import { readFileSync, writeFileSync, existsSync } from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const STORE_PATH = path.join(__dirname, "../logs/job-store.json");

function load() {
  if (!existsSync(STORE_PATH)) return { seenIds: {}, pitchedIds: {} };
  try {
    return JSON.parse(readFileSync(STORE_PATH, "utf8"));
  } catch {
    return { seenIds: {}, pitchedIds: {} };
  }
}

function save(store) {
  writeFileSync(STORE_PATH, JSON.stringify(store, null, 2));
}

export function hasSeenJob(id) {
  return !!load().seenIds[id];
}

export function markJobSeen(id, meta = {}) {
  const store = load();
  store.seenIds[id] = { ...meta, seenAt: new Date().toISOString() };
  save(store);
}

export function hasPitched(id) {
  return !!load().pitchedIds[id];
}

export function markPitched(id, pitchMeta = {}) {
  const store = load();
  store.pitchedIds[id] = { ...pitchMeta, pitchedAt: new Date().toISOString() };
  save(store);
}

export function getPitchStats() {
  const store = load();
  const today = new Date().toISOString().slice(0, 10);
  const todayPitches = Object.values(store.pitchedIds).filter((p) =>
    p.pitchedAt?.startsWith(today)
  );
  return {
    totalSeen: Object.keys(store.seenIds).length,
    totalPitched: Object.keys(store.pitchedIds).length,
    pitchedToday: todayPitches.length,
  };
}
