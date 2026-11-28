// Study screens around the game: consent, participant code, optional demographic buckets,
// usability questions and the export (SDD 8). Nothing here leaves the device unless the
// student saves the export file and hands it over.

import { h, t } from "./dom.js";
import { downloadText } from "./download.js";

/** Consent: the template text from content/study/study.json (needs IEC review). */
export function renderConsent(app) {
  const study = app.study;
  const agree = h("input", { type: "checkbox", id: "consent-agree" });
  const go = h("button", { type: "button", class: "wide", id: "consent-continue", disabled: true,
    onclick: () => app.studyStep("consented") }, t("study.continue"));
  agree.addEventListener("change", () => { go.disabled = !agree.checked; });
  return h("section", { class: "stack" },
    h("h2", {}, study.consent_title),
    h("p", { class: "tag warning-tag" }, study.consent_status),
    study.consent_paragraphs.map((text) => h("p", {}, text)),
    h("label", { class: "pick", for: "consent-agree" }, agree, study.agree_label),
    go,
    h("button", { type: "button", class: "plain wide", id: "consent-decline",
      onclick: () => app.studyStep("declined") }, t("study.decline")));
}

/** Participant code: made by the engine from browser randomness, never from typed text. */
export function renderCode(app) {
  const code = app.current.study.participant_code;
  return h("section", { class: "stack" },
    h("h2", {}, t("study.code_heading")),
    h("p", { class: "code", id: "participant-code" }, code),
    h("p", {}, t("study.code_note")),
    h("button", { type: "button", class: "wide", id: "code-next",
      onclick: () => app.studyStep("code_seen") }, t("study.next")));
}

/** Optional demographic buckets. */
export function renderAbout(app) {
  const answers = app.current.study.demographics;
  const fields = app.study.demographics.map((field) => {
    const select = h("select", { id: `demo-${field.id}` },
      field.options.map((option) => h("option", { value: option,
        selected: (answers[field.id] ?? field.options[0]) === option }, option)));
    select.addEventListener("change", () => { answers[field.id] = select.value; });
    answers[field.id] = select.value;
    return h("div", {}, h("label", { for: `demo-${field.id}` }, field.label), select);
  });
  return h("section", { class: "stack" },
    h("h2", {}, t("study.about_heading")),
    h("p", {}, t("study.about_note")),
    fields,
    h("button", { type: "button", class: "wide", id: "about-next",
      onclick: () => app.studyStep("about_done") }, t("study.start_pretest")));
}

/** Usability and engagement statements on a 1 to 5 agreement scale (draft items). */
export function renderUsability(app) {
  const answers = app.current.study.usability;
  const labels = app.study.likert_labels;
  const items = app.study.usability.map((item) => h("fieldset", { class: "question" },
    h("legend", {}, item.text),
    labels.map((label, index) => {
      const value = index + 1;
      const id = `u-${item.id}-${value}`;
      return h("label", { class: "option", for: id },
        h("input", { type: "radio", name: `u-${item.id}`, id, value: String(value),
          checked: answers[item.id] === value,
          onchange: () => { answers[item.id] = value; } }),
        h("span", {}, `${value}. ${label}`));
    })));
  return h("section", { class: "stack" },
    h("h2", {}, t("study.usability_heading")),
    h("p", {}, t("study.usability_note")),
    items,
    h("button", { type: "button", class: "wide", id: "usability-next", onclick: () => {
      for (const item of app.study.usability) answers[item.id] = answers[item.id] ?? null;
      app.studyStep("usability_done");
    } }, t("study.finish")));
}

/** Last screen: save the export as JSON and CSV. */
export function renderDone(app) {
  const section = h("section", { class: "stack" },
    h("h2", {}, t("study.done_heading")),
    h("p", {}, t("study.done_note", { code: app.current.study.participant_code })));
  app.exportStudy().then((result) => {
    const stem = `outbreak-ripple-${result.json.participant_code}`;
    section.append(
      h("button", { type: "button", class: "wide", id: "export-json", onclick: () =>
        downloadText(`${stem}.json`, JSON.stringify(result.json, null, 2), "application/json") },
      t("study.save_json")),
      h("button", { type: "button", class: "wide", id: "export-csv", onclick: () =>
        downloadText(`${stem}.csv`, result.csv, "text/csv") }, t("study.save_csv")),
      h("p", { class: "muted" }, t("study.saved_locally")),
      h("button", { type: "button", class: "plain wide", id: "study-finish",
        onclick: () => app.studyStep("finished") }, t("study.back_home")));
  }).catch(() => {});
  return section;
}
