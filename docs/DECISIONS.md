# Decisions (ADR log)

Short records: context, decision, consequences. Newest at the bottom.

## ADR-001: Player actions are root events in the cause graph
Context: SDD 4.5 says causes are "an earlier event id or a player action id".
Decision: each played card is logged as an event of kind `player.action` (no cause needed,
like the genesis event). Consequences: one id space; `blast_radius(action_id)` is just a
graph query.

## ADR-002: Layering inside the engine
Context: the SDD says "dependencies point downward only" but `core/domain.py` (the plugin
contract) must mention the district types.
Decision: the static district dataclasses live in `engine/core/district.py`;
`engine/world/` holds only the generator. Order: core < world < domains < actions < scoring
< assess < top-level modules. Enforced by `tests/unit/test_dependencies.py`.

## ADR-003: `init_state(world, rng)` receives a WorldView
Context: the SDD signature returns nothing and passes no state.
Decision: `world` is a `WorldView` (district + the domain's state view + parameters).
`TickContext` adds `begin_scope`, `emit`, `schedule`, `inbox`.

## ADR-004: Binomial sampling by inversion, one uniform per draw
Context: the counterfactual compares two runs on the same streams. A standard sampler
gives unrelated results when its inputs differ slightly, so every tiny change would
re-roll the epidemic.
Decision: `Rng.binomial` uses exactly one uniform and is monotone in it (exact inversion
for small means, rounded normal approximation when n*min(p,1-p) > 30).
Consequences: small causes give small effects unless a threshold is crossed; the normal
approximation is not exact (acceptable for teaching; documented in the model page).

## ADR-005: Taint tracking in the state store; causes versus influences
Context: SDD 11 demands that a single card changes the run "only downstream of the action".
Hand-written cause links cannot guarantee that.
Decision: the state store tracks, per cell, a "taint": the latest event downstream of a
player action that may have influenced the cell. Reading a tainted cell taints the scope;
writes carry the scope's taint. When a domain emits an event in a tainted scope and none of
its real causes is downstream of an action, the taint is attached as an **influence**
(`Event.influences`), not as a cause. `causes` stay hand-written mechanisms.
Consequences: (1) tested guarantee: every event and every state cell that differs from the
baseline is downstream of an action; (2) the chain viewer shows causes, and shows influences
separately as "may also have been shifted by"; (3) taint is conservative: it spreads to
neighbouring villages every tick, so late in a run most events carry an influence link;
(4) the event schema has one field more than SDD 4.5 (`influences`); (5) domains must follow
the scope discipline in AGENTS.md rule 2.

## ADR-006: The illness is invented ("rash fever")
Context: gameplay needs R0 around 3 with weekly ticks; labelling that "measles" would teach
wrong numbers.
Decision: the Phase 2 theme uses an invented vaccine-preventable illness; all parameters are
`illustrative` with `source: "TODO"`. The owner may later map themes to real diseases with
sourced parameters.

## ADR-007: Cross-domain coupling uses state keys only
Decision: domains do not listen to each other's events. `infectious` exposes
`infectious.outbreak_event`, `infectious.D`, ... as state; `systems` reads them. Scheduled
events are delivered only to the domain named by the kind's prefix.
Consequences: `docs/COUPLING.md` (generated from `reads`/`writes`) is the complete list.

## ADR-008: Place names are generated from name parts
Decision: district, block and village names combine prefixes and suffixes listed in the
theme file. No real place is modelled; a generated name may coincide with a real village
name by chance.

## ADR-009: Budget and action points are turn accounting
Context: SDD 4.3 lists budget under systems state.
Decision: in Phase 2 budget does not influence the simulation, so it lives in
`engine/game.py`, not the state store. Move it into `systems` when a mechanic needs it.

## ADR-010: Definitions used by the quality bars
- Diff: two events match when tick, kind and place match; ripple size = events in exactly
  one run (player action events excluded).
- Butterfly "large ripple": ripple size >= 10 after one random card.
- Balance: share of a card among all cards played in the top 10% of 1,000 random-policy runs.
- Surprise: 1 - share of no-action runs with other dice (baseline + 5 noise runs) whose true
  case count is at least as far from their median as the player's.
- Ripple depth counts only the action and events the baseline does not have.

## ADR-011: Content text is English inside content files
Context: SDD 9 wants strings in `content/i18n/en.json`.
Decision: UI strings and event sentences are in `i18n/en.json`. Card names/descriptions and
concept text stay in their own JSON files (English); a per-language overlay is planned for
Phase 7. Competency entries use local ids with `code: "TODO"` until the owner copies the
official codes.

## ADR-012: No service worker yet
Decision: PWA caching is Phase 4 (roadmap). Phase 2's build is a static folder (`dist/`)
that works from any static server with no network calls.

## ADR-013: Hidden information
Decision: during play the API's feed omits `infectious.index_case` and
`infectious.importation` (theme key `feed_hidden_kinds`) and the dashboard shows reported
cases only. True case counts appear on the results screen. Deaths, coverage, trust and stock
are shown as known to the DHO.

## ADR-014: Study mode is a per-device setting, off by default
Context: SDD 10.10 wants experimental features behind flags, default off; SDD 14 says no
student data may be collected before ethics approval.
Decision: the study flow (consent, quizzes, export) appears only when "Research study mode"
is switched on in Settings on that device. The consent text is a template marked
"needs IEC review" (`content/study/study.json`, `docs/CONSENT_TEMPLATE.md`).
Consequences: ordinary play is unchanged; an investigator switches study mode on per device.

## ADR-015: Participant codes come from browser randomness, made into a code by the engine
Context: SDD 11 requires codes that are random and not derived from user input; the engine
has no source of randomness of its own (it is deterministic by design).
Decision: the page draws 5 bytes from `crypto.getRandomValues`; the engine turns them into
`XXXX-XXXX-C` (Crockford base 32, 40 bits) with a check symbol (odd position weights mod 32,
so any single wrong symbol is detected). `make_code` takes nothing but the bytes.
Consequences: collision chance is negligible for study-sized groups (2,000 codes tested);
codes can be validated wherever they are typed back.

## ADR-016: No emulated "phone" timing; real phones measure themselves
Context: Phase 4 asks for performance on a real phone. Chromium's CPU throttling, applied
to the page or to the worker target, did not slow the Pyodide web worker (measured: about
250-320 ms per run with and without 4x throttling).
Decision: report desktop numbers as desktop numbers; add Settings > Performance check, which
times a 52-tick run and the full results work on whatever device opens the app, shows the
numbers on screen and sends nothing. `tools/serve.py --lan` lets a phone on the same Wi-Fi
open a local build. See docs/PERFORMANCE.md.

## ADR-017: Results load in two steps; surprise_noise_runs lowered from 5 to 3
Context: the results screen ran the baseline plus 5 noise runs before showing anything
(about 2 s on the desktop test machine, so several times longer on a phone).
Decision: `get_diff {surprise: false}` returns everything except "surprise" after one
baseline run; the page then calls `get_diff` again to fill in the ripple score. Noise runs
lowered to 3 as a precaution until real-phone numbers exist (surprise is then estimated from
4 runs instead of 6, so it moves in coarser steps).
Consequences: results appear after one run (about 0.3 s on desktop). The owner can raise or
lower `scoring.surprise_noise_runs` after measuring on phones.

## ADR-018: What the export contains, and what it does not
Decision: export schema version 2 holds the participant code, consent version, optional
demographic buckets, pre and post answers with scores, usability answers (1 to 5), seed,
plays, scores, cards played per family and concepts viewed, plus engine and content
versions. It holds no dates, times, durations, device or browser details. The CSV is one
row per session with a fixed column order per content version (`docs/EXPORT_FORMAT.md`).
Every export is checked against `engine/assess/schema.py` before the page receives it.
Consequences: researchers cannot analyse time on task; adding it later needs an owner
decision, a schema version bump and consent text that mentions it.

## ADR-019: A saved run is restored by replaying it
Decision: the page stores the seed and the cards played each turn in localStorage; after a
reload it replays them through the engine (deterministic, so the same run comes back) and,
in a study, returns to the same step. If the engine version changed since the run was
saved, a notice says the replay may differ.

## ADR-020: The service worker is generated by the build
Decision: `web/sw.js` holds two placeholders; `tools/build_web.py` fills in a build id
(hash of all built files) and the list of files to cache. Cache-first for this app's own
files only; a new build id replaces the old cache. Pages workflow: `.github/workflows/
pages.yml` publishes `dist/` from `main` after quick checks.

## ADR-021: Quiz items and usability questions are agent drafts
Decision: 20 quiz items (two parallel forms of 10, one item per topic in each form) and 8
usability statements were written for this project by an AI agent and are marked draft.
The usability statements are not a validated instrument (not the SUS); the owner may
replace them. Batch years in the demographics list need updating each year.

## ADR-022: Concept library and Explain are separate screens
Decision: the results screen shows scores and the baseline comparison; "Explain" shows the
chains with their concept cards; "Concepts" (header) lists all concept cards with their
parameters (value, unit, status). Opening a concept card in either place counts as viewed.
The library and settings are hidden while a study session is on a non-game step, so the
pre-test cannot be looked up.

## ADR-023: Register the service worker after the engine has loaded
Context: `make firstload` showed a first visit downloading everything twice (27.5 MB for a
13.7 MB build): the service worker registered at start-up and fetched all files with the HTTP
cache bypassed while the page was still loading them.
Decision: the page registers the service worker only once the worker reports the engine
ready, and the install revalidates each file (`cache: "no-cache"`) instead of bypassing the
HTTP cache. Unchanged files come back as "304 Not Modified" from the browser's HTTP cache.
Consequences: the first visit downloads the build once; a new build still cannot mix in
stale files; offline use starts a few seconds later on the first visit (after the engine has
loaded instead of during loading).

## ADR-024: A standing "skill matters" check
Context: random play barely beats doing nothing (median health score about 0.2), which
left open whether the game rewards thinking at all.
Decision: `tools/policy.py` plays by simple public-health rules of thumb, seeing only what a
player sees and never playing meddle cards. `tests/invariants/test_policy.py` (in
`make check`) requires it to beat random play on at least 80% of 200 seeds and its median
score to be at least five times random play's. Measured: 96.5% of seeds, median 12.4
against 0.2. No game rules were changed.
Consequences: a change to cards or models that stops rewarding sensible play fails the
build. The policy is a yardstick, not an expert player: a better player would score higher.
