// Settings screen (SDD 9): theme, text size, study mode (feature flag, default off),
// offline status, an on-device performance check, stored study sessions and clearing data.

import { timings } from "./bridge.js";
import { downloadText } from "./download.js";
import { h, t } from "./dom.js";
import * as store from "./storage.js";

const TEXT_SCALES = [100, 125, 150, 175, 200];
const THEMES = ["system", "light", "dark"];

/** Apply theme and text size to the page. */
export function applySettings(settings) {
  const root = document.documentElement;
  if (settings.theme === "system") delete root.dataset.theme;
  else root.dataset.theme = settings.theme;
  root.style.fontSize = settings.textScale === 100 ? "" : `${settings.textScale}%`;
}

function change(app, key, value) {
  app.settings = { ...app.settings, [key]: value };
  store.saveSettings(app.settings);
  applySettings(app.settings);
}

function choiceGroup(app, key, values, labelFor) {
  return h("fieldset", { class: "question" },
    h("legend", {}, t(`settings.${key}`)),
    values.map((value) => {
      const id = `setting-${key}-${value}`;
      return h("label", { class: "option", for: id },
        h("input", { type: "radio", name: `setting-${key}`, id, value: String(value),
          checked: app.settings[key] === value, onchange: () => change(app, key, value) }),
        h("span", {}, labelFor(value)));
    }));
}

function studyToggle(app) {
  const box = h("input", { type: "checkbox", id: "setting-study", checked: app.settings.studyMode,
    onchange: () => change(app, "studyMode", box.checked) });
  return h("div", { class: "block stack" },
    h("label", { class: "pick", for: "setting-study" }, box, t("settings.study_mode")),
    h("p", { class: "muted" }, t("settings.study_note")));
}

/** Time engine work on this device; the numbers stay on screen and are never sent anywhere. */
async function performanceCheck(app, output) {
  output.textContent = t("settings.perf_running");
  const runs = [];
  for (let i = 0; i < 3; i += 1) {
    await app.engine("benchmark", { seed: `perf-${i}` });
    runs.push(Math.round(timings.benchmark));
  }
  await app.engine("benchmark", { seed: "perf-results", kind: "results" });
  const results = Math.round(timings.benchmark);
  runs.sort((a, b) => a - b);
  output.textContent = t("settings.perf_result", { run: runs[1], results,
    cores: navigator.hardwareConcurrency ?? "?", agent: navigator.userAgent });
}

function performancePanel(app) {
  const output = h("pre", { id: "perf-output", class: "perf", tabindex: "0" });
  return h("div", { class: "block stack" },
    h("h3", {}, t("settings.perf_heading")),
    h("p", {}, t("settings.perf_note")),
    h("button", { type: "button", class: "wide", id: "perf-run",
      onclick: () => performanceCheck(app, output).catch(() => {}) }, t("settings.perf_run")),
    output);
}

function sessionsPanel(app) {
  const sessions = store.loadSessions();
  const panel = h("div", { class: "block stack" },
    h("h3", {}, t("settings.sessions_heading")),
    h("p", {}, t("settings.sessions_count", { count: sessions.length })));
  if (sessions.length > 0) {
    panel.append(h("button", { type: "button", class: "wide", id: "sessions-csv", onclick: () =>
      app.engine("sessions_csv", { exports: sessions }).then((result) =>
        downloadText("outbreak-ripple-sessions.csv", result.csv, "text/csv")).catch(() => {}) },
    t("settings.sessions_csv")),
    h("button", { type: "button", class: "plain wide", id: "sessions-json", onclick: () =>
      downloadText("outbreak-ripple-sessions.json", JSON.stringify(sessions, null, 2),
        "application/json") }, t("settings.sessions_json")));
  }
  return panel;
}

function clearPanel(app) {
  return h("div", { class: "block stack" },
    h("h3", {}, t("settings.clear_heading")),
    h("p", {}, t("settings.clear_note")),
    h("button", { type: "button", class: "plain wide", id: "clear-data", onclick: () => {
      if (!window.confirm(t("settings.clear_confirm"))) return;
      store.clearAll();
      app.settings = store.loadSettings();
      applySettings(app.settings);
      app.current = null;
      app.state = null;
      app.notice = "settings.cleared";
      app.show("home");
    } }, t("settings.clear")));
}

function offlineStatus() {
  const ready = "serviceWorker" in navigator && navigator.serviceWorker.controller !== null;
  return h("p", { id: "offline-status" }, ready ? t("settings.offline_ready")
    : t("settings.offline_not_ready"));
}

/** Settings screen. */
export function renderSettings(app) {
  return h("section", { class: "stack" },
    h("h2", {}, t("settings.heading")),
    choiceGroup(app, "theme", THEMES, (value) => t(`settings.theme_${value}`)),
    choiceGroup(app, "textScale", TEXT_SCALES, (value) => `${value}%`),
    studyToggle(app),
    h("h3", {}, t("settings.offline_heading")),
    offlineStatus(),
    performancePanel(app),
    sessionsPanel(app),
    clearPanel(app),
    h("h3", {}, t("settings.about_heading")),
    h("p", {}, t("settings.privacy")),
    h("p", { class: "muted", id: "settings-version" }, t("settings.version", {
      engine: app.versions.engine_version, content: app.versions.content_version,
      build: app.versions.build_id ?? "dev" })));
}
