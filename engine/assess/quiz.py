"""Quiz bank: parse items, give out a form without answers, and grade answers (SDD 8).

Contract: pure functions over content. The pre-test uses form A and the
post-test form B (set in content/study/study.json). Items are graded here, in
the engine, so the web page never needs the answer key until a quiz is over.
"""

from __future__ import annotations

from collections.abc import Mapping, Sequence
from dataclasses import dataclass
from typing import Any

FORMS = ("A", "B")


@dataclass(frozen=True)
class QuizItem:
    """One multiple-choice item."""

    id: str
    form: str
    topic: str
    stem: str
    options: tuple[str, ...]
    answer: int  # index into options
    rationale: str
    competency: str
    difficulty: str
    status: str  # "draft" until the owner reviews it

    def public_dict(self) -> dict[str, object]:
        """What the page may show while the quiz is open: no answer, no rationale."""
        return {"id": self.id, "stem": self.stem, "options": list(self.options),
                "topic": self.topic, "status": self.status}


@dataclass(frozen=True)
class QuizScore:
    """Result of grading one form."""

    form: str
    correct: int
    total: int
    answered: int
    items: tuple[dict[str, object], ...]  # id, chosen, answer, correct, rationale

    def to_dict(self) -> dict[str, object]:
        """Plain-dict form."""
        return {"form": self.form, "correct": self.correct, "total": self.total,
                "answered": self.answered, "items": [dict(item) for item in self.items]}


def parse_item(raw: Mapping[str, Any]) -> QuizItem:
    """Build a QuizItem from JSON (validated by tools/validate_content.py)."""
    return QuizItem(raw["id"], raw["form"], raw["topic"], raw["stem"], tuple(raw["options"]),
                    int(raw["answer"]), raw["rationale"], raw["competency"], raw["difficulty"],
                    raw["status"])


def form_items(items: Sequence[QuizItem], form: str) -> list[QuizItem]:
    """Items of one form in a fixed order (sorted by id)."""
    if form not in FORMS:
        raise ValueError(f"unknown quiz form {form!r}")
    return sorted((item for item in items if item.form == form), key=lambda item: item.id)


def grade(items: Sequence[QuizItem], form: str, answers: Mapping[str, int | None]) -> QuizScore:
    """Grade answers ({item id: option index or None}) for one form.

    Unanswered items count as wrong. Answers for items not in the form are an error.
    """
    chosen_items = form_items(items, form)
    known = {item.id for item in chosen_items}
    unknown = sorted(set(answers) - known)
    if unknown:
        raise ValueError(f"answers for items not in form {form}: {', '.join(unknown)}")
    rows: list[dict[str, object]] = []
    for item in chosen_items:
        chosen = answers.get(item.id)
        if chosen is not None and not 0 <= chosen < len(item.options):
            raise ValueError(f"answer for {item.id} is not one of its options")
        rows.append({"id": item.id, "chosen": chosen, "answer": item.answer,
                     "correct": chosen == item.answer, "rationale": item.rationale})
    correct = sum(1 for row in rows if row["correct"])
    answered = sum(1 for row in rows if row["chosen"] is not None)
    return QuizScore(form, correct, len(rows), answered, tuple(rows))
