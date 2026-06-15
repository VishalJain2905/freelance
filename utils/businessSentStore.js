/**
 * Save JSON record when business outreach was actually sent.
 */

import { writeFileSync, mkdirSync, existsSync } from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SENT_DIR = path.join(__dirname, "../business-outreach/sent");

export function saveSentBusinessOutreach({ business, pitch, websiteCheck, subject, results }) {
  const sent = results?.some((r) => r.status === "sent");
  if (!sent) return null;

  if (!existsSync(SENT_DIR)) mkdirSync(SENT_DIR, { recursive: true });

  const record = {
    business,
    pitch,
    subject,
    websiteCheck,
    sentAt: new Date().toISOString(),
    channels: results.filter((r) => r.status === "sent"),
  };

  const safeName = String(business.name || "business")
    .replace(/[^a-zA-Z0-9-_]/g, "_")
    .slice(0, 40);

  const filename = path.join(SENT_DIR, `${safeName}-${Date.now()}.json`);
  writeFileSync(filename, JSON.stringify(record, null, 2));
  return filename;
}
