/**
 * Small business outreach — search config
 * Finds local businesses worldwide and offers website/app at affordable price.
 */

export const BUSINESS_CATEGORIES = (
  process.env.BUSINESS_CATEGORIES ||
  "salon,restaurant,dentist,gym,bakery,spa,clinic,cafe,plumber,electrician"
)
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);

export const BUSINESS_CITIES = (
  process.env.BUSINESS_SEARCH_CITIES ||
  "New York,London,Dubai,Sydney,Mumbai,Toronto,Singapore,Berlin,Los Angeles,Chicago"
)
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);

export const OUTREACH_CONFIG = {
  enabled: process.env.BUSINESS_OUTREACH_ENABLED === "true",
  maxPerHour: parseInt(process.env.MAX_BUSINESS_OUTREACH_PER_HOUR || "3", 10),
  scanIntervalMinutes: parseInt(process.env.BUSINESS_SCAN_INTERVAL_MINUTES || "60", 10),
  maxBusinessesPerScan: parseInt(process.env.BUSINESS_MAX_PER_SCAN || "10", 10),
  /** Prefer businesses without a website, or with broken/social-only presence */
  targetNoWebsite: process.env.BUSINESS_TARGET_NO_WEBSITE !== "false",
  startingPrice: process.env.BUSINESS_WEBSITE_STARTING_PRICE || "$99",
  portfolioUrl: process.env.BUSINESS_PORTFOLIO_URL || "",
  senderName: process.env.FREELANCER_NAME || "Vishal",
};

export function pickRandomSearch() {
  const category = BUSINESS_CATEGORIES[Math.floor(Math.random() * BUSINESS_CATEGORIES.length)];
  const city = BUSINESS_CITIES[Math.floor(Math.random() * BUSINESS_CITIES.length)];
  return { category, city, query: `${category} in ${city}` };
}
