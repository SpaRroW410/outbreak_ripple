// Results: scores and the comparison with the no-action baseline. The cause chains are on
// the Explain screen (explain.js). Loaded in two steps: everything except "surprise" first,
// then the slower noise runs that complete the ripple score.

import { h, percent, t } from "./dom.js";
import { downloadText } from "./download.js";

function comparisonTable(results) {
  const rows = [
    ["results.cases", results.player.cases, results.baseline.cases],
    ["results.reported", results.player.reported_cases, results.baseline.reported_cases],
    ["results.deaths", results.player.deaths, results.baseline.deaths],
    ["results.coverage", `${percent(results.player.coverage)}%`,
      `${percent(results.baseline.coverage)}%`],
    ["results.gap", `${percent(results.player.coverage_gap)}%`,
      `${percent(results.baseline.coverage_gap)}%`],
    ["results.trust", `${percent(results.player.mean_trust)}%`,
      `${percent(results.baseline.mean_trust)}%`],
    ["results.outbreaks", results.player.outbreaks, results.baseline.outbreaks],
    ["results.stockouts", results.player.stockouts, results.baseline.stockouts],
  ];
  // The wrapper lets the table scroll sideways when text is very large.
  return h("div", { class: "scroll", tabindex: "0", role: "region",
    "aria-label": t("results.table_caption") }, h("table", {},
    h("caption", {}, t("results.table_caption")),
    h("thead", {}, h("tr", {}, h("th", { scope: "col" }, t("results.metric")),
      h("th", { scope: "col", class: "num" }, t("results.you")),
      h("th", { scope: "col", class: "num" }, t("results.baseline")))),
    h("tbody", {}, rows.map(([key, mine, base]) => h("tr", {},
      h("th", { scope: "row" }, t(key)), h("td", { class: "num" }, mine),
      h("td", { class: "num" }, base))))));
}

function kindList(titleKey, counts) {
  const kinds = Object.keys(counts);
  if (kinds.length === 0) return null;
  return h("div", {}, h("h3", {}, t(titleKey)),
    h("ul", {}, kinds.map((kind) => h("li", {},
      `${counts[kind]} × ${t(`event.${kind}`, { place: "…", cases: "…", deaths: "…",
        doses: "…", immune_percent: "…", villages: "…", card: "…" })}`))));
}

async function exportPlay(app, kind) {
  const result = await app.engine("export_session", {
    concepts_viewed: app.current?.concepts_viewed || [] });
  const stem = `outbreak-ripple-${result.json.seed}`;
  if (kind === "csv") downloadText(`${stem}.csv`, result.csv, "text/csv");
  else downloadText(`${stem}.json`, JSON.stringify(result.json, null, 2), "application/json");
}

function rippleText(results) {
  const ripple = results.ripple_score;
  if (!results.surprise_done) return t("results.ripple_pending");
  return `${t("results.ripple_detail", ripple)}. ${
    t("results.ripple_size", { count: results.ripple_size })}.`;
}

function nextButtons(app) {
  if (app.current?.mode === "study") {
    return [h("button", { type: "button", class: "wide", id: "to-posttest",
      onclick: () => app.studyStep("game_done") }, t("study.to_posttest"))];
  }
  return [
    h("button", { type: "button", class: "plain wide", id: "export",
      onclick: () => exportPlay(app, "json").catch(() => {}) }, t("results.export")),
    h("button", { type: "button", class: "plain wide", id: "export-csv",
      onclick: () => exportPlay(app, "csv").catch(() => {}) }, t("results.export_csv")),
    h("button", { type: "button", class: "plain wide", id: "again",
      onclick: () => app.show("home") }, t("results.again"))];
}

function fill(app, section, results) {
  const health = results.health_score;
  const parts = [
    h("ul", { class: "stats" },
      h("li", {}, h("strong", { class: health.total >= 0 ? "score good" : "score bad",
        id: "health-score" }, health.total), t("results.health")),
      h("li", {}, h("strong", { class: "score", id: "ripple-score" },
        results.surprise_done ? results.ripple_score.total : "…"), t("results.ripple"))),
    h("p", { class: "muted" }, t("results.parts", { deaths: health.deaths_part,
      cases: health.cases_part, coverage: health.coverage_part, equity: health.equity_part })),
    h("p", { class: "muted", id: "ripple-detail", "aria-live": "polite" }, rippleText(results)),
    comparisonTable(results),
    h("button", { type: "button", class: "wide", id: "to-explain",
      onclick: () => app.show("explain") }, t("results.explain")),
    kindList("results.prevented", results.prevented),
    kindList("results.added", results.added),
    nextButtons(app)];
  section.append(...parts.flat().filter((part) => part !== null));
}

/** Second step: noise runs for "surprise", then update the ripple score in place. */
function completeRipple(app) {
  app.engine("get_diff", { surprise: true }).then((results) => {
    app.results = results;
    const score = document.getElementById("ripple-score");
    const detail = document.getElementById("ripple-detail");
    if (score) score.textContent = results.ripple_score.total;
    if (detail) detail.textContent = rippleText(results);
  }).catch(() => {});
}

/** Results screen; asks the engine for the baseline comparison on first view. */
export function renderResults(app) {
  const section = h("section", { class: "stack" }, h("h2", {}, t("results.heading")));
  if (!app.state.finished) {
    section.append(h("p", {}, t("results.not_ready")));
  } else if (app.results) {
    fill(app, section, app.results);
    if (!app.results.surprise_done) completeRipple(app);
  } else {
    app.engine("get_diff", { surprise: false }, "results.working").then((results) => {
      app.results = results;
      if (app.screen !== "results") return;
      fill(app, section, results);
      if (!results.surprise_done) completeRipple(app);
    }).catch(() => {});
  }
  return section;
}
