// Quiz screens for the study's pre-test and post-test (SDD 8). The engine grades the
// answers; this page only collects them. No feedback is shown after the pre-test.

import { h, t } from "./dom.js";

function question(item, index, answers) {
  const name = `q-${item.id}`;
  return h("fieldset", { class: "question", "data-item": item.id },
    h("legend", {}, t("quiz.number", { number: index + 1 }), " ", item.stem),
    item.options.map((option, choice) => {
      const id = `${name}-${choice}`;
      return h("label", { class: "option", for: id },
        h("input", { type: "radio", name, id, value: String(choice),
          checked: answers[item.id] === choice,
          onchange: () => { answers[item.id] = choice; } }),
        h("span", {}, option));
    }));
}

/**
 * Quiz screen. `which` is "pre" or "post"; `onDone(answers)` receives
 * {item id: option index or null} once the student submits.
 */
export function renderQuiz(app, which, onDone) {
  const form = app.study[`${which}_form`];
  const answers = { ...(app.current.study[`${which}_answers`] || {}) };
  const section = h("section", { class: "stack" },
    h("h2", {}, t(`quiz.${which}_heading`)),
    h("p", {}, t(`quiz.${which}_intro`)));
  const body = h("div", { class: "stack" });
  section.append(body);
  app.engine("get_quiz", { form }).then((quiz) => {
    const items = quiz.items;
    const warning = h("p", { class: "warning", role: "alert" });
    const submit = h("button", { type: "button", class: "wide", id: "quiz-submit" },
      t("quiz.submit"));
    let confirmed = false;
    submit.addEventListener("click", () => {
      const missing = items.filter((item) => answers[item.id] === undefined).length;
      if (missing > 0 && !confirmed) {
        warning.textContent = t("quiz.unanswered", { count: missing });
        submit.textContent = t("quiz.submit_anyway");
        confirmed = true;
        return;
      }
      const complete = {};
      for (const item of items) complete[item.id] = answers[item.id] ?? null;
      onDone(complete);
    });
    body.append(...items.map((item, index) => question(item, index, answers)), warning, submit);
  }).catch(() => {});
  return section;
}

/** After the post-test: score and the reasoning behind each answer. */
export function renderFeedback(app, onNext) {
  const section = h("section", { class: "stack" }, h("h2", {}, t("quiz.feedback_heading")));
  const form = app.study.post_form;
  Promise.all([
    app.engine("get_quiz", { form }),
    app.engine("grade_quiz", { form, answers: app.current.study.post_answers }),
  ]).then(([quiz, score]) => {
    const stems = new Map(quiz.items.map((item) => [item.id, item]));
    section.append(
      h("p", { class: "score", id: "post-score" },
        t("quiz.score", { correct: score.correct, total: score.total })),
      h("ol", { class: "stack" }, score.items.map((row) => {
        const item = stems.get(row.id);
        const chosen = row.chosen === null ? t("quiz.no_answer") : item.options[row.chosen];
        return h("li", {},
          h("p", {}, item.stem),
          h("p", { class: row.correct ? "good" : "bad" },
            `${row.correct ? t("quiz.right") : t("quiz.wrong")}: ${chosen}`),
          row.correct ? null
            : h("p", {}, `${t("quiz.answer")}: ${item.options[row.answer]}`),
          h("p", { class: "muted" }, row.rationale));
      })),
      h("button", { type: "button", class: "wide", id: "feedback-next", onclick: onNext },
        t("study.next")));
  }).catch(() => {});
  return section;
}
