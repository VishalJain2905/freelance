/**
 * Pitch Agent
 *
 * Uses Google Gemini to generate personalized pitches per platform.
 */

import { PROFILE, PITCH_CONSTRAINTS } from "../config/profile.js";
import logger from "../utils/logger.js";
import { generateText } from "../utils/gemini.js";

const PLATFORM_STYLE = {
  fiverr: {
    maxWords: 150,
    style: "Friendly and energetic. Show enthusiasm for their project. Keep it punchy.",
    note: "Fiverr buyers respond to confidence and clear delivery promises.",
  },
  linkedin: {
    maxWords: 200,
    style: "Professional and warm. Mention mutual context if possible. Focus on business value.",
    note: "LinkedIn is more formal — avoid slang.",
  },
  freelancer: {
    maxWords: 180,
    style: "Bid-style proposal. Address requirements directly. Mention relevant portfolio.",
    note: "Freelancer clients want concise bids with clear deliverables.",
  },
  reddit: {
    maxWords: 150,
    style: "Casual Reddit tone. Comment-style pitch. Mention you read their post.",
    note: "Reddit hates copy-paste templates.",
  },
  guru: { maxWords: 180, style: "Professional proposal.", note: "" },
  peopleperhour: { maxWords: 170, style: "Friendly and professional.", note: "" },
  truelancer: { maxWords: 170, style: "Direct and professional.", note: "" },
  workana: { maxWords: 180, style: "Professional, Latin America friendly tone.", note: "" },
  contra: { maxWords: 180, style: "Modern, portfolio-forward pitch.", note: "" },
  twitter: { maxWords: 100, style: "Short reply-tweet style. Very concise.", note: "" },
  discord: { maxWords: 120, style: "Casual community tone.", note: "" },
  telegram: {
    maxWords: 120,
    style: "Casual, direct, and conversational. No fluff. Show you read their message.",
    note: "Telegram users want quick replies. Keep it brief but specific.",
  },
  email: {
    maxWords: 220,
    style: "Cold email format: subject line hook, brief intro, value prop, social proof, clear CTA.",
    note: "Subject line is critical for open rate. Make it specific to their pain point.",
  },
  default: {
    maxWords: 180,
    style: "Professional, specific, and concise.",
    note: "",
  },
};

function buildSystemPrompt() {
  return `You are an expert freelance proposal writer for ${PROFILE.name}, a ${PROFILE.experienceYears}-year experienced ${PROFILE.headline}.

PROFILE SUMMARY:
${PROFILE.bio}

KEY SKILLS:
- Frontend: ${PROFILE.skills.frontend.join(", ")}
- Backend: ${PROFILE.skills.backend.join(", ")}
- Mobile: ${PROFILE.skills.mobile.join(", ")}
- AI & Automation: ${PROFILE.skills.ai_automation.join(", ")}
- Databases: ${PROFILE.skills.databases.join(", ")}

PORTFOLIO HIGHLIGHTS:
${PROFILE.portfolioHighlights.map((p) => `• ${p.title}: ${p.description} [${p.techStack.join(", ")}]`).join("\n")}

UNIQUE SELLING POINTS:
${PROFILE.usp.map((u) => `• ${u}`).join("\n")}

HOURLY RATE: $${PROFILE.hourlyRate}/hr

RULES FOR PITCHES:
- ALWAYS mention a specific skill that matches the job
- ALWAYS include at least one portfolio example that's relevant
- NEVER use generic templates or clichéd openers like "I am interested in your project"
- NEVER sound desperate or overly formal
- Keep it under the word limit
- Do NOT include pricing unless they specifically asked
- Write in first person as ${PROFILE.name}
- Tone: ${PITCH_CONSTRAINTS.tone}`;
}

function buildUserPrompt(job, platform) {
  const style = PLATFORM_STYLE[platform] || PLATFORM_STYLE.default;
  const jobDescription = job.description || job.title || "No description provided";

  return `Write a ${platform.toUpperCase()} pitch for this job posting.

JOB TITLE: ${job.title}
PLATFORM: ${platform}
JOB DESCRIPTION:
${jobDescription.slice(0, 2000)}

${job.budget ? `BUDGET: ${JSON.stringify(job.budget)}` : ""}
${job.company ? `CLIENT/COMPANY: ${job.company}` : ""}

STYLE GUIDE FOR THIS PLATFORM:
${style.style}
Note: ${style.note}

MAX WORDS: ${style.maxWords}

Output ONLY the pitch text. No explanations, no labels, no preamble.
${platform === "email" ? "Also output a suggested email subject line as the very first line, prefixed with 'SUBJECT: '" : ""}`;
}

export async function generatePitch(job, platform = "default") {
  if (!process.env.GEMINI_API_KEY) {
    logger.error("GEMINI_API_KEY not set. Cannot generate pitch.");
    return null;
  }

  logger.info(`Generating pitch for: "${job.title}" on ${platform}`, { platform });

  try {
    const pitchText = await generateText({
      systemPrompt: buildSystemPrompt(),
      userPrompt: buildUserPrompt(job, platform),
      temperature: 0.75,
      maxOutputTokens: 1024,
    });

    logger.info(`Pitch generated (${pitchText.split(" ").length} words)`, { platform });
    return pitchText;
  } catch (err) {
    logger.error(`Pitch generation failed: ${err.message}`, { platform });
    return null;
  }
}

export async function generateEmailSubjectLine(job) {
  try {
    return await generateText({
      systemPrompt:
        "You write compelling cold email subject lines for freelance developers. Output ONLY the subject line, nothing else.",
      userPrompt: `Write a subject line for a cold pitch email about this job: "${job.title}"\n\nMake it specific, curiosity-inducing, and under 8 words.`,
      temperature: 0.8,
      maxOutputTokens: 30,
    });
  } catch {
    return `Available for ${job.title}`;
  }
}
