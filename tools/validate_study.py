"""Validation of the assessment content: quiz items and the study setup (SDD 8).

Called from tools/validate_content.py. Checks that the two quiz forms are
parallel (one item per topic in each form), that agent-written items stay
"draft", and that the study file has everything the study screens need.
"""

from __future__ import annotations

from collections import Counter
from collections.abc import Mapping
from typing import Any

DIFFICULTIES = ("remember", "understand", "apply", "analyse", "evaluate")
LIKERT_POINTS = 5  # engine/assess/schema.py accepts answers 1 to 5


def _ids_unique(ids: list[str], label: str, problems: list[str]) -> None:
    for item_id, count in sorted(Counter(ids).items()):
        if count > 1 or not item_id:
            problems.append(f"{label}: missing or duplicate id {item_id!r}")


def check_quizzes(bundle: Mapping[str, Any], competencies: set[str],
                  problems: list[str]) -> None:
    """Quiz items: fields, answer index, competency, parallel forms A and B."""
    topics: dict[str, Counter[str]] = {"A": Counter(), "B": Counter()}
    for item in bundle["quizzes"]:
        label = f"quiz {item.get('id')}"
        fields = ("id", "form", "topic", "stem", "options", "answer", "rationale",
                  "competency", "difficulty", "status")
        missing = [name for name in fields if name not in item]
        if missing:
            problems.append(f"{label}: missing fields {missing}")
            continue
        options = item["options"]
        if (not isinstance(options, list) or len(options) < 2
                or not all(isinstance(o, str) and o.strip() for o in options)
                or len(set(options)) != len(options)):
            problems.append(f"{label}: needs at least two different, non-empty options")
            continue
        answer = item["answer"]
        if not isinstance(answer, int) or isinstance(answer, bool) or not (
                0 <= answer < len(options)):
            problems.append(f"{label}: answer must be the index of an option")
        if item["form"] not in topics:
            problems.append(f"{label}: form must be A or B")
        else:
            topics[item["form"]][item["topic"]] += 1
        if item["status"] not in ("draft", "reviewed"):
            problems.append(f"{label}: status must be draft or reviewed")
        if item["difficulty"] not in DIFFICULTIES:
            problems.append(f"{label}: difficulty must be one of {DIFFICULTIES}")
        if item["competency"] not in competencies:
            problems.append(f"{label}: unknown competency {item['competency']!r}")
        for name in ("stem", "rationale", "topic"):
            if not isinstance(item[name], str) or not item[name].strip():
                problems.append(f"{label}: {name} must be non-empty text")
    _ids_unique([str(item.get("id", "")) for item in bundle["quizzes"]], "quizzes", problems)
    if topics["A"] != topics["B"] or any(count != 1 for c in topics.values()
                                         for count in c.values()):
        problems.append("quizzes: forms A and B must be parallel (each topic once in each form)")


def check_study(bundle: Mapping[str, Any], problems: list[str]) -> None:
    """The study setup in content/study/study.json."""
    study = bundle["study"]
    text_fields = ("consent_version", "consent_status", "consent_title", "agree_label",
                   "usability_status")
    for name in text_fields:
        if not isinstance(study.get(name), str) or not study[name].strip():
            problems.append(f"study: {name} must be non-empty text")
    paragraphs = study.get("consent_paragraphs")
    if not isinstance(paragraphs, list) or not paragraphs:
        problems.append("study: consent_paragraphs must be a non-empty list")
    forms = {item.get("form") for item in bundle["quizzes"]}
    if study.get("pre_form") not in forms or study.get("post_form") not in forms:
        problems.append("study: pre_form and post_form must name quiz forms that have items")
    if study.get("pre_form") == study.get("post_form"):
        problems.append("study: pre_form and post_form must differ (parallel forms)")
    for field in study.get("demographics", []):
        options = field.get("options", [])
        if not field.get("id") or not field.get("label") or len(options) < 2 or len(
                set(options)) != len(options):
            problems.append(f"study demographics {field.get('id')!r}: needs id, label and "
                            "at least two different options")
    _ids_unique([str(f.get("id", "")) for f in study.get("demographics", [])],
                "study demographics", problems)
    if len(study.get("likert_labels", [])) != LIKERT_POINTS:
        problems.append(f"study: likert_labels must have {LIKERT_POINTS} entries")
    usability = study.get("usability", [])
    if not usability or not all(item.get("id") and item.get("text") for item in usability):
        problems.append("study: usability items need id and text")
    _ids_unique([str(item.get("id", "")) for item in usability], "study usability", problems)
