/**
 * Check if a business has a working website vs none / broken / social-only link.
 */

import axios from "axios";

const SOCIAL_HOSTS = [
  "instagram.com",
  "facebook.com",
  "fb.com",
  "tiktok.com",
  "linktr.ee",
  "whatsapp.com",
  "wa.me",
  "youtube.com",
  "twitter.com",
  "x.com",
];

function normalizeUrl(raw) {
  if (!raw || typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) return trimmed;
  return `https://${trimmed}`;
}

function isSocialOnlyUrl(url) {
  try {
    const host = new URL(url).hostname.replace(/^www\./, "");
    return SOCIAL_HOSTS.some((s) => host === s || host.endsWith(`.${s}`));
  } catch {
    return false;
  }
}

export async function checkWebsite(rawUrl) {
  const url = normalizeUrl(rawUrl);

  if (!url) {
    return {
      category: "no_website",
      hasWebsite: false,
      url: null,
      message: "No website listed",
    };
  }

  if (isSocialOnlyUrl(url)) {
    return {
      category: "social_only",
      hasWebsite: false,
      url,
      message: "Only social media link — no real website",
    };
  }

  try {
    const res = await axios.get(url, {
      timeout: 12000,
      maxRedirects: 5,
      validateStatus: () => true,
      headers: {
        "User-Agent":
          "Mozilla/5.0 (compatible; BusinessOutreachBot/1.0; +https://example.com/bot)",
      },
    });

    if (res.status >= 200 && res.status < 400) {
      return {
        category: "active_website",
        hasWebsite: true,
        url,
        status: res.status,
        message: "Website is live",
      };
    }

    return {
      category: "broken_website",
      hasWebsite: true,
      url,
      status: res.status,
      message: `Website returned HTTP ${res.status}`,
    };
  } catch (err) {
    return {
      category: "broken_website",
      hasWebsite: true,
      url,
      message: err.message || "Website unreachable",
    };
  }
}

export function isOutreachTarget(websiteCheck, { targetNoWebsite = true } = {}) {
  if (!targetNoWebsite) return true;
  return ["no_website", "social_only", "broken_website"].includes(websiteCheck.category);
}

export function getWebsiteSummary(websiteCheck) {
  switch (websiteCheck.category) {
    case "no_website":
      return "No website";
    case "social_only":
      return `Social only (${websiteCheck.url})`;
    case "broken_website":
      return `Broken/unreachable (${websiteCheck.url})`;
    case "active_website":
      return `Live website (${websiteCheck.url})`;
    default:
      return "Unknown";
  }
}
