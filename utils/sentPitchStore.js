/**
 * Saves a JSON record for each job where the agent actually sent a pitch
 * (email, WhatsApp, platform apply, Telegram DM, etc.)
 */

import { writeFileSync, mkdirSync, existsSync } from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { getResumeFilename, hasResume } from "./resume.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SENT_DIR = path.join(__dirname, "../sent-pitches");

function sanitizeId(id) {
  return String(id || "unknown")
    .replace(/[^a-zA-Z0-9-_]/g, "_")
    .slice(0, 80);
}

export function wasPitchSent(applyResult, outreach) {
  if (applyResult?.status === "sent") return true;
  if (outreach?.some((r) => r.status === "sent")) return true;
  return false;
}

export function saveSentPitch({ job, pitch, contacts, applyResult, outreach }) {
  if (!wasPitchSent(applyResult, outreach)) return null;

  if (!existsSync(SENT_DIR)) mkdirSync(SENT_DIR, { recursive: true });

  const channels = [];

  if (applyResult?.status === "sent") {
    channels.push({
      channel: job.platform,
      status: "sent",
      ...(applyResult.link && { link: applyResult.link }),
      ...(applyResult.to && { to: applyResult.to }),
      ...(applyResult.resumeAttached && { resumeAttached: true }),
    });
  }

  for (const r of outreach || []) {
    if (r.status === "sent") {
      channels.push({
        channel: r.channel,
        status: "sent",
        ...(r.to && { to: r.to }),
        ...(r.subject && { subject: r.subject }),
        ...(r.resumeAttached && { resumeAttached: true }),
      });
    }
  }

  const record = {
    job,
    pitch,
    contacts,
    sentAt: new Date().toISOString(),
    resumeAttached: hasResume(),
    ...(hasResume() && { resumeFilename: getResumeFilename() }),
    channels,
    applyResult: applyResult?.status === "sent" ? applyResult : undefined,
    outreach: outreach?.filter((r) => r.status === "sent"),
  };

  const filename = path.join(
    SENT_DIR,
    `${job.platform}-${sanitizeId(job.id)}-${Date.now()}.json`
  );

  writeFileSync(filename, JSON.stringify(record, null, 2));
  return filename;
}
