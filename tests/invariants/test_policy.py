"""Skill matters: a sensible player beats random play (balance, SDD 7 and 11).

The sensible policy (tools/policy.py) follows plain public-health rules of thumb and sees
only what a player sees. If a change to cards or models makes sensible play no better than
random play, the game would stop teaching anything, so this is a standing check.
"""

from typing import Any

from engine.results import compute_results
from engine.runner import run
from tests.conftest import write_report
from tools.experiments import load_content, pmap, random_game
from tools.policy import sensible_game

SEEDS = 200


def score_pair(seed_text: str) -> dict[str, Any]:
    """Sensible and random play on one seed, scored against the shared baseline."""
    content = load_content()
    baseline = run(content, seed_text, [])
    sensible = compute_results(content, sensible_game(content, seed_text).sim.result(),
                               baseline, False)
    random = compute_results(content, random_game(content, seed_text, "p1").sim.result(),
                             baseline, False)
    return {"sensible": sensible.health.total, "random": random.health.total,
            "sensible_deaths_averted": sensible.diff.deaths_averted,
            "random_deaths_averted": random.diff.deaths_averted,
            "sensible_cases_averted": sensible.diff.cases_averted,
            "random_cases_averted": random.diff.cases_averted}


def quantiles(values: list[float]) -> dict[str, float]:
    ordered = sorted(values)
    n = len(ordered)
    return {"p10": ordered[n // 10], "p50": ordered[n // 2], "p90": ordered[9 * n // 10],
            "mean": round(sum(ordered) / n, 2)}


def test_sensible_play_beats_random_play() -> None:
    rows = pmap(score_pair, [f"policy-{i}" for i in range(SEEDS)])
    wins = sum(1 for row in rows if row["sensible"] > row["random"]) / SEEDS
    report = {"seeds": SEEDS, "sensible_beats_random_share": round(wins, 3)}
    for key in rows[0]:
        report[key] = quantiles([float(row[key]) for row in rows])
    write_report("policy", report)
    assert wins >= 0.8
    assert report["sensible"]["p50"] >= 5 * max(1.0, report["random"]["p50"])
