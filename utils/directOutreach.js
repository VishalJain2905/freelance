/**
 * Direct outreach — email + WhatsApp when contact info is in the job post
 */

import { extractContacts, getWhatsAppNumber } from "./contactFilter.js";
import { sendPitchEmail } from "../platforms/emailOutreach.js";
import { sendPitchWhatsApp } from "./whatsapp.js";
import { generateEmailSubjectLine } from "../agents/pitch-agent.js";
import logger from "./logger.js";

export async function sendDirectOutreach(job, pitch) {
  const contacts = extractContacts(job);
  const results = [];

  if (contacts.email) {
    const subject = await generateEmailSubjectLine(job);
    const emailResult = await sendPitchEmail({
      to: contacts.email,
      subject,
      pitch,
      jobId: job.id,
    });
    results.push({ channel: "email", ...emailResult });
  }

  const waNumber =
    getWhatsAppNumber(contacts) ||
    (contacts.phone ? getWhatsAppNumber({ phone: contacts.phone }) : null);

  if (waNumber) {
    const waResult = await sendPitchWhatsApp({
      phone: waNumber,
      pitch,
      jobId: job.id,
      jobTitle: job.title,
    });
    results.push({ channel: "whatsapp", ...waResult });
  }

  if (results.length === 0) return null;

  const sent = results.some((r) => r.status === "sent");
  if (sent) {
    logger.info(
      `Direct outreach: ${results.map((r) => `${r.channel}:${r.status}`).join(", ")}`,
      { platform: job.platform }
    );
  }

  return results;
}

export function hasDirectOutreach(job) {
  const c = extractContacts(job);
  return !!(c.email || getWhatsAppNumber(c) || c.phone);
}
