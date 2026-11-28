// Concept library (SDD 9): every concept card, grouped by competency topic. Opening a card
// counts as "viewed" in the session counters (SDD 8).

import { conceptPanel } from "./explain.js";
import { h, t } from "./dom.js";

function groupByTopic(concepts) {
  const groups = new Map();
  for (const concept of concepts) {
    const topic = concept.competency.working_topic;
    if (!groups.has(topic)) groups.set(topic, []);
    groups.get(topic).push(concept);
  }
  return Array.from(groups.entries()).sort((a, b) => a[0].localeCompare(b[0]));
}

/** Library screen. */
export function renderLibrary(app) {
  const section = h("section", { class: "stack" },
    h("h2", {}, t("library.heading")),
    h("p", {}, t("library.intro")),
    h("p", { class: "muted" }, t("library.badge_note")));
  app.engine("get_concepts").then((library) => {
    for (const [topic, concepts] of groupByTopic(library.concepts)) {
      section.append(h("h3", {}, topic), ...concepts.map((concept) => {
        const details = h("details", { "data-concept": concept.id },
          h("summary", {}, `${concept.title} (${t(`results.badge.${concept.badge}`)})`),
          conceptPanel(concept));
        details.addEventListener("toggle", () => {
          if (details.open) app.recordConcept(concept.id);
        });
        return details;
      }));
    }
  }).catch(() => {});
  return section;
}
