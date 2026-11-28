# Engine JSON API

The UI talks to the engine only through `engine/api.py` (`Session.handle_json`), running in
a web worker (`web/js/worker.js`, wrapped by `web/js/bridge.js`).

Request: `{"cmd": "<name>", "args": {...}}`.
Reply: `{"ok": true, "result": ...}` or `{"ok": false, "error": "message"}`.

| Command | Args | Result |
|---|---|---|
| `new_game` | `seed` (text) | state |
| `get_state` | none | state (with an empty `feed`) |
| `play_turn` | `plays`: list of `{card_id, target}` (at most `max_cards`) | state; `feed` = visible events of the weeks just simulated |
| `get_chain` | `event_id` | `{event_id, nodes}`: the event, all its causes back to the start, and their direct influences |
| `get_diff` | `surprise` (optional, default true); after the last turn | results. With `surprise: false` no noise runs are made: fast, but `surprise_done` is false and the ripple score total is 0. Call again without it to complete. |
| `get_concepts` | none | `{concepts[]}`: every concept card (see Concept below), sorted by title |
| `get_quiz` | `form` ("A" or "B") | `{form, items[]}`, items `{id, stem, options[], topic, status}`, no answers |
| `grade_quiz` | `form`, `answers` `{item id: option index or null}` | `{form, correct, total, answered, items[]}`, items `{id, chosen, answer, correct, rationale}` (shown only after the post-test) |
| `new_participant_code` | `entropy`: 5 random bytes from `crypto.getRandomValues` | `{code}` like `QMBJ-W2H9-Y` |
| `export_session` | `concepts_viewed` (optional); `study` (optional): `{participant_code, demographics, pre_answers, post_answers, usability}` | `{json, csv}`: the export dict and one CSV row with header (`docs/EXPORT_FORMAT.md`) |
| `sessions_csv` | `exports`: list of export dicts | `{csv}` with one row per export |
| `benchmark` | `seed`, `kind` ("run" or "results") | `run`: `{events, digest}` of one no-action run; `results`: `{ripple_size, noise_runs}` after a scripted game scored with surprise. Used by the UI test and Settings > Performance check |

## State

`seed, turn, turns, tick, ticks, finished, budget, action_points, max_cards`,
`theme {title, disease_name, disease_note}`,
`district {name, population, blocks[]}` where a block is
`{id, name, vaccine_stock, cold_chain_ok, overloaded, villages[]}` and a village is
`{id, name, kind, population, reported_cases, reported_week, deaths, coverage, trust, rumour, outbreak}`,
`totals {reported_cases, deaths, coverage}`,
`hand[]` of cards `{id, name, family, description, budget_cost, action_points, target_kind, concepts}`,
`feed[]` of events.

The player sees reported cases only; true cases are in the results.

## Event

`{id, tick, kind, place_id, place_name, payload, causes, influences, domain}`.
`causes` are real mechanisms. `influences` are earlier events downstream of a player action
that may have shifted this event (ADR-005). Sentences for each kind are in
`content/i18n/en.json` under `event.<kind>`.

## Results (`get_diff`)

`player` and `baseline`: `{cases, reported_cases, deaths, coverage, coverage_gap, mean_trust, outbreaks, stockouts, sessions_missed}`;
`deltas {cases_averted, deaths_averted, coverage_gain, gap_reduction, trust_gain, stockouts_added}`;
`health_score {deaths_part, cases_part, coverage_part, equity_part, total}`;
`ripple_score {reach, depth, surprise, total}`; `surprise_done`; `ripple_size`;
`added` and `prevented`: event kind -> count (only in the player's run / only in the baseline);
`chains[]`: `{events[], concept}` where concept is a Concept or null;
`series {player_cases[], baseline_cases[]}` (cumulative true cases per week).

## Concept

`{id, title, body, badge, parameters[], competency}`. `badge` is `illustrative` unless the
concept and all its parameters are `reviewed`. `parameters[]` are `{name, value, unit, status}`.
`competency` is the entry from `content/competencies.json` (code `TODO` until verified).

## Export (`export_session`)

Schema version 2, described field by field in `docs/EXPORT_FORMAT.md` and checked by
`engine/assess/schema.py` before it is returned. No names, dates or device details.
