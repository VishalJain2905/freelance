/**
 * Send business outreach via email or WhatsApp.
 */

import { sendPitchEmail } from "../platforms/emailOutreach.js";
import { sendPitchWhatsApp } from "../utils/whatsapp.js";
import { shouldAutoApply } from "../utils/autoApply.js";
import logger from "../utils/logger.js";

const PLATFORM = "business-outreach";

export async function sendBusinessOutreach({ business, pitch, subject }) {
  const results = [];
  const jobId = `business-${business.id}`;

  if (business.email) {
    const emailResult = await sendPitchEmail({
      to: business.email,
      toName: business.name,
      subject,
      pitch,
      jobId,
    });
    results.push({ channel: "email", ...emailResult });
  }

  if (business.phone) {
    const waResult = await sendPitchWhatsApp({
      phone: business.phone,
      pitch,
      jobId,
      jobTitle: business.name,
      introPrefix: `Hi! I came across ${business.name} on Google Maps.\n\n`,
      attachResume: false,
    });
    results.push({ channel: "whatsapp", ...waResult });
  }

  if (results.length === 0) {
    if (!shouldAutoApply()) {
      logger.info(`[DRAFT] Business pitch ready for ${business.name}`, { platform: PLATFORM });
      return [{ channel: "draft", status: "draft", business: business.name }];
    }
    logger.info(`No contact for ${business.name} — skipped`, { platform: PLATFORM });
    return [{ channel: "none", status: "skipped", reason: "no_contact" }];
  }

  return results;
}
