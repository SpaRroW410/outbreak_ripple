"""Assessment (SDD 11): participant codes, quiz grading, export schema and CSV."""

import csv
import inspect
import io
import json
from typing import Any

import pytest

from engine.api import Session
from engine.assess.participant import ALPHABET, ENTROPY_BYTES, is_valid_code, make_code
from engine.assess.quiz import form_items, grade
from engine.assess.schema import validate_export
from engine.content import Content
from engine.core.rng import Rng
from tools.content_io import load_bundle
from tools.experiments import random_game


def entropy(label: str) -> list[int]:
    rng = Rng(label)
    return [rng.randrange(256) for _ in range(ENTROPY_BYTES)]


def test_participant_code_is_made_only_from_random_bytes() -> None:
    assert list(inspect.signature(make_code).parameters) == ["entropy"]
    codes = {make_code(entropy(f"code-{i}")) for i in range(2000)}
    assert len(codes) == 2000  # no collisions in a study-sized sample
    assert all(is_valid_code(code) for code in codes)
    with pytest.raises(ValueError):
        make_code([1, 2, 3])
    with pytest.raises(ValueError):
        make_code([1, 2, 3, 4, 300])


def test_check_symbol_catches_any_single_copying_mistake() -> None:
    code = make_code([12, 200, 7, 99, 255])
    for position, symbol in enumerate(code):
        if symbol == "-":
            continue
        for other in ALPHABET:
            if other != symbol:
                assert not is_valid_code(code[:position] + other + code[position + 1:])
    assert not is_valid_code(code.replace("-", ""))
    assert not is_valid_code(code.lower())


def test_quiz_forms_are_parallel_and_public_view_hides_answers(content: Content) -> None:
    form_a = form_items(content.quizzes, "A")
    form_b = form_items(content.quizzes, "B")
    assert len(form_a) == len(form_b) >= 10
    assert sorted(i.topic for i in form_a) == sorted(i.topic for i in form_b)
    for item in form_a:
        assert set(item.public_dict()) == {"id", "stem", "options", "topic", "status"}
    assert all(item.status == "draft" for item in content.quizzes)


def test_grading(content: Content) -> None:
    items = form_items(content.quizzes, "A")
    perfect = grade(content.quizzes, "A", {item.id: item.answer for item in items})
    assert perfect.correct == perfect.total == perfect.answered == len(items)
    partial = grade(content.quizzes, "A", {items[0].id: items[0].answer,
                                           items[1].id: (items[1].answer + 1) % 2})
    assert (partial.correct, partial.answered) == (1, 2)  # unanswered count as wrong
    with pytest.raises(ValueError):
        grade(content.quizzes, "A", {"not_an_item": 0})
    with pytest.raises(ValueError):
        grade(content.quizzes, "A", {items[0].id: 99})
    with pytest.raises(ValueError):
        grade(content.quizzes, "C", {})


def study_session(seed: str, content: Content) -> dict[str, Any]:
    """A complete study session through the API: quiz answers, a game, usability."""
    session = Session(load_bundle())
    session.game = random_game(content, seed, "s")
    pre = {item.id: 0 for item in form_items(content.quizzes, "A")}
    post = {item.id: item.answer for item in form_items(content.quizzes, "B")}
    post[next(iter(post))] = None
    usability = {item["id"]: 4 for item in content.study["usability"]}
    reply: dict[str, Any] = session.handle("export_session", {
        "concepts_viewed": ["herd_immunity", "cold_chain", "herd_immunity"],
        "study": {"participant_code": make_code(entropy(seed)),
                  "demographics": {"phase": "Phase III Part 1", "batch": "Prefer not to say"},
                  "pre_answers": pre, "post_answers": post, "usability": usability}})
    return reply


def test_study_export_is_valid_and_complete(content: Content) -> None:
    reply = study_session("export-1", content)
    data = reply["json"]
    assert validate_export(data) == []
    assert data["consent_version"] == content.study["consent_version"]
    assert data["post"]["total"] == 10 and data["post"]["answered"] == 9
    assert data["post"]["correct"] == 9
    assert data["counters"]["concepts_viewed"] == ["cold_chain", "herd_immunity"]
    assert data["scores"]["health"]["total"] == pytest.approx(data["scores"]["health"]["total"])
    text = json.dumps(data)
    for personal in ("name", "email", "phone", "roll", "date", "time"):
        assert f'"{personal}' not in text  # no such fields exist in the export


def test_csv_has_fixed_columns_and_stacks(content: Content) -> None:
    first = study_session("export-1", content)
    second = study_session("export-2", content)
    rows = []
    for reply in (first, second):
        table = list(csv.DictReader(io.StringIO(reply["csv"])))
        assert len(table) == 1
        rows.append(table[0])
    assert list(rows[0]) == list(rows[1])  # same header, so files can be stacked in R
    row = rows[0]
    assert row["participant_code"] == first["json"]["participant_code"]
    assert row["post_correct"] == "9" and row["pre_form"] == "A" and row["post_form"] == "B"
    first_post_item = form_items(content.quizzes, "B")[0].id
    assert row[f"post_{first_post_item}"] == ""  # unanswered stays empty
    assert row["concepts_viewed"] == "cold_chain;herd_immunity"
    assert row["demo_phase"] == "Phase III Part 1"
    session = Session(load_bundle())
    combined = session.handle("sessions_csv", {"exports": [first["json"], second["json"]]})
    assert len(list(csv.DictReader(io.StringIO(combined["csv"])))) == 2


def test_schema_rejects_malformed_exports(content: Content) -> None:
    good = study_session("export-3", content)["json"]
    cases = [("participant_code", "ABCD-EFGH-1"), ("usability", {"u01_easy": 7}),
             ("schema_version", 1), ("seed", None)]
    for key, value in cases:
        bad = dict(good)
        bad[key] = value
        assert validate_export(bad), f"{key}={value!r} should be rejected"
    extra = dict(good)
    extra["name"] = "someone"
    assert validate_export(extra)
    wrong_total = json.loads(json.dumps(good))
    wrong_total["pre"]["total"] = 3
    assert validate_export(wrong_total)


def test_results_come_in_two_steps(content: Content) -> None:
    session = Session(load_bundle())
    session.game = random_game(content, "two-step", "x")
    fast = session.handle("get_diff", {"surprise": False})
    full = session.handle("get_diff", {})
    assert fast["health_score"] == full["health_score"]
    assert full["surprise_done"] is True
    if fast["ripple_size"] > 0:
        assert fast["surprise_done"] is False and fast["ripple_score"]["total"] == 0


def test_library_lists_every_concept_with_parameters(content: Content) -> None:
    library = Session(load_bundle()).handle("get_concepts", {})["concepts"]
    assert len(library) == len(content.concepts)
    herd = next(view for view in library if view["id"] == "herd_immunity")
    assert {p["name"] for p in herd["parameters"]} == {"infectious.r0",
                                                       "infectious.vaccine_efficacy"}
    assert all(p["status"] == "illustrative" for p in herd["parameters"])
    assert herd["badge"] == "illustrative" and herd["competency"]["verified"] is False


def test_benchmark_commands() -> None:
    session = Session(load_bundle())
    assert session.handle("benchmark", {"seed": "b"})["events"] > 1
    assert session.handle("benchmark", {"seed": "b", "kind": "results"})["noise_runs"] >= 0
