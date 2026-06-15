/**
 * Only pitch jobs where we can actually reach the client.
 * Skips channel reposts with no email, phone, DM target, or apply link.
 */

const APPLY_DOMAINS = [
  "freelancer.com",
  "guru.com",
  "peopleperhour.com",
  "truelancer.com",
  "workana.com",
  "contra.com",
  "linkedin.com/jobs",
  "fiverr.com",
  "reddit.com",
];

const CHANNEL_ONLY_PATTERNS = [
  /^https:\/\/t\.me\/[^/]+\/\d+$/i, // channel post with no other contact
];

function extractEmails(text) {
  const matches = text.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g);
  return matches ? [...new Set(matches)] : [];
}

function extractWhatsAppLink(text) {
  const waMe = text.match(/wa\.me\/(\d{10,15})/i);
  if (waMe) return { link: waMe[0], number: waMe[1] };
  const apiLink = text.match(/api\.whatsapp\.com\/send\?phone=(\d{10,15})/i);
  if (apiLink) return { link: apiLink[0], number: apiLink[1] };
  return null;
}

/** Normalize phone / wa.me to WhatsApp chat ID digits (country code + number, no +) */
export function getWhatsAppNumber(contacts) {
  const wa = extractWhatsAppLink(`${contacts.whatsapp || ""} ${contacts.phone || ""}`);
  if (wa?.number) return wa.number;

  if (contacts.phone) {
    let digits = contacts.phone.replace(/\D/g, "");
    const cc = (process.env.WHATSAPP_DEFAULT_COUNTRY_CODE || "91").replace(/\D/g, "");
    // 10-digit local number → prepend default country code (India default)
    if (digits.length === 10 && cc) digits = cc + digits;
    if (digits.length >= 10 && digits.length <= 15) return digits;
  }
  return null;
}

function extractPhones(text) {
  const wa = extractWhatsAppLink(text);
  const matches = text.match(/(?:\+?\d{1,3}[-.\s]?)?\(?\d{2,4}\)?[-.\s]?\d{3,4}[-.\s]?\d{3,4}/g);
  const phones = matches ? matches.filter((p) => p.replace(/\D/g, "").length >= 10) : [];
  if (wa?.number && !phones.some((p) => p.replace(/\D/g, "").includes(wa.number))) {
    phones.unshift(wa.number);
  }
  return phones;
}

function extractTelegramHandles(text) {
  const matches = text.match(/@([a-zA-Z][a-zA-Z0-9_]{4,31})/g) || [];
  // Filter out known job-aggregator channels (not real people to DM)
  const skip = new Set([
    "@freelanceroff",
    "@upworkdaliyjobs",
    "@ogusers",
    "@freelance_dev_jobs",
    "@upwork_jobs_channel",
  ]);
  return matches.filter((h) => !skip.has(h.toLowerCase()));
}

function extractApplyUrls(text) {
  const urls = text.match(/https?:\/\/[^\s)\]>"]+/gi) || [];
  return urls.filter((url) =>
    APPLY_DOMAINS.some((domain) => url.toLowerCase().includes(domain))
  );
}

function hasDmIntent(text) {
  const lower = text.toLowerCase();
  return (
    lower.includes("dm me") ||
    lower.includes("message me") ||
    lower.includes("contact me") ||
    lower.includes("telegram me") ||
    lower.includes("whatsapp") ||
    lower.includes("wa.me")
  );
}

export function extractContacts(job) {
  const text = `${job.title || ""}\n${job.description || ""}`;
  const emails = extractEmails(text);
  const phones = extractPhones(text);
  const telegramHandles = extractTelegramHandles(text);
  const applyUrls = extractApplyUrls(text);
  const waInfo = extractWhatsAppLink(text);

  const contacts = {
    email: emails[0] || job.email || null,
    phone: phones[0] || waInfo?.number || null,
    telegram: telegramHandles[0] || null,
    whatsapp: waInfo?.link || text.match(/whatsapp[^\n]{0,80}/i)?.[0] || null,
    applyUrl: applyUrls[0] || null,
    canDm: !!job.senderId,
    dmIntent: hasDmIntent(text),
  };

  // Platform-native apply links always count
  if (job.link) {
    const isApplyLink =
      APPLY_DOMAINS.some((d) => job.link.includes(d)) ||
      ["freelancer", "workana", "guru", "peopleperhour", "truelancer", "contra", "reddit", "linkedin", "fiverr", "twitter", "discord"].includes(
        job.platform
      );
    if (isApplyLink) contacts.applyUrl = job.link;
  }
  if (job.platform === "email" && contacts.email) {
    contacts.applyUrl = `mailto:${contacts.email}`;
  }

  // Real Telegram user posted in a group — we can DM them
  if (job.senderId && job.senderUsername && job.senderUsername !== "unknown") {
    contacts.canDm = true;
    if (!contacts.telegram && job.senderUsername.startsWith("@")) {
      contacts.telegram = job.senderUsername;
    }
  }

  return contacts;
}

export function hasActionableContact(job) {
  if (process.env.REQUIRE_CONTACT === "false") return true;

  const c = extractContacts(job);

  return !!(
    c.email ||
    c.phone ||
    c.whatsapp ||
    getWhatsAppNumber(c) ||
    c.canDm ||
    c.applyUrl ||
    (c.telegram && c.dmIntent)
  );
}

export function getContactSummary(job) {
  const c = extractContacts(job);
  const parts = [];
  if (c.email) parts.push(`email: ${c.email}`);
  if (c.phone) parts.push(`phone: ${c.phone}`);
  const wa = getWhatsAppNumber(c);
  if (wa) parts.push(`whatsapp: +${wa}`);
  if (c.telegram) parts.push(`telegram: ${c.telegram}`);
  if (c.canDm) parts.push("telegram DM");
  if (c.applyUrl) parts.push(`apply: ${c.applyUrl}`);
  return parts.join(", ") || "none";
}
