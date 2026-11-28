"""Anonymous session export as JSON and CSV (SDD section 8 and 12).

Contains no personal data: a random participant code, optional demographic
buckets, quiz answers, usability answers, seed and plays, scores, behaviour
counters and the engine, content and consent versions. No names, no dates,
no device details. The CSV is one row per session with a fixed column order
for a given content version, so files from many students can be stacked
(`rbind` in R). The format is described in docs/EXPORT_FORMAT.md.
"""

from __future__ import annotations

import csv
import io
from collections import Counter
from collections.abc import Mapping, Sequence
from typing import Any

from engine.actions.cards import FAMILIES
from engine.assess.quiz import QuizItem, QuizScore, form_items

EXPORT_SCHEMA_VERSION = 2


def quiz_block(score: QuizScore | None, answers: Mapping[str, int | None]) -> dict[str, Any] | None:
    """Export form of one graded quiz, or None if it was not taken."""
    if score is None:
        return None
    return {"form": score.form, "correct": score.correct, "total": score.total,
            "answered": score.answered,
            "answers": {str(row["id"]): answers.get(str(row["id"])) for row in score.items}}


def build_export(versions: Mapping[str, str | None], seed_text: str | None,
                 plays: Sequence[Mapping[str, Any]], card_families: Mapping[str, str],
                 scores: Mapping[str, Any] | None, concepts_viewed: Sequence[str],
                 study: Mapping[str, Any]) -> dict[str, Any]:
    """Assemble the export dict.

    `versions` has engine_version, content_version and consent_version.
    `plays` are {turn, card_id, target}. `study` has participant_code,
    demographics, pre, post (quiz blocks or None) and usability.
    """
    families = Counter(card_families[str(play["card_id"])] for play in plays)
    return {
        "schema_version": EXPORT_SCHEMA_VERSION,
        "engine_version": versions["engine_version"],
        "content_version": versions["content_version"],
        "consent_version": versions.get("consent_version"),
        "participant_code": study.get("participant_code"),
        "demographics": dict(study.get("demographics") or {}),
        "seed": seed_text,
        "plays": [dict(play) for play in plays],
        "scores": dict(scores) if scores else None,
        "counters": {
            "cards_by_family": {family: families.get(family, 0) for family in FAMILIES},
            "concepts_viewed": sorted(set(concepts_viewed)),
        },
        "pre": study.get("pre"),
        "post": study.get("post"),
        "usability": dict(study.get("usability") or {}),
    }


def csv_columns(items: Sequence[QuizItem], pre_form: str, post_form: str,
                demographic_ids: Sequence[str], usability_ids: Sequence[str]) -> list[str]:
    """Column names in their fixed order."""
    columns = ["schema_version", "engine_version", "content_version", "consent_version",
               "participant_code"]
    columns += [f"demo_{key}" for key in demographic_ids]
    columns += ["seed", "turns_played", "cards_played", "health_score", "ripple_score",
                "ripple_size"]
    columns += [f"cards_{family}" for family in FAMILIES]
    columns += ["concepts_viewed_count", "concepts_viewed"]
    for prefix, form in (("pre", pre_form), ("post", post_form)):
        columns += [f"{prefix}_form", f"{prefix}_correct", f"{prefix}_total", f"{prefix}_answered"]
        columns += [f"{prefix}_{item.id}" for item in form_items(items, form)]
    columns += [f"usability_{key}" for key in usability_ids]
    return columns


def _cell(value: Any) -> str:
    """CSV text for one value: empty for missing, 1/0 for booleans."""
    if value is None:
        return ""
    if isinstance(value, bool):
        return "1" if value else "0"
    return str(value)


def export_row(export: Mapping[str, Any], columns: Sequence[str]) -> dict[str, str]:
    """Flatten an export dict into one CSV row."""
    scores = export.get("scores") or {}
    counters = export["counters"]
    row: dict[str, Any] = {key: export.get(key) for key in
                           ("schema_version", "engine_version", "content_version",
                            "consent_version", "participant_code", "seed")}
    for key, value in export["demographics"].items():
        row[f"demo_{key}"] = value
    row["turns_played"] = len({play["turn"] for play in export["plays"]})
    row["cards_played"] = len(export["plays"])
    row["health_score"] = (scores.get("health") or {}).get("total")
    row["ripple_score"] = (scores.get("ripple") or {}).get("total")
    row["ripple_size"] = scores.get("ripple_size")
    for family, count in counters["cards_by_family"].items():
        row[f"cards_{family}"] = count
    row["concepts_viewed_count"] = len(counters["concepts_viewed"])
    row["concepts_viewed"] = ";".join(counters["concepts_viewed"])
    for prefix in ("pre", "post"):
        block = export.get(prefix)
        if block:
            for key in ("form", "correct", "total", "answered"):
                row[f"{prefix}_{key}"] = block[key]
            for item_id, chosen in block["answers"].items():
                row[f"{prefix}_{item_id}"] = chosen
    for key, value in export["usability"].items():
        row[f"usability_{key}"] = value
    unknown = sorted(set(row) - set(columns))
    if unknown:
        raise ValueError(f"export has values without a CSV column: {', '.join(unknown)}")
    return {column: _cell(row.get(column)) for column in columns}


def to_csv(exports: Sequence[Mapping[str, Any]], columns: Sequence[str]) -> str:
    """CSV text (header plus one row per export), comma separated, Unix newlines."""
    buffer = io.StringIO()
    writer = csv.DictWriter(buffer, fieldnames=list(columns), lineterminator="\n")
    writer.writeheader()
    for export in exports:
        writer.writerow(export_row(export, columns))
    return buffer.getvalue()
