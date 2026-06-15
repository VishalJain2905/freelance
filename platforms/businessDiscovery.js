/**
 * Discover small businesses via Google Places API or Playwright (Google Maps fallback).
 */

import axios from "axios";
import { launchBrowser, newPageContext, goto } from "./playwright.js";
import logger from "./logger.js";

const PLATFORM = "business-discovery";

function mapPlaceResult(place) {
  return {
    id: place.place_id,
    name: place.name,
    address: place.formatted_address,
    phone: place.formatted_phone_number || place.international_phone_number || null,
    website: place.website || null,
    rating: place.rating,
    category: place.types?.[0] || "business",
    googleMapsUrl: place.url || `https://www.google.com/maps/place/?q=place_id:${place.place_id}`,
    platform: "google_maps",
    city: place.city,
    searchQuery: place.searchQuery,
  };
}

export async function searchBusinessesPlacesApi(query, { maxResults = 10 } = {}) {
  const apiKey = process.env.GOOGLE_PLACES_API_KEY;
  if (!apiKey) return null;

  try {
    const searchRes = await axios.get(
      "https://maps.googleapis.com/maps/api/place/textsearch/json",
      {
        params: { query, key: apiKey },
        timeout: 20000,
      }
    );

    if (searchRes.data.status !== "OK" && searchRes.data.status !== "ZERO_RESULTS") {
      logger.warn(`Places API search: ${searchRes.data.status}`, { platform: PLATFORM });
      return [];
    }

    const results = (searchRes.data.results || []).slice(0, maxResults);
    const businesses = [];

    for (const place of results) {
      try {
        const detailRes = await axios.get(
          "https://maps.googleapis.com/maps/api/place/details/json",
          {
            params: {
              place_id: place.place_id,
              fields:
                "place_id,name,formatted_address,formatted_phone_number,international_phone_number,website,rating,url,types",
              key: apiKey,
            },
            timeout: 15000,
          }
        );

        if (detailRes.data.status === "OK" && detailRes.data.result) {
          businesses.push(
            mapPlaceResult({
              ...detailRes.data.result,
              searchQuery: query,
            })
          );
        }
      } catch (err) {
        logger.debug(`Place details failed for ${place.place_id}: ${err.message}`, {
          platform: PLATFORM,
        });
      }

      await new Promise((r) => setTimeout(r, 300));
    }

    return businesses;
  } catch (err) {
    logger.error(`Places API error: ${err.message}`, { platform: PLATFORM });
    return [];
  }
}

export async function searchBusinessesPlaywright(query, { maxResults = 8 } = {}) {
  let browser;
  const businesses = [];

  try {
    browser = await launchBrowser();
    const { page } = await newPageContext(browser);
    const url = `https://www.google.com/maps/search/${encodeURIComponent(query)}`;
    await goto(page, url);

    // Scroll the results feed to load more listings
    for (let i = 0; i < 3; i++) {
      await page.evaluate(() => {
        const feed = document.querySelector('div[role="feed"]');
        if (feed) feed.scrollTop = feed.scrollHeight;
      });
      await page.waitForTimeout(1500);
    }

    const links = await page.$$eval('a[href*="/maps/place/"]', (anchors) => {
      const seen = new Set();
      const out = [];
      for (const a of anchors) {
        const href = a.href;
        if (!href || seen.has(href)) continue;
        seen.add(href);
        const name = a.getAttribute("aria-label") || a.textContent?.trim();
        if (name && name.length > 1) out.push({ name, href });
      }
      return out.slice(0, 12);
    });

    for (const item of links.slice(0, maxResults)) {
      try {
        await goto(page, item.href);

        const details = await page.evaluate(() => {
          const getText = (sel) => document.querySelector(sel)?.textContent?.trim() || null;
          const websiteEl = document.querySelector('a[data-item-id="authority"]');
          const phoneEl = document.querySelector('button[data-item-id^="phone"]');
          const addressEl = document.querySelector('button[data-item-id="address"]');

          return {
            name: document.querySelector("h1")?.textContent?.trim(),
            website: websiteEl?.getAttribute("href") || null,
            phone: phoneEl?.getAttribute("aria-label")?.replace(/[^\d+]/g, "") || null,
            address: addressEl?.getAttribute("aria-label") || null,
          };
        });

        const id = item.href.match(/place\/([^/]+)/)?.[1] || item.href;

        businesses.push({
          id: `maps-${Buffer.from(id).toString("base64url").slice(0, 40)}`,
          name: details.name || item.name,
          address: details.address,
          phone: details.phone,
          website: details.website,
          googleMapsUrl: item.href,
          platform: "google_maps",
          searchQuery: query,
          category: "business",
        });
      } catch (err) {
        logger.debug(`Scrape place failed: ${err.message}`, { platform: PLATFORM });
      }

      await new Promise((r) => setTimeout(r, 2000));
    }

    return businesses;
  } catch (err) {
    logger.error(`Playwright Maps scrape failed: ${err.message}`, { platform: PLATFORM });
    return [];
  } finally {
    if (browser) await browser.close();
  }
}

export async function searchBusinesses(query, options = {}) {
  if (process.env.GOOGLE_PLACES_API_KEY) {
    const apiResults = await searchBusinessesPlacesApi(query, options);
    if (apiResults?.length) return apiResults;
  }

  logger.info("Using Playwright Google Maps (set GOOGLE_PLACES_API_KEY for faster results)", {
    platform: PLATFORM,
  });
  return searchBusinessesPlaywright(query, options);
}
