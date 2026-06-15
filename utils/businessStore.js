/**
 * Track businesses we've already contacted (avoid duplicate outreach).
 */

import { readFileSync, writeFileSync, existsSync, mkdirSync } from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const LOGS_DIR = path.join(__dirname, "../logs");
const STORE_PATH = path.join(LOGS_DIR, "business-store.json");

function load() {
  if (!existsSync(STORE_PATH)) return { contacted: {} };
  try {
    return JSON.parse(readFileSync(STORE_PATH, "utf8"));
  } catch {
    return { contacted: {} };
  }
}

function save(store) {
  if (!existsSync(LOGS_DIR)) mkdirSync(LOGS_DIR, { recursive: true });
  writeFileSync(STORE_PATH, JSON.stringify(store, null, 2));
}

export function hasContactedBusiness(id) {
  return !!load().contacted[id];
}

export function markBusinessContacted(id, meta = {}) {
  const store = load();
  store.contacted[id] = { ...meta, contactedAt: new Date().toISOString() };
  save(store);
}

export function getBusinessStats() {
  const store = load();
  const today = new Date().toISOString().slice(0, 10);
  const contacted = Object.values(store.contacted);
  return {
    totalContacted: contacted.length,
    contactedToday: contacted.filter((c) => c.contactedAt?.startsWith(today)).length,
  };
}
