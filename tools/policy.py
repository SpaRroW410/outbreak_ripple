"""A simple "sensible player" for balance measurements (not used by the game).

It sees only what a player sees (the API's state view: reported cases, coverage, trust,
rumours, stock, cold chain, workload) and follows plain public-health rules of thumb:
respond where cases are reported, fix broken cold chains, restock empty blocks, vaccinate
where coverage is lowest, talk where rumours are high. It never plays meddle cards. Its
scores, compared with random play, show whether the game rewards sensible decisions.
"""

from __future__ import annotations

from collections.abc import Mapping
from typing import Any

from engine.actions.cards import Card
from engine.api_views import state_view
from engine.content import Content
from engine.game import Game

Village = Mapping[str, Any]
Block = Mapping[str, Any]
Choice = tuple[float, str]  # (priority, target); priority 0 means "do not play"


def _villages(view: Mapping[str, Any]) -> list[Village]:
    return [village for block in view["district"]["blocks"] for village in block["villages"]]


def _hot(village: Village) -> float:
    """How urgent a village's outbreak looks from reported numbers."""
    return 3.0 * float(village["reported_week"]) + (10.0 if village["outbreak"] else 0.0)


def _block_mean(block: Block, key: str) -> float:
    return sum(float(v[key]) for v in block["villages"]) / len(block["villages"])


def village_choice(card: Card, view: Mapping[str, Any]) -> Choice:
    """Priority and target for a village card."""
    villages = _villages(view)
    hottest = max(villages, key=lambda v: (_hot(v), v["id"]))
    if card.id in ("contact_tracing", "outbreak_investigation", "rapid_response_team",
                   "school_closure"):
        return (_hot(hottest), hottest["id"])
    if card.id == "active_case_search":
        return (0.5 * _hot(hottest), hottest["id"])
    if card.id == "outreach_session":
        stocked = {b["id"] for b in view["district"]["blocks"] if int(b["vaccine_stock"]) > 150}
        options = [v for v in villages if v["id"][:3] in stocked]
        if not options:
            return (0.0, "")
        lowest = min(options, key=lambda v: (float(v["coverage"]), v["id"]))
        return (10.0 * (0.9 - float(lowest["coverage"])), lowest["id"])
    if card.id in ("community_meeting", "engage_local_leaders"):
        noisy = max(villages, key=lambda v: (float(v["rumour"]) - float(v["trust"]), v["id"]))
        return (10.0 * float(noisy["rumour"]) + 4.0 * (0.6 - float(noisy["trust"])), noisy["id"])
    return (0.0, "")


def block_choice(card: Card, view: Mapping[str, Any]) -> Choice:
    """Priority and target for a block card."""
    blocks = list(view["district"]["blocks"])
    if card.id == "cold_chain_maintenance":
        broken = [b for b in blocks if not b["cold_chain_ok"]]
        return (20.0, broken[0]["id"]) if broken else (0.0, "")
    if card.id == "emergency_vaccine_indent":
        empty = min(blocks, key=lambda b: (int(b["vaccine_stock"]), b["id"]))
        return (15.0 if int(empty["vaccine_stock"]) < 100 else 0.0, empty["id"])
    if card.id == "mop_up_campaign":
        stocked = [b for b in blocks if int(b["vaccine_stock"]) > 400]
        if not stocked:
            return (0.0, "")
        low = min(stocked, key=lambda b: (_block_mean(b, "coverage"), b["id"]))
        return (20.0 * (0.9 - _block_mean(low, "coverage")), low["id"])
    if card.id in ("hire_contract_staff", "asha_incentive", "sentinel_reporting"):
        busy = max(blocks, key=lambda b: (sum(_hot(v) for v in b["villages"]), b["id"]))
        bonus = 10.0 if busy["overloaded"] else 0.0
        return (0.3 * sum(_hot(v) for v in busy["villages"]) + bonus, busy["id"])
    if card.id == "iec_campaign":
        noisy = max(blocks, key=lambda b: (_block_mean(b, "rumour"), b["id"]))
        return (15.0 * _block_mean(noisy, "rumour"), noisy["id"])
    return (0.0, "")


def choose(game: Game) -> list[tuple[str, str]]:
    """This turn's cards: highest priority first, within budget, points and card limit."""
    view = state_view(game, [])
    rules = game.content.theme["turn"]
    ranked: list[tuple[float, str, str, Card]] = []
    for card in game.hand():
        if card.family == "meddle":
            continue
        priority, target = (village_choice(card, view) if card.target_kind == "village"
                            else block_choice(card, view))
        if priority > 0:
            ranked.append((priority / (1 + card.budget_cost), card.id, target, card))
    ranked.sort(key=lambda row: (-row[0], row[1]))
    budget, points = game.budget, int(rules["action_points"])
    choices: list[tuple[str, str]] = []
    for _, card_id, target, card in ranked:
        if len(choices) == int(rules["max_cards"]):
            break
        if card.budget_cost <= budget and card.action_points <= points:
            choices.append((card_id, target))
            budget -= card.budget_cost
            points -= card.action_points
    return choices


def sensible_game(content: Content, seed_text: str) -> Game:
    """Play a whole game with the sensible policy."""
    game = Game(content, seed_text)
    while not game.finished:
        game.play_turn(choose(game))
    return game
