// Explain screen (SDD 7): the top chains from the player's cards to what changed, each with
// one concept card, its competency topic and its illustrative/reviewed badge.

import { eventText, h, t } from "./dom.js";

/** A concept card with badge, competency and the parameters it rests on. */
export function conceptPanel(concept) {
  return h("div", { class: "concept" },
    h("h3", {}, `${concept.title} `, h("span", { class: "tag" },
      t(`results.badge.${concept.badge}`))),
    h("p", {}, concept.body),
    concept.parameters.length === 0 ? null : h("ul", { class: "params" },
      concept.parameters.map((parameter) => h("li", {},
        `${parameter.name}: ${parameter.value} ${parameter.unit} (${parameter.status})`))),
    h("p", { class: "muted" }, t("results.competency", {
      topic: concept.competency.working_topic })));
}

function chainPanel(app, chain, index) {
  const last = chain.events[chain.events.length - 1];
  const panel = h("section", { class: "block" },
    h("ol", { class: "chain" }, chain.events.map((event) => h("li", {},
      `${t("feed.week", { tick: event.tick })}: ${eventText(event, app.cardNames)}`))),
    h("button", { type: "button", class: "plain", "data-chain": index, onclick: () => {
      app.chainEventId = last.id;
      app.chainReturn = "explain";
      app.show("chain");
    } }, t("chain.heading")));
  if (chain.concept) {
    app.recordConcept(chain.concept.id);
    panel.append(conceptPanel(chain.concept));
  }
  return panel;
}

/** Explain screen; needs the results (fetched by the Results screen first). */
export function renderExplain(app) {
  const section = h("section", { class: "stack" },
    h("h2", {}, t("results.chains")),
    h("p", { class: "muted" }, t("results.chain_note")));
  if (!app.results) {
    section.append(h("p", {}, t("results.not_ready")));
    return section;
  }
  const chains = app.results.chains;
  section.append(
    ...(chains.length === 0 ? [h("p", {}, t("results.no_chains"))]
      : chains.map((chain, index) => chainPanel(app, chain, index))),
    h("button", { type: "button", class: "wide", id: "explain-back",
      onclick: () => app.show("results") }, t("explain.back")));
  return section;
}
