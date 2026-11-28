// Shared helpers for the browser tests in tests/ui/ (run by `make ui`).
// A `UiRun` starts the local server and Chromium, scans screens with axe-core in light and
// dark, checks 200% text, records network requests and console errors, and writes a report.

import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
export const { chromium } = require("playwright");
export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const AXE = path.join(ROOT, "node_modules/axe-core/axe.min.js");

export class UiRun {
  constructor(name, port) {
    this.name = name;
    this.origin = `http://127.0.0.1:${port}`;
    this.port = port;
    this.failures = [];
    this.report = { viewport: "390x844", screens_scanned: 0, axe_violations: {},
      overflow_at_200: [], external_requests: [], console_errors: [] };
  }

  check(condition, message) {
    if (!condition) this.failures.push(message);
  }

  async start() {
    this.server = spawn("python3", ["-m", "tools.serve", String(this.port)], { cwd: ROOT });
    await new Promise((resolve) => this.server.stdout.once("data", resolve));
    this.browser = await chromium.launch();
  }

  /** A phone-sized context whose requests and errors are recorded. */
  async newPage() {
    this.context = await this.browser.newContext({ viewport: { width: 390, height: 844 },
      acceptDownloads: true });
    this.context.on("request", (request) => {
      const url = request.url();
      if (!url.startsWith(this.origin) && !url.startsWith("blob:")) {
        this.report.external_requests.push(url);
      }
    });
    const page = await this.context.newPage();
    page.on("console", (message) => {
      if (message.type() === "error") this.report.console_errors.push(message.text());
    });
    page.on("pageerror", (error) => this.report.console_errors.push(String(error)));
    return page;
  }

  async open(page, waitFor) {
    await page.goto(`${this.origin}/index.html`);
    await page.waitForSelector(waitFor, { timeout: 120000 });
  }

  /** axe-core scan in light and dark; restores the theme the page had. */
  async scan(page, screen) {
    if (!(await page.evaluate(() => "axe" in window))) await page.addScriptTag({ path: AXE });
    const before = await page.evaluate(() => document.documentElement.dataset.theme ?? null);
    for (const theme of ["light", "dark"]) {
      await page.evaluate((value) => { document.documentElement.dataset.theme = value; }, theme);
      const result = await page.evaluate(() => window.axe.run(document, {
        runOnly: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] }));
      this.report.screens_scanned += 1;
      for (const violation of result.violations) {
        const key = `${screen}/${theme}/${violation.id}`;
        this.report.axe_violations[key] = violation.nodes.length;
        this.failures.push(`axe ${key}: ${violation.help} (${
          violation.nodes[0].html.slice(0, 120)})`);
      }
    }
    await page.evaluate((value) => {
      if (value === null) delete document.documentElement.dataset.theme;
      else document.documentElement.dataset.theme = value;
    }, before);
  }

  /** No sideways scrolling at 200% text, and `mustSee` can still be reached. */
  async checkTextScale(page, screen, mustSee) {
    const before = await page.evaluate(() => document.documentElement.style.fontSize);
    await page.evaluate(() => { document.documentElement.style.fontSize = "200%"; });
    const overflow = await page.evaluate(() =>
      document.documentElement.scrollWidth - document.documentElement.clientWidth);
    if (overflow > 1) {
      this.report.overflow_at_200.push(`${screen}: ${overflow}px`);
      this.failures.push(`horizontal overflow of ${overflow}px on ${screen} at 200% text`);
    }
    if (mustSee) {
      await page.locator(mustSee).scrollIntoViewIfNeeded();
      this.check(await page.locator(mustSee).isVisible(),
        `${mustSee} not visible at 200% on ${screen}`);
    }
    await page.evaluate((value) => { document.documentElement.style.fontSize = value; }, before);
  }

  /** Scan and text-scale check together. */
  async inspect(page, screen, mustSee) {
    await this.scan(page, screen);
    await this.checkTextScale(page, screen, mustSee);
  }

  async finish(extra = {}) {
    this.check(this.report.external_requests.length === 0,
      `network requests outside the app: ${this.report.external_requests}`);
    this.check(this.report.console_errors.length === 0,
      `console errors: ${this.report.console_errors}`);
    if (this.browser) await this.browser.close();
    if (this.server) this.server.kill();
    const report = { ...this.report, ...extra, failures: this.failures };
    mkdirSync(path.join(ROOT, "reports"), { recursive: true });
    writeFileSync(path.join(ROOT, `reports/${this.name}.json`),
      `${JSON.stringify(report, null, 2)}\n`);
    console.log(JSON.stringify(report, null, 2));
    process.exit(this.failures.length === 0 ? 0 : 1);
  }
}

/** Play one turn: tick a meddle card if there is one (they leave visible consequences). */
export async function playOneTurn(page) {
  await page.click("nav button[data-screen=turn]");
  await page.waitForSelector("#play-turn");
  const meddle = page.locator("article.card.meddle input[type=checkbox]");
  const pick = (await meddle.count()) > 0 ? meddle.first()
    : page.locator("article.card input[type=checkbox]").first();
  await pick.check();
  await page.click("#play-turn");
  await page.waitForSelector("#feed-next", { timeout: 60000 });
}
