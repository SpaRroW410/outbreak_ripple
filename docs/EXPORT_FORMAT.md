# Session export format (schema version 2)

A study session ends with two files the student saves and hands to the investigator:
`outbreak-ripple-<code>.json` and `outbreak-ripple-<code>.csv`. They hold the same data.
Settings > Saved study sessions can also save every session stored on a device as one CSV
(one row each). Nothing is sent over the network.

The format is produced by `engine/assess/export.py` and checked by
`engine/assess/schema.py`. Any change needs a new `EXPORT_SCHEMA_VERSION`, an entry in
`NEWS.md` and an update of this page.

## What is not in the export

No name, roll number, phone, e-mail, date, time, duration, location, device or browser
details (ADR-018).

## JSON

| Key | Meaning |
|---|---|
| `schema_version` | 2 |
| `engine_version`, `content_version` | which build produced the file (results from different builds are distinguishable) |
| `consent_version` | version of the consent text the student agreed to; null outside study mode |
| `participant_code` | random code like `QMBJ-W2H9-Y`; null outside study mode |
| `demographics` | `{phase, batch}` as option text, for example "Prefer not to say" |
| `seed` | the game's seed (replaying seed and plays reproduces the run exactly) |
| `plays` | list of `{turn, card_id, target}` |
| `scores` | `{health {deaths_part, cases_part, coverage_part, equity_part, total}, ripple {reach, depth, surprise, total}, ripple_size}`; null if the game was not finished |
| `counters` | `cards_by_family` (every family, 0 if unused) and `concepts_viewed` (sorted ids) |
| `pre`, `post` | `{form, correct, total, answered, answers {item id: option index or null}}`; null if not taken |
| `usability` | `{item id: 1 to 5 or null}`; 1 = strongly disagree, 5 = strongly agree |

Option indexes start at 0, in the order the options appear in `content/quizzes/*.json`.

## CSV

One header row and one row per session, comma separated, UTF-8. Empty cell = missing.
The columns are fixed for a given content version, so files can be stacked:

| Columns | From |
|---|---|
| `schema_version`, `engine_version`, `content_version`, `consent_version`, `participant_code` | as in JSON |
| `demo_phase`, `demo_batch` | demographics |
| `seed`, `turns_played`, `cards_played`, `health_score`, `ripple_score`, `ripple_size` | game |
| `cards_<family>` (six columns) | counters |
| `concepts_viewed_count`, `concepts_viewed` (ids joined by `;`) | counters |
| `pre_form`, `pre_correct`, `pre_total`, `pre_answered`, then `pre_<item id>` per form A item | pre-test |
| `post_form`, `post_correct`, `post_total`, `post_answered`, then `post_<item id>` per form B item | post-test |
| `usability_<item id>` per usability statement | usability |

## Reading the files in R

```r
files <- list.files("exports", pattern = "\\.csv$", full.names = TRUE)
d <- do.call(rbind, lapply(files, read.csv, stringsAsFactors = FALSE))
stopifnot(length(unique(d$content_version)) == 1)  # stack one content version at a time
d$gain <- d$post_correct - d$pre_correct
summary(d$gain)
```

To score items differently, use the answer key in `content/quizzes/form_a.json` and
`form_b.json` (field `answer`, an option index).
