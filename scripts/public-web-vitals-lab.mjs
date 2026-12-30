import { writeFile } from "node:fs/promises";
import path from "node:path";
import { chromium } from "playwright";

const DEFAULT_ORIGIN = "https://obsidian-network-two.vercel.app";
const VIEWPORTS = [390, 768, 1440];
const ROUTES = ["/", "/login"];

function readOutputPath(argv) {
  const index = argv.indexOf("--output");
  if (index < 0) return null;
  const value = argv[index + 1];
  if (!value || value.startsWith("--")) throw new Error("Pass a file path after --output.");
  return path.resolve(value);
}

function percentile(values, quantile) {
  const sorted = values.filter(Number.isFinite).sort((a, b) => a - b);
  if (!sorted.length) return null;
  return Number(sorted[Math.min(sorted.length - 1, Math.ceil(quantile * sorted.length) - 1)].toFixed(2));
}

async function main() {
  const outputPath = readOutputPath(process.argv.slice(2));
  const origin = new URL(process.env.OBSIDIAN_PRODUCTION_URL || DEFAULT_ORIGIN);
  if (origin.protocol !== "https:" || origin.hostname !== "obsidian-network-two.vercel.app" || origin.pathname !== "/" || origin.search || origin.hash) {
    throw new Error("Production vitals probe is pinned to the canonical OBSIDIAN NETWORK HTTPS origin.");
  }

  const browser = await chromium.launch({ headless: true });
  const samples = [];
  try {
    for (const width of VIEWPORTS) {
      for (const route of ROUTES) {
        const page = await browser.newPage({ viewport: { width, height: 900 }, deviceScaleFactor: 1 });
        await page.addInitScript(() => {
          const state = { lcp: null, cls: 0, eventEntries: [] };
          Object.defineProperty(window, "__obsidianVitals", { value: state, configurable: false });
          try {
            const lcpObserver = new PerformanceObserver((list) => {
              for (const entry of list.getEntries()) state.lcp = entry.startTime;
            });
            lcpObserver.observe({ type: "largest-contentful-paint", buffered: true });
          } catch {}
          try {
            const clsObserver = new PerformanceObserver((list) => {
              for (const entry of list.getEntries()) {
                if (!entry.hadRecentInput) state.cls += entry.value;
              }
            });
            clsObserver.observe({ type: "layout-shift", buffered: true });
          } catch {}
          try {
            const eventObserver = new PerformanceObserver((list) => {
              for (const entry of list.getEntries()) {
                if (entry.interactionId > 0 && state.eventEntries.length < 200) {
                  state.eventEntries.push({ duration: entry.duration, interactionId: entry.interactionId, name: entry.name });
                }
              }
            });
            eventObserver.observe({ type: "event", buffered: true, durationThreshold: 16 });
          } catch {}
        });

        const startedAt = new Date().toISOString();
        const response = await page.goto(new URL(route, origin).toString(), { waitUntil: "load", timeout: 45_000 });
        if (!response || response.status() >= 400) {
          throw new Error(`${route} returned ${response ? response.status() : "no response"} at ${width}px.`);
        }
        await page.waitForTimeout(1800);

        // Probe a public input without submitting a form or changing application data.
        if (route === "/login") {
          const email = page.locator('input[name="email"]').first();
          if (await email.count()) {
            await email.focus();
            await email.fill("vitals-probe@example.invalid");
            await email.fill("");
            await page.keyboard.press("Tab");
            await page.waitForTimeout(500);
          }
        }

        const metrics = await page.evaluate(() => {
          const state = window.__obsidianVitals || { lcp: null, cls: 0, eventEntries: [] };
          const byInteraction = new Map();
          for (const entry of state.eventEntries) {
            byInteraction.set(entry.interactionId, Math.max(byInteraction.get(entry.interactionId) || 0, entry.duration));
          }
          const interactionDurations = [...byInteraction.values()];
          return {
            lcpMs: Number.isFinite(state.lcp) ? Number(state.lcp.toFixed(2)) : null,
            cls: Number((state.cls || 0).toFixed(4)),
            interactionLatencyMaxMs: interactionDurations.length
              ? Number(Math.max(...interactionDurations).toFixed(2))
              : null,
            interactionCount: interactionDurations.length,
          };
        });
        samples.push({ route, viewportWidth: width, httpStatus: response.status(), startedAt, ...metrics });
        await page.close();
        process.stdout.write(`VITALS LAB ${route} ${width}px: LCP=${metrics.lcpMs ?? "n/a"}ms CLS=${metrics.cls} interaction-max=${metrics.interactionLatencyMaxMs ?? "n/a"}ms (${metrics.interactionCount} interactions)\n`);
      }
    }
  } finally {
    await browser.close();
  }

  const result = {
    classification: "LAB_ONLY_NOT_FIELD_CORE_WEB_VITALS",
    targetOrigin: origin.origin,
    capturedAt: new Date().toISOString(),
    samples,
    summary: {
      p75LcpMs: percentile(samples.map((item) => item.lcpMs), 0.75),
      p75Cls: percentile(samples.map((item) => item.cls), 0.75),
      p75InteractionLatencyMaxMs: percentile(samples.map((item) => item.interactionLatencyMaxMs), 0.75),
      samplesWithLcp: samples.filter((item) => item.lcpMs !== null).length,
      totalSamples: samples.length,
    },
    limitations: [
      "This is a controlled browser lab sample of public Home and Login pages, not field RUM.",
      "The interaction latency value is the maximum Event Timing duration observed during a small synthetic input probe; it is not a statistically valid field INP.",
      "No form was submitted, no account was authenticated, and no application data was changed.",
      "Do not present these lab values as Chrome UX Report or real-user Core Web Vitals.",
    ],
  };

  if (outputPath) {
    await writeFile(outputPath, `${JSON.stringify(result, null, 2)}\n`, "utf8");
    process.stdout.write(`PUBLIC_WEB_VITALS_LAB_REPORT=${outputPath}\n`);
  }
  process.stdout.write(`PUBLIC_WEB_VITALS_LAB_SUMMARY=${JSON.stringify(result.summary)}\n`);
  process.stdout.write("PUBLIC_WEB_VITALS_CLASSIFICATION=LAB_ONLY_NOT_FIELD_CORE_WEB_VITALS\n");
}

main().catch((error) => {
  process.stderr.write(`PUBLIC WEB VITALS LAB FAILED: ${error instanceof Error ? error.message : String(error)}\n`);
  process.exitCode = 1;
});
