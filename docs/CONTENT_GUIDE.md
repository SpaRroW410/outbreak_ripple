# Content guide

Everything the game says or assumes is data under `content/`. After any edit run
`python -m tools.validate_content` (also part of `make check`).

## Parameters: `content/parameters/<domain>.json`

```json
"infectious.r0": {"value": 3.0, "unit": "...", "source": "TODO", "status": "illustrative", "note": "..."}
```

- `status`: `illustrative` (default), `sourced` (a real, checked citation is in `source`),
  `reviewed` (**owner only**).
- No source known: `"source": "TODO"` and `"status": "illustrative"`. Never invent a citation.

## Cards: `content/cards/*.json`

`id, name, family, description, cost {budget, action_points}, targets, effects[], concepts[]`.
- `family`: surveillance, immunisation, communication, staffing, investigation, meddle.
- `targets`: village, block or district.
- `effects`: see the op list at the top of `engine/actions/ops.py`. Complex behaviour is a
  named handler in `engine/actions/handlers.py` (`{"op": "handler", "name": "..."}`).
- `concepts`: ids of concept cards the card demonstrates (at least one).

## Concept cards: `content/concepts/*.json`

`id, title, body, competency, parameters[], status`. `status` is `draft` until the owner
reviews it. `parameters` lists the parameters the text depends on; the UI badge says
"reviewed" only when the card and all of those parameters are reviewed.

## Competencies: `content/competencies.json`

`id, code, official_text, working_topic, verified, note`. Until the owner copies the code
and wording from the official NMC document, `code` and `official_text` stay `"TODO"` and
`verified` stays `false`. The validator rejects anything else.

## Themes: `content/themes/<id>.json`

Clock, turn rules, world size and name parts, scoring weights, event weights for the
explain screen, and which event kinds are hidden from the feed.

## Strings: `content/i18n/en.json`

UI text and one sentence per event kind (`event.<kind>`), with `{place}` and payload fields
as placeholders.

## Quiz items: `content/quizzes/form_a.json`, `form_b.json`

`id, form (A|B), topic, stem, options[], answer (index from 0), rationale, competency,
difficulty (remember|understand|apply|analyse|evaluate), status (draft|reviewed)`.
- The two forms must be **parallel**: each `topic` appears exactly once in form A and once in
  form B (the validator checks this). Form A is the pre-test, form B the post-test.
- Agent-written items are `draft`; only the owner sets `reviewed`.
- Changing an item's options changes what the option indexes in old exports mean: change
  `content/VERSION` whenever quiz items change.

## Study setup: `content/study/study.json`

Consent text (`consent_title`, `consent_status`, `consent_paragraphs`, `agree_label`,
`consent_version`), which form is pre and post, demographic questions (`id`, `label`,
`options`; the first option should be "Prefer not to say"), the five agreement labels and the
usability statements. The consent text is a template that needs IEC review
(`docs/CONSENT_TEMPLATE.md`); raise `consent_version` whenever it changes. Update the batch
years each academic year.
