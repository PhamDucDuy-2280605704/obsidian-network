import { chromium } from "playwright";
import { normalizeBaseUrl } from "./lib/production-readiness.mjs";

const DEFAULT_BASE_URL = "https://obsidian-network-two.vercel.app";
const baseUrl = normalizeBaseUrl(process.env.OBSIDIAN_BASE_URL ?? DEFAULT_BASE_URL);
const viewports = [
  { name: "mobile", width: 390, height: 844 },
  { name: "tablet", width: 768, height: 1024 },
  { name: "desktop", width: 1440, height: 900 },
];
const publicRoutes = [
  "/",
  "/login",
  "/register",
  "/forgot-password",
  "/reset-password",
  "/verify-email",
  "/privacy-policy",
  "/terms-of-use",
];
const failures = [];
const cspReports = [];
const pageErrors = [];

async function launchBrowser() {
  const preferredChannel = process.env.OBSIDIAN_BROWSER_CHANNEL ?? "msedge";
  try {
    return await chromium.launch({ headless: true, channel: preferredChannel });
  } catch (channelError) {
    try {
      return await chromium.launch({ headless: true });
    } catch (chromiumError) {
      throw new Error(
        `Không mở được ${preferredChannel} hoặc Playwright Chromium. ` +
        `Cài Microsoft Edge hoặc Playwright Chromium rồi chạy lại. ` +
        `Edge: ${channelError.message}; Chromium: ${chromiumError.message}`,
      );
    }
  }
}

function reportFailure(message) {
  failures.push(message);
  process.stderr.write(`FAIL ${message}\n`);
}

async function main() {
  process.stdout.write(`OBSIDIAN NETWORK Browser Acceptance\nTarget: ${baseUrl}\n`);
  process.stdout.write("Read-only public-page checks; no authentication or application mutations.\n\n");

  const browser = await launchBrowser();
  try {
    const page = await browser.newPage({ locale: "vi-VN" });
    page.on("pageerror", (error) => pageErrors.push(error.message));
    await page.addInitScript(() => {
      window.__obsidianCspReports = [];
      window.addEventListener("securitypolicyviolation", (event) => {
        window.__obsidianCspReports.push({
          directive: event.effectiveDirective,
          blockedURI: event.blockedURI,
          disposition: event.disposition,
          sourceFile: event.sourceFile,
        });
      });
    });

    for (const viewport of viewports) {
      await page.setViewportSize({ width: viewport.width, height: viewport.height });
      for (const pathname of publicRoutes) {
        try {
          const response = await page.goto(new URL(pathname, `${baseUrl}/`).toString(), {
            waitUntil: "domcontentloaded",
            timeout: 20_000,
          });
          if (!response || response.status() !== 200) {
            reportFailure(`${viewport.name} ${pathname}: expected HTTP 200, received ${response?.status() ?? "no response"}`);
            continue;
          }

          const snapshot = await page.evaluate(() => {
            const main = document.querySelector("main#main-content");
            const skip = document.querySelector('a.skip-link[href="#main-content"]');
            return {
              title: document.title,
              viewportWidth: window.innerWidth,
              documentWidth: document.documentElement.scrollWidth,
              mainFound: Boolean(main),
              mainTabIndex: main?.getAttribute("tabindex") ?? null,
              skipFound: Boolean(skip),
              cspReports: window.__obsidianCspReports ?? [],
            };
          });

          if (!snapshot.mainFound || snapshot.mainTabIndex !== "-1") {
            reportFailure(`${viewport.name} ${pathname}: missing focusable main#main-content`);
          }
          if (!snapshot.skipFound) {
            reportFailure(`${viewport.name} ${pathname}: skip link not found`);
          }
          if (snapshot.documentWidth > snapshot.viewportWidth + 2) {
            reportFailure(`${viewport.name} ${pathname}: horizontal overflow ${snapshot.documentWidth}px > ${snapshot.viewportWidth}px`);
          }
          cspReports.push(...snapshot.cspReports.map((item) => ({ route: pathname, viewport: viewport.name, ...item })));
          process.stdout.write(`PASS ${viewport.name} ${pathname} (${snapshot.viewportWidth}px, no horizontal overflow)\n`);
        } catch (error) {
          reportFailure(`${viewport.name} ${pathname}: ${error instanceof Error ? error.message : String(error)}`);
        }
      }
    }

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(new URL("/", `${baseUrl}/`).toString(), { waitUntil: "domcontentloaded" });
    await page.keyboard.press("Tab");
    const skipFocused = await page.evaluate(() => document.activeElement?.matches("a.skip-link") ?? false);
    if (!skipFocused) {
      reportFailure("Keyboard: the first Tab did not focus the skip link.");
    } else {
      await page.keyboard.press("Enter");
      const mainFocused = await page.evaluate(() => document.activeElement?.id === "main-content");
      if (!mainFocused) reportFailure("Keyboard: activating the skip link did not focus main#main-content.");
      else process.stdout.write("PASS keyboard: skip link receives focus and moves focus to main content\n");
    }
  } finally {
    await browser.close();
  }

  if (pageErrors.length > 0) {
    for (const message of pageErrors) reportFailure(`Uncaught browser page error: ${message}`);
  }

  process.stdout.write(`\nCSP Report-Only browser events: ${cspReports.length}\n`);
  for (const item of cspReports.slice(0, 20)) {
    process.stdout.write(`CSP REVIEW ${item.route} [${item.viewport}] ${item.directive} blocked=${item.blockedURI} disposition=${item.disposition}\n`);
  }
  if (cspReports.length > 20) process.stdout.write(`CSP REVIEW ... ${cspReports.length - 20} additional event(s) omitted\n`);

  if (failures.length > 0) {
    process.stderr.write(`BROWSER ACCEPTANCE FAILED: ${failures.length} issue(s).\n`);
    process.exitCode = 1;
    return;
  }
  process.stdout.write("BROWSER ACCEPTANCE PASSED for public pages and tested viewports.\n");
  process.stdout.write("CSP events are diagnostic output only; review them before changing CSP enforcement.\n");
}

main().catch((error) => {
  process.stderr.write(`BROWSER ACCEPTANCE FAILED: ${error instanceof Error ? error.message : String(error)}\n`);
  process.exitCode = 1;
});
