// App shell: holds UI state, switches screens, saves the run in progress, and wraps engine
// calls. Presentation only: every rule of the game and of grading lives in the Python engine.

import { call, engineReady, timings } from "./bridge.js";
import { h, setStrings, t } from "./dom.js";
import { renderExplain } from "./explain.js";
import { renderChain, renderFeed } from "./feed.js";
import { renderLibrary } from "./library.js";
import { renderFeedback, renderQuiz } from "./quiz.js";
import { renderResults } from "./results.js";
import { renderBriefing, renderHome } from "./screens.js";
import { registerServiceWorker } from "./offline.js";
import { applySettings, renderSettings } from "./settings.js";
import * as store from "./storage.js";
import { renderAbout, renderCode, renderConsent, renderDone, renderUsability } from "./study.js";
import { nextStep, randomSeed, startStudy } from "./studyflow.js";
import { renderTurn } from "./turn.js";

const SCREENS = { home: renderHome, briefing: renderBriefing, turn: renderTurn, feed: renderFeed,
  chain: renderChain, results: renderResults, explain: renderExplain, library: renderLibrary,
  settings: renderSettings, consent: renderConsent, code: renderCode, about: renderAbout,
  pre: (app) => renderQuiz(app, "pre", (answers) => app.studyStep("pre_done", answers)),
  post: (app) => renderQuiz(app, "post", (answers) => app.studyStep("post_done", answers)),
  feedback: (app) => renderFeedback(app, () => app.studyStep("feedback_done")),
  usability: renderUsability, done: renderDone };
const GAME_NAV = ["briefing", "turn", "feed", "results"];

const app = {
  state: null, // latest get_state / play_turn result from the engine
  feed: [], // all visible events so far
  results: null, // get_diff result, once the run is over
  cardNames: {}, // card id -> name, for event text
  study: null, // study configuration from content/study/study.json
  versions: {}, // engine and content versions from build.json
  settings: store.loadSettings(),
  current: store.loadCurrent(), // the saved run / study session, or null
  chainEventId: null,
  chainReturn: "feed",
  screen: "home",
  notice: "", // one-off message shown on the home screen
  show, engine, startGame, resumeRun, studyStep, exportStudy, recordConcept, save,
};

/** True while a study session is on a screen where other screens must stay closed. */
function locked() {
  return app.current?.mode === "study" && app.current.step !== "game";
}

/** Switch to a screen and move focus to it. */
function show(screen) {
  app.screen = screen;
  document.getElementById("error").textContent = "";
  const main = document.getElementById("screen");
  const notice = app.notice ? h("p", { class: "notice", role: "status", id: "notice" },
    t(app.notice)) : null;
  app.notice = "";
  main.replaceChildren(...[notice, SCREENS[screen](app)].filter((node) => node !== null));
  renderNav();
  main.focus({ preventScroll: true });
  window.scrollTo(0, 0);
}

function renderNav() {
  const nav = document.getElementById("nav");
  const inGame = app.state !== null && !locked();
  nav.hidden = !inGame;
  nav.setAttribute("aria-label", t("nav.label"));
  nav.replaceChildren(...GAME_NAV.map((screen) => h("button", {
    type: "button", "data-screen": screen,
    "aria-current": app.screen === screen ? "page" : null,
    onclick: () => show(screen),
  }, t(`nav.${screen}`))));
  const tools = document.getElementById("tools");
  tools.hidden = locked();
  tools.replaceChildren(...["home", "library", "settings"].map((screen) => h("button", {
    type: "button", class: "plain", "data-screen": screen,
    "aria-current": app.screen === screen ? "page" : null,
    onclick: () => show(screen),
  }, t(`nav.${screen}`))));
}

/** Call the engine, showing a status line while waiting and any error it reports. */
async function engine(cmd, args = {}, statusKey = null) {
  const status = document.getElementById("status");
  const error = document.getElementById("error");
  error.textContent = "";
  if (statusKey) status.textContent = t(statusKey);
  try {
    return await call(cmd, args);
  } catch (problem) {
    error.textContent = problem.message;
    throw problem;
  } finally {
    if (statusKey) status.textContent = "";
  }
}

/** Write the run in progress to local storage (survives a reload or a closed tab). */
function save() {
  store.saveCurrent(app.current);
}

function recordConcept(conceptId) {
  if (!app.current) return;
  const viewed = new Set(app.current.concepts_viewed || []);
  viewed.add(conceptId);
  app.current.concepts_viewed = Array.from(viewed).sort();
  save();
}

/** Start a new game. Plain runs replace any saved run; study runs keep their session. */
async function startGame(seed) {
  if (app.current?.mode !== "study") {
    app.current = { mode: "play", step: "game", seed, turns: [], concepts_viewed: [],
      engine_version: app.versions.engine_version };
  } else {
    Object.assign(app.current, { step: "game", seed, turns: [] });
  }
  app.state = await engine("new_game", { seed }, "app.loading");
  app.feed = [];
  app.results = null;
  save();
  show("briefing");
}

/** Rebuild the saved game by replaying its turns (the engine is deterministic). */
async function resumeRun() {
  const current = app.current;
  if (app.state && app.state.seed === current.seed && current.step === "game") {
    show(app.state.finished ? "results" : "briefing"); // still loaded: nothing to replay
    return;
  }
  if (current.step === "game" && !current.seed) {
    await startGame(randomSeed()); // reloaded between the pre-test and the first game state
    return;
  }
  if (current.engine_version && current.engine_version !== app.versions.engine_version) {
    app.notice = "app.updated_replay"; // the replay may differ from what was seen before
  }
  if (current.seed) {
    app.state = await engine("new_game", { seed: current.seed }, "app.resuming");
    app.feed = [];
    app.results = null;
    for (const plays of current.turns) {
      app.state = await engine("play_turn", { plays }, "app.resuming");
      app.feed = app.feed.concat(app.state.feed);
    }
  }
  if (current.mode === "study" && current.step !== "game") show(current.step);
  else show(app.state?.finished ? "results" : "briefing");
}

/** Advance the study session (see studyflow.js for the order of steps). */
async function studyStep(event, payload = null) {
  if (event === "start") {
    app.current = await startStudy(app);
    app.state = null;
    save();
    show(app.current.step);
    return;
  }
  const step = await nextStep(app, event, payload);
  save();
  if (step === "home") show("home");
  else if (step === "game") await startGame(randomSeed());
  else show(step);
}

/** Ask the engine to grade, validate and format the study export; store a copy locally. */
async function exportStudy() {
  const current = app.current;
  const result = await engine("export_session", {
    concepts_viewed: current.concepts_viewed || [],
    study: { participant_code: current.study.participant_code,
      demographics: current.study.demographics, pre_answers: current.study.pre_answers,
      post_answers: current.study.post_answers, usability: current.study.usability },
  });
  store.addSession(result.json);
  return result;
}

async function main() {
  const [content, build] = await Promise.all([
    fetch("content.json").then((response) => response.json()),
    fetch("build.json").then((response) => response.json()),
  ]);
  setStrings(content.i18n.en);
  for (const card of content.cards) app.cardNames[card.id] = card.name;
  app.study = content.study;
  app.versions = build;
  applySettings(app.settings);
  document.title = t("app.title");
  document.getElementById("app-title").textContent = t("app.title");
  document.getElementById("disclaimer").textContent = t("app.disclaimer");
  document.getElementById("version").textContent = t("home.version", {
    engine: build.engine_version, content: build.content_version });
  engineReady.then(registerServiceWorker);
  if (app.current?.mode === "study") await resumeRun();
  else show("home");
}

// Hook for the automated UI test (timings of engine calls). Not used by the app itself.
window.outbreakRipple = { call, timings, app };

main().catch((problem) => {
  document.getElementById("error").textContent = `${t("app.load_failed")} ${problem.message}`;
});
