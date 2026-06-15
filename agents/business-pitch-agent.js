/**
 * Soft outreach pitch for small businesses — website/app offer at affordable price.
 */

import { OUTREACH_CONFIG } from "../config/business-outreach.js";
import { PROFILE } from "../config/profile.js";
import { generateText } from "../utils/gemini.js";
import logger from "../utils/logger.js";
import { getWebsiteSummary } from "../utils/websiteChecker.js";

const PLATFORM = "business-outreach";

function fallbackPitch(business, websiteCheck) {
  const name = business.name || "there";
  const websiteNote =
    websiteCheck.category === "no_website"
      ? "I noticed your business on Google Maps but couldn't find a website."
      : websiteCheck.category === "broken_website"
        ? "I tried visiting your website but it doesn't seem to be working properly."
        : websiteCheck.category === "social_only"
          ? "I see you're active online, but a dedicated website helps customers trust you and find you on Google."
          : "Many businesses like yours grow faster with a modern website and simple app.";

  return `Hi ${name}! 👋

${websiteNote}

I'm ${OUTREACH_CONFIG.senderName}, a developer who helps small businesses get online fast. I build clean, mobile-friendly websites and simple apps starting from ${OUTREACH_CONFIG.startingPrice} — so your business can reach more customers and grow like a rocket 🚀

No pressure at all — happy to share a free idea for your business if you're interested. Just reply here!

Best,
${OUTREACH_CONFIG.senderName}
${PROFILE.headline}${OUTREACH_CONFIG.portfolioUrl ? `\n${OUTREACH_CONFIG.portfolioUrl}` : ""}`;
}

export async function generateBusinessPitch(business, websiteCheck) {
  const websiteSummary = getWebsiteSummary(websiteCheck);

  const systemPrompt = `You write short, warm, non-spammy outreach messages for small local businesses.
The sender is ${OUTREACH_CONFIG.senderName}, a ${PROFILE.experienceYears}-year developer offering affordable websites and apps for small businesses.

RULES:
- Max 120 words
- Friendly and soft — never pushy or salesy
- Mention their business name naturally
- Reference their website situation: ${websiteSummary}
- Offer website + app at affordable price (from ${OUTREACH_CONFIG.startingPrice})
- Use a light growth metaphor (grow fast, reach more customers) — not cringe
- End with low-pressure CTA ("happy to share ideas, no obligation")
- No emojis overload (max 2)
- Do NOT mention AI or automation
- Write plain text only, no subject line`;

  const userPrompt = `Business: ${business.name}
Location: ${business.address || business.city || "unknown"}
Category: ${business.category || "local business"}
Website status: ${websiteSummary}
Phone: ${business.phone || "not available"}

Write a soft WhatsApp/email message offering a website and app at a small price.`;

  try {
    const pitch = await generateText({
      systemPrompt,
      userPrompt,
      temperature: 0.8,
      maxOutputTokens: 400,
    });
    return pitch.trim();
  } catch (err) {
    logger.warn(`Gemini pitch failed, using template: ${err.message}`, { platform: PLATFORM });
    return fallbackPitch(business, websiteCheck);
  }
}

export async function generateBusinessEmailSubject(business, websiteCheck) {
  if (websiteCheck.category === "no_website") {
    return `Quick idea for ${business.name} — free website suggestion`;
  }
  if (websiteCheck.category === "broken_website") {
    return `Noticed something about ${business.name}'s website`;
  }
  return `Grow ${business.name} online — affordable website & app`;
}
