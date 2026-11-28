// UI test 1 of 2 (SDD 11): the full play loop at 390x844 in headless Chromium against dist/,
// axe-core in light and dark on every screen, text at 200%, no network requests, and the
// performance measurement of the Pyodide build. Run with `make ui`.

import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { playOneTurn, ROOT, UiRun } from "./helpers.mjs";

const run = new UiRun("ui", 8765);
let turnsPlayed = 0;

async function playLoop(page) {
  await run.open(page, "#start");
  await run.inspect(page, "home", "#start");
  await page.fill("#seed", "ui-test");
  const began = Date.now();
  await page.click("#start");
  await page.waitForSelector("#go-turn", { timeout: 120000 });
  run.report.engine_ready_ms = Date.now() - began;
  await run.inspect(page, "briefing", "#go-turn");
  for (let turn = 0; turn < 6; turn += 1) {
    if (turn === 0) {
      await page.click("nav button[data-screen=turn]");
      await page.waitForSelector("#play-turn");
      run.check(await page.locator("article.card").count() === 5, "expected 5 cards");
      await run.inspect(page, "turn", "#play-turn");
    }
    await playOneTurn(page);
    turnsPlayed += 1;
    if (turn === 0) await run.inspect(page, "feed", "#feed-next");
  }
  run.check(await page.locator("ul.feed li").count() > 6, "feed should list events");
  await page.locator("button[data-why]").first().click();
  await page.waitForSelector("#chain-tree details, #chain-tree p");
  await run.inspect(page, "chain", "#chain-back");
  await page.click("#chain-back");
  await page.click("#feed-next");
  await page.waitForSelector("#health-score", { timeout: 120000 });
  run.report.results_first_step_ms = await page.evaluate(
    () => window.outbreakRipple.timings.get_diff);
  await page.waitForFunction(() => document.getElementById("ripple-score")?.textContent !== "…",
    null, { timeout: 120000 });
  run.report.results_second_step_ms = await page.evaluate(
    () => window.outbreakRipple.timings.get_diff);
  run.check(await page.locator("table tbody tr").count() === 8, "results table: 8 rows");
  run.check(/^-?\d/.test(await page.textContent("#health-score")), "health score is a number");
  run.check(!(await page.textContent("body")).includes("[object"), "raw object text in page");
  await run.inspect(page, "results", "#export");
  const download = page.waitForEvent("download");
  await page.click("#export-csv");
  run.check((await download).suggestedFilename() === "outbreak-ripple-ui-test.csv",
    "CSV export file name");
  await page.click("#to-explain");
  await page.waitForSelector("#explain-back");
  run.check(await page.locator("ol.chain").count() >= 1, "explain shows a cause chain");
  run.check(await page.locator(".concept").count() >= 1, "a chain carries a concept card");
  await run.inspect(page, "explain", "#explain-back");
}

async function median(page, args, repeats) {
  const times = [];
  let reply = null;
  for (let i = 0; i < repeats; i += 1) {
    reply = await page.evaluate((a) => window.outbreakRipple.call("benchmark", a), args);
    times.push(await page.evaluate(() => window.outbreakRipple.timings.benchmark));
  }
  times.sort((a, b) => a - b);
  return { reply, median: Math.round(times[Math.floor(repeats / 2)]),
    min: Math.round(times[0]), max: Math.round(times[repeats - 1]) };
}

async function measurePerformance(page) {
  const single = await median(page, { seed: "golden-1" }, 5);
  const results = await median(page, { seed: "golden-1", kind: "results" }, 3);
  const native = execFileSync("python3", ["-c",
    "from tools.experiments import load_content\nfrom engine.runner import run\n"
    + "print(run(load_content(), 'golden-1', []).log.digest())"], { cwd: ROOT }).toString().trim();
  const performance = {
    what: "time inside the Pyodide web worker: one 52-tick run without actions (5 repeats); "
      + "the full results computation incl. surprise noise runs (3 repeats)",
    median_ms: single.median, min_ms: single.min, max_ms: single.max, budget_ms: 2000,
    results_full_median_ms: results.median,
    surprise_noise_runs: results.reply.noise_runs,
    engine_ready_ms: run.report.engine_ready_ms,
    results_first_step_ms: Math.round(run.report.results_first_step_ms),
    results_second_step_ms: Math.round(run.report.results_second_step_ms),
    environment: `headless Chromium (Playwright) on ${os.cpus()[0].model}, ${os.cpus().length}`
      + ` cores, ${os.platform()} ${os.arch()}; not a phone`,
    phone: "not measured here: Chromium CPU throttling does not reach web workers. Measure on "
      + "a real phone with Settings > Performance check (docs/PERFORMANCE.md).",
    same_log_as_native_python: single.reply.digest === native,
  };
  run.check(performance.median_ms < 2000, `52-tick run took ${performance.median_ms} ms`);
  run.check(performance.same_log_as_native_python, "Pyodide log differs from native Python");
  return performance;
}

await run.start();
let performance = {};
try {
  const page = await run.newPage();
  await playLoop(page);
  performance = await measurePerformance(page);
  run.check(turnsPlayed === 6, "six turns should be played");
} catch (error) {
  run.failures.push(`test crashed: ${error.stack}`);
}
writeFileSync(path.join(ROOT, "reports/performance.json"),
  `${JSON.stringify(performance, null, 2)}\n`);
await run.finish({ turns_played: turnsPlayed });
