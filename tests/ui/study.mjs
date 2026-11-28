// UI test 2 of 2 (SDD 11, Phase 3 and 4): settings, concept library, the full study flow
// (consent, participant code, demographics, pre-test, game, post-test, feedback, usability,
// JSON and CSV export), resuming after a reload, declining consent, and offline use through
// the service worker. axe-core in light and dark and 200% text on every new screen.

import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { playOneTurn, ROOT, UiRun } from "./helpers.mjs";

const run = new UiRun("ui_study", 8766);
const CODE = /^[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]$/;
const codes = [];

async function answerQuiz(page, skip) {
  await page.waitForSelector("fieldset.question");
  const questions = page.locator("fieldset.question");
  const count = await questions.count();
  for (let i = skip; i < count; i += 1) {
    await questions.nth(i).locator("input[type=radio]").first().check();
  }
  return count;
}

async function settingsAndLibrary(page) {
  await page.click("#tools button[data-screen=settings]");
  await page.waitForSelector("#setting-study");
  await run.inspect(page, "settings", "#clear-data");
  run.check(!(await page.isChecked("#setting-study")), "study mode must be off by default");
  await page.check("#setting-study");
  await page.click("#perf-run");
  await page.waitForFunction(() => /ms/.test(document.getElementById("perf-output").textContent),
    null, { timeout: 120000 });
  run.report.settings_perf_text = (await page.textContent("#perf-output")).split("\n")[0];
  await page.click("#tools button[data-screen=library]");
  await page.waitForSelector("details[data-concept]");
  run.report.library_concepts = await page.locator("details[data-concept]").count();
  await page.locator("details[data-concept=herd_immunity] summary").click();
  await run.inspect(page, "library", "details[data-concept=herd_immunity] summary");
}

async function studyUntilGame(page) {
  await page.click("#tools button[data-screen=home]");
  await page.click("#start-study");
  await page.waitForSelector("#consent-agree");
  await run.inspect(page, "consent", "#consent-continue");
  run.check(await page.isDisabled("#consent-continue"), "continue needs the consent tick");
  run.check(await page.locator("#tools").isHidden(), "library must be closed during the study");
  await page.check("#consent-agree");
  await page.click("#consent-continue");
  await page.waitForSelector("#participant-code");
  const code = (await page.textContent("#participant-code")).trim();
  codes.push(code);
  run.check(CODE.test(code), `participant code has the wrong shape: ${code}`);
  await run.inspect(page, "code", "#code-next");
  await page.click("#code-next");
  await page.waitForSelector("#demo-phase");
  await page.selectOption("#demo-phase", "Phase II");
  await run.inspect(page, "about", "#about-next");
  await page.click("#about-next");
  const preCount = await answerQuiz(page, 0);
  run.check(preCount === 10, `pre-test should have 10 items, has ${preCount}`);
  await run.inspect(page, "pre-test", "#quiz-submit");
  await page.click("#quiz-submit");
  await page.waitForSelector("#go-turn", { timeout: 120000 });
}

async function gameWithReload(page) {
  for (let turn = 0; turn < 3; turn += 1) await playOneTurn(page);
  await page.reload();
  await page.waitForSelector("#go-turn", { timeout: 120000 });
  const week = await page.textContent("#screen");
  run.check(/Week 26 of 52/.test(week), "after a reload the run should resume at week 26");
  for (let turn = 3; turn < 6; turn += 1) await playOneTurn(page);
  await page.click("#feed-next");
  await page.waitForSelector("#to-posttest", { timeout: 120000 });
  await page.click("#to-explain");
  await page.waitForSelector("#explain-back");
  await page.click("#explain-back");
  await page.click("#to-posttest");
}

async function postTestToExport(page) {
  await answerQuiz(page, 1); // leave the first question empty on purpose
  await page.click("#quiz-submit");
  run.check(/1 question/.test(await page.textContent(".warning")), "unanswered warning");
  await page.click("#quiz-submit");
  await page.waitForSelector("#post-score");
  await run.inspect(page, "feedback", "#feedback-next");
  await page.click("#feedback-next");
  await page.waitForSelector("#usability-next");
  for (const item of await page.locator("fieldset.question").all()) {
    await item.locator("input[type=radio]").nth(3).check();
  }
  await run.inspect(page, "usability", "#usability-next");
  await page.click("#usability-next");
  await page.waitForSelector("#export-csv");
  await run.inspect(page, "done", "#export-csv");
  const jsonDownload = page.waitForEvent("download");
  await page.click("#export-json");
  const jsonPath = await (await jsonDownload).path();
  const csvDownload = page.waitForEvent("download");
  await page.click("#export-csv");
  const csvText = readFileSync(await (await csvDownload).path(), "utf8");
  const problems = execFileSync("python3", ["-c", "import json,sys\n"
    + "from engine.assess.schema import validate_export\n"
    + "print(json.dumps(validate_export(json.load(open(sys.argv[1])))))", jsonPath],
  { cwd: ROOT }).toString().trim();
  run.check(problems === "[]", `exported JSON fails the schema: ${problems}`);
  const data = JSON.parse(readFileSync(jsonPath, "utf8"));
  run.check(data.participant_code === codes[0], "export carries the participant code");
  run.check(data.pre.answered === 10 && data.post.answered === 9, "quiz answers in export");
  run.check(data.plays.length === 6 && data.demographics.phase === "Phase II", "plays, demo");
  run.check(Object.values(data.usability).every((value) => value === 4), "usability answers");
  run.check(data.counters.concepts_viewed.length >= 1, "concepts viewed are counted");
  const [header, row, rest] = csvText.split("\n");
  run.check(header.startsWith("schema_version,") && row.includes(codes[0]) && rest === "",
    "CSV has a header and one row");
  run.report.export_csv_columns = header.split(",").length;
  await page.click("#study-finish");
  await page.waitForSelector("#notice");
}

async function declineAndSecondCode(page) {
  await page.click("#start-study");
  await page.click("#consent-decline");
  await page.waitForSelector("#notice");
  run.check(/Nothing was recorded/.test(await page.textContent("#notice")), "decline notice");
  await page.click("#start-study");
  await page.check("#consent-agree");
  await page.click("#consent-continue");
  codes.push((await page.textContent("#participant-code")).trim());
  run.check(codes[0] !== codes[1], "two sessions must get different participant codes");
  // A reload just after the pre-test, before the game existed, must start the game.
  await page.evaluate(() => {
    const key = "outbreak-ripple.current.v1";
    const current = JSON.parse(window.localStorage.getItem(key));
    Object.assign(current, { step: "game", seed: null, turns: [] });
    window.localStorage.setItem(key, JSON.stringify(current));
  });
  await page.reload();
  await page.waitForSelector("#go-turn", { timeout: 120000 });
}

async function offline(page) {
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null, null,
    { timeout: 120000 });
  await page.evaluate(() => window.localStorage.clear());
  await run.context.setOffline(true);
  await page.reload();
  await page.waitForSelector("#start", { timeout: 120000 });
  await page.click("#start");
  await page.waitForSelector("#go-turn", { timeout: 120000 });
  await playOneTurn(page);
  run.report.offline_turn_played = true;
  await run.context.setOffline(false);
}

await run.start();
try {
  const page = await run.newPage();
  await run.open(page, "#start");
  await settingsAndLibrary(page);
  await studyUntilGame(page);
  await gameWithReload(page);
  await postTestToExport(page);
  await declineAndSecondCode(page);
  await offline(page);
} catch (error) {
  run.failures.push(`test crashed: ${error.stack}`);
}
await run.finish({ participant_codes: codes });
