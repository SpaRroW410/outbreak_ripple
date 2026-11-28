// Order of the study session (SDD 8): consent, participant code, optional demographics,
// pre-test (form A), the game, post-test (form B), feedback, usability questions, export.
// Each step is saved, so a reload returns the student to the same place.

/** A seed for a new game, from the browser's random numbers. */
export function randomSeed() {
  const letters = "abcdefghjkmnpqrstuvwxyz23456789";
  const values = crypto.getRandomValues(new Uint8Array(6));
  return Array.from(values, (value) => letters[value % letters.length]).join("");
}

/** A fresh study session waiting for consent. */
export async function startStudy(app) {
  return {
    mode: "study", step: "consent", seed: null, turns: [], concepts_viewed: [],
    engine_version: app.versions.engine_version,
    study: { participant_code: null, consent_version: app.study.consent_version,
      demographics: {}, pre_answers: null, post_answers: null, usability: {} },
  };
}

/** Apply `event` to app.current and return the next screen ("home" ends the session). */
export async function nextStep(app, event, payload) {
  const current = app.current;
  const study = current.study;
  switch (event) {
    case "consented": {
      const entropy = Array.from(crypto.getRandomValues(new Uint8Array(5)));
      study.participant_code = (await app.engine("new_participant_code", { entropy })).code;
      current.step = "code";
      break;
    }
    case "declined":
      app.current = null;
      app.notice = "study.declined_notice";
      return "home";
    case "code_seen": current.step = "about"; break;
    case "about_done": current.step = "pre"; break;
    case "pre_done": study.pre_answers = payload; current.step = "game"; break;
    case "game_done": current.step = "post"; break;
    case "post_done": study.post_answers = payload; current.step = "feedback"; break;
    case "feedback_done": current.step = "usability"; break;
    case "usability_done": current.step = "done"; break;
    case "finished":
      app.current = null;
      app.state = null;
      app.notice = "study.finished_notice";
      return "home";
    default:
      throw new Error(`unknown study event ${event}`);
  }
  return current.step;
}
