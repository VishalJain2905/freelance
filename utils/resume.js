/**
 * Resume attachment helper — used when sending pitches via email, WhatsApp, Telegram, etc.
 */

import { existsSync } from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_RESUME = path.join(__dirname, "../config/Vishal-Resume.pdf");

export function getResumePath() {
  const configured = process.env.RESUME_PATH?.trim();
  if (configured) {
    const resolved = path.isAbsolute(configured)
      ? configured
      : path.resolve(process.cwd(), configured);
    if (existsSync(resolved)) return resolved;
  }

  if (existsSync(DEFAULT_RESUME)) return DEFAULT_RESUME;
  return null;
}

export function getResumeFilename() {
  const resumePath = getResumePath();
  if (!resumePath) return "Resume.pdf";
  return process.env.RESUME_FILENAME || path.basename(resumePath);
}

export function hasResume() {
  return !!getResumePath();
}

export function getEmailAttachment() {
  const resumePath = getResumePath();
  if (!resumePath) return null;

  return {
    filename: getResumeFilename(),
    path: resumePath,
    contentType: "application/pdf",
  };
}
