"""Schema check for session exports (SDD 11, "Assessment": export schema test).

`validate_export(data)` returns a list of problems; empty means valid. It is
used by the tests and by the API before any export is handed to the page, so a
malformed file never reaches the researcher. Keep in step with
docs/EXPORT_FORMAT.md and bump EXPORT_SCHEMA_VERSION on any change.
"""

from __future__ import annotations

from collections.abc import Mapping
from typing import Any

from engine.actions.cards import FAMILIES
from engine.assess.export import EXPORT_SCHEMA_VERSION
from engine.assess.participant import is_valid_code

TOP_LEVEL_KEYS = ("schema_version", "engine_version", "content_version", "consent_version",
                  "participant_code", "demographics", "seed", "plays", "scores", "counters",
                  "pre", "post", "usability")
QUIZ_KEYS = ("form", "correct", "total", "answered", "answers")
LIKERT_RANGE = range(1, 6)


def _is_int(value: Any) -> bool:
    return isinstance(value, int) and not isinstance(value, bool)


def _check_quiz(name: str, block: Any, problems: list[str]) -> None:
    if block is None:
        return
    if not isinstance(block, Mapping) or sorted(block) != sorted(QUIZ_KEYS):
        problems.append(f"{name}: must have exactly the keys {', '.join(QUIZ_KEYS)}")
        return
    if block["form"] not in ("A", "B"):
        problems.append(f"{name}: form must be A or B")
    answers = block["answers"]
    if not isinstance(answers, Mapping):
        problems.append(f"{name}: answers must be an object")
        return
    if any(value is not None and not _is_int(value) for value in answers.values()):
        problems.append(f"{name}: each answer is an option index or null")
    counts = [block["correct"], block["answered"], block["total"]]
    if not all(_is_int(count) for count in counts) or not 0 <= counts[0] <= counts[2]:
        problems.append(f"{name}: correct, answered and total must be whole numbers, "
                        "correct <= total")
    elif block["total"] != len(answers) or block["answered"] != sum(
            1 for value in answers.values() if value is not None):
        problems.append(f"{name}: total and answered must match the answers")


def validate_export(data: Mapping[str, Any]) -> list[str]:
    """All problems found in one export dict."""
    problems: list[str] = []
    missing = [key for key in TOP_LEVEL_KEYS if key not in data]
    extra = sorted(set(data) - set(TOP_LEVEL_KEYS))
    if missing or extra:
        return [f"keys: missing {missing}, unexpected {extra}"]
    if data["schema_version"] != EXPORT_SCHEMA_VERSION:
        problems.append(f"schema_version must be {EXPORT_SCHEMA_VERSION}")
    code = data["participant_code"]
    if code is not None and (not isinstance(code, str) or not is_valid_code(code)):
        problems.append("participant_code is not a valid code")
    if not isinstance(data["demographics"], Mapping) or not all(
            isinstance(value, str) for value in data["demographics"].values()):
        problems.append("demographics must map ids to option text")
    plays = data["plays"]
    if not isinstance(plays, list) or not all(
            isinstance(play, Mapping) and sorted(play) == ["card_id", "target", "turn"]
            for play in plays):
        problems.append("plays must be a list of {turn, card_id, target}")
    if plays and data["seed"] is None:
        problems.append("seed is required when cards were played")
    scores = data["scores"]
    if scores is not None and (not isinstance(scores, Mapping)
                               or sorted(scores) != ["health", "ripple", "ripple_size"]):
        problems.append("scores must be null or {health, ripple, ripple_size}")
    counters = data["counters"]
    if (not isinstance(counters, Mapping) or sorted(counters) != ["cards_by_family",
                                                                   "concepts_viewed"]
            or sorted(counters["cards_by_family"]) != sorted(FAMILIES)):
        problems.append("counters must have cards_by_family (every family) and concepts_viewed")
    _check_quiz("pre", data["pre"], problems)
    _check_quiz("post", data["post"], problems)
    usability = data["usability"]
    if not isinstance(usability, Mapping) or not all(
            value is None or (_is_int(value) and value in LIKERT_RANGE)
            for value in usability.values()):
        problems.append("usability answers must be 1 to 5 or null")
    return problems
