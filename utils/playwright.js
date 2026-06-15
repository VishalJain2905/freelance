import { chromium } from "playwright";

const DEFAULT_UA =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

export async function launchBrowser(options = {}) {
  return chromium.launch({
    headless: options.headless ?? process.env.HEADLESS !== "false",
    args: ["--no-sandbox", "--disable-blink-features=AutomationControlled"],
  });
}

export async function newPageContext(browser, storageStatePath) {
  const options = {
    userAgent: DEFAULT_UA,
    viewport: { width: 1366, height: 900 },
    locale: "en-US",
  };

  if (storageStatePath) {
    options.storageState = storageStatePath;
  }

  const context = await browser.newContext(options);
  const page = await context.newPage();
  page.setDefaultTimeout(60000);
  return { context, page };
}

export async function goto(page, url) {
  await page.goto(url, { waitUntil: "domcontentloaded", timeout: 60000 });
  await page.waitForTimeout(2000);
}
