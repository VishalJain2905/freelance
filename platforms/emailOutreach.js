/**
 * Email Outreach Platform
 *
 * Sends cold outreach emails to potential clients.
 * Uses SMTP (Gmail App Password recommended).
 *
 * Usage:
 *  - Add target leads in config/leads.json
 *  - The agent will generate personalized pitches and send them
 *
 * Gmail setup:
 *  1. Enable 2FA on your Google account
 *  2. Generate an App Password at myaccount.google.com/apppasswords
 *  3. Use that as SMTP_PASS in .env
 */

import nodemailer from "nodemailer";
import { readFileSync } from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { shouldAutoApply } from "../utils/autoApply.js";
import logger from "../utils/logger.js";
import { hasPitched, markPitched } from "../utils/jobStore.js";
import { getEmailAttachment, hasResume } from "../utils/resume.js";

const PLATFORM = "email";

let transporter = null;

function getTransporter() {
  if (transporter) return transporter;
  transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST || "smtp.gmail.com",
    port: parseInt(process.env.SMTP_PORT || "587"),
    secure: false,
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS,
    },
  });
  return transporter;
}

export async function sendPitchEmail({ to, toName, subject, pitch, jobId }) {
  if (!process.env.SMTP_USER || !process.env.SMTP_PASS) {
    logger.warn("SMTP credentials not set. Skipping email outreach.", { platform: PLATFORM });
    return { status: "skipped" };
  }

  const pitchKey = `email-${jobId || to}`;
  if (hasPitched(pitchKey)) {
    logger.info(`Already emailed ${to}. Skipping.`, { platform: PLATFORM });
    return { status: "duplicate" };
  }

  const fromName = process.env.EMAIL_FROM_NAME || "Vishal | Full Stack Developer";

  const htmlBody = `
    <div style="font-family: Arial, sans-serif; max-width: 600px; line-height: 1.6;">
      ${pitch.replace(/\n/g, "<br>")}
      ${hasResume() ? "<br><br><p>I've attached my resume for your review.</p>" : ""}
      <br><br>
      <hr style="border: none; border-top: 1px solid #eee;">
      <p style="color: #888; font-size: 12px;">
        ${fromName} · Reply to this email to get in touch.
      </p>
    </div>
  `;

  const resumeAttachment = getEmailAttachment();
  const textBody = resumeAttachment
    ? `${pitch}\n\nI've attached my resume (${resumeAttachment.filename}) for your review.`
    : pitch;

  try {
    if (shouldAutoApply()) {
      await getTransporter().sendMail({
        from: `"${fromName}" <${process.env.SMTP_USER}>`,
        to: toName ? `"${toName}" <${to}>` : to,
        subject,
        text: textBody,
        html: htmlBody,
        ...(resumeAttachment && { attachments: [resumeAttachment] }),
      });
      markPitched(pitchKey, {
        to,
        subject,
        platform: PLATFORM,
        resumeAttached: !!resumeAttachment,
      });
      logger.info(
        `Email sent to ${to}${resumeAttachment ? " (with resume)" : ""}`,
        { platform: PLATFORM }
      );
      return { status: "sent", to, resumeAttached: !!resumeAttachment };
    } else {
      logger.info(`[DRAFT] Email pitch ready for ${to}`, { platform: PLATFORM });
      logger.info(`Subject: ${subject}`, { platform: PLATFORM });
      return { status: "draft", to, subject, pitch };
    }
  } catch (err) {
    logger.error(`Email send failed to ${to}: ${err.message}`, { platform: PLATFORM });
    return { status: "error", error: err.message };
  }
}

export function loadLeads() {
  try {
    const leadsPath = path.join(
      path.dirname(fileURLToPath(import.meta.url)),
      "../config/leads.json"
    );
    return JSON.parse(readFileSync(leadsPath, "utf8"));
  } catch {
    return [];
  }
}
