"""API handlers for the learning assessment (SDD 8): quizzes, participant codes, export.

Used by `engine/api.py`. Answers are graded here, and every export is checked
against the schema in `engine/assess/schema.py` before it is returned.
"""

from __future__ import annotations

from collections.abc import Mapping
from typing import Any

import engine
from engine.assess.export import build_export, csv_columns, quiz_block, to_csv
from engine.assess.participant import is_valid_code, make_code
from engine.assess.quiz import form_items, grade
from engine.assess.schema import validate_export
from engine.content import Content
from engine.game import Game
from engine.results import Results


def get_quiz(content: Content, form: str) -> dict[str, Any]:
    """Items of one form without answers or rationales."""
    return {"form": form, "items": [item.public_dict()
                                    for item in form_items(content.quizzes, form)]}


def grade_quiz(content: Content, form: str, answers: Mapping[str, Any]) -> dict[str, Any]:
    """Score with the answer key and rationales (shown only after the post-test)."""
    return grade(content.quizzes, form, _answers(answers)).to_dict()


def new_participant_code(entropy: list[int]) -> dict[str, str]:
    """A participant code from random bytes supplied by the page."""
    return {"code": make_code([int(byte) for byte in entropy])}


def _answers(raw: Mapping[str, Any] | None) -> dict[str, int | None]:
    """Answers from JSON: option index or null per item id."""
    if raw is None:
        return {}
    return {str(key): None if value is None else int(value) for key, value in raw.items()}


def _likert(raw: Mapping[str, Any] | None) -> dict[str, int | None]:
    return {str(key): None if value is None else int(value)
            for key, value in sorted((raw or {}).items())}


def columns(content: Content) -> list[str]:
    """CSV columns for this content version."""
    study = content.study
    return csv_columns(content.quizzes, study["pre_form"], study["post_form"],
                       [field["id"] for field in study["demographics"]],
                       [item["id"] for item in study["usability"]])


def export_session(content: Content, game: Game | None, results: Results | None,
                   args: Mapping[str, Any]) -> dict[str, Any]:
    """Build, check and format the export. Returns {json, csv}."""
    study_args = args.get("study") or {}
    study: dict[str, Any] = {"demographics": dict(study_args.get("demographics") or {}),
                             "usability": _likert(study_args.get("usability"))}
    code = study_args.get("participant_code")
    if code is not None and not is_valid_code(str(code)):
        raise ValueError("participant code is not valid")
    study["participant_code"] = code
    for which in ("pre", "post"):
        answers = study_args.get(f"{which}_answers")
        form = content.study[f"{which}_form"]
        score = None if answers is None else grade(content.quizzes, form, _answers(answers))
        study[which] = quiz_block(score, _answers(answers))
    scores = None
    if results is not None:
        scores = {"health": results.health.to_dict(), "ripple": results.ripple.to_dict(),
                  "ripple_size": results.diff.ripple_size}
    plays = [] if game is None else [{"turn": p.turn, "card_id": p.card_id, "target": p.target}
                                     for p in game.plays]
    versions = {"engine_version": engine.__version__, "content_version": content.version,
                "consent_version": content.study["consent_version"] if code else None}
    families = {card.id: card.family for card in content.cards.values()}
    data = build_export(versions, None if game is None else game.seed_text, plays, families,
                        scores, [str(c) for c in args.get("concepts_viewed", [])], study)
    problems = validate_export(data)
    if problems:
        raise ValueError("export failed its schema check: " + "; ".join(problems))
    return {"json": data, "csv": to_csv([data], columns(content))}


def sessions_csv(content: Content, exports: list[Mapping[str, Any]]) -> dict[str, str]:
    """One CSV for several stored exports (for a shared device)."""
    for index, data in enumerate(exports):
        problems = validate_export(data)
        if problems:
            raise ValueError(f"stored session {index + 1} is not valid: " + "; ".join(problems))
    return {"csv": to_csv(exports, columns(content))}
