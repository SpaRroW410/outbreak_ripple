"""The JSON API between the UI and the engine (documented in docs/API.md).

One `Session` object lives in the web worker. `handle_json` takes a request
`{"cmd": ..., "args": {...}}` and returns `{"ok": true, "result": ...}` or
`{"ok": false, "error": "..."}`. This is the only coupling point with `web/`.
"""

from __future__ import annotations

import json
from collections.abc import Mapping
from typing import Any

from engine import api_study
from engine.api_views import chain_view, library_view, results_view, state_view
from engine.content import Content, parse_content
from engine.game import Game, InvalidPlayError
from engine.results import Results, compute_results
from engine.runner import Play, run

BENCHMARK_PLAYS = (Play(0, "press_note", "D"), Play(1, "mop_up_campaign", "B01"),
                   Play(2, "contact_tracing", "B01V01"), Play(3, "redirect_stock", "B02"))


class Session:
    """Holds the content and the game in progress."""

    def __init__(self, bundle: Mapping[str, Any]) -> None:
        self.content: Content = parse_content(bundle)
        self.game: Game | None = None
        self.results: Results | None = None

    def handle_json(self, request_json: str) -> str:
        """Entry point used by the web worker."""
        try:
            request = json.loads(request_json)
            result = self.handle(str(request["cmd"]), request.get("args", {}))
            return json.dumps({"ok": True, "result": result})
        except (InvalidPlayError, KeyError, ValueError, TypeError) as error:
            return json.dumps({"ok": False, "error": str(error)})

    def handle(self, cmd: str, args: Mapping[str, Any]) -> Any:
        """Dispatch one command."""
        content = self.content
        if cmd == "new_game":
            self.game = Game(content, str(args["seed"]))
            self.results = None
            return state_view(self.game, [])
        if cmd == "get_quiz":
            return api_study.get_quiz(content, str(args["form"]))
        if cmd == "grade_quiz":
            return api_study.grade_quiz(content, str(args["form"]), args["answers"])
        if cmd == "new_participant_code":
            return api_study.new_participant_code(list(args["entropy"]))
        if cmd == "get_concepts":
            return library_view(content)
        if cmd == "export_session":
            finished = self.game is not None and self.game.finished
            results = self._results(True) if finished else None
            return api_study.export_session(content, self.game, results, args)
        if cmd == "sessions_csv":
            return api_study.sessions_csv(content, list(args["exports"]))
        if cmd == "benchmark":
            return self._benchmark(str(args["seed"]), str(args.get("kind", "run")))
        game = self._game()
        if cmd == "get_state":
            return state_view(game, [])
        if cmd == "play_turn":
            choices = [(str(play["card_id"]), str(play["target"])) for play in args["plays"]]
            feed = game.play_turn(choices)
            return state_view(game, feed)
        if cmd == "get_chain":
            return chain_view(game, int(args["event_id"]))
        if cmd == "get_diff":
            results = self._results(bool(args.get("surprise", True)))
            return results_view(content, game, results)
        raise ValueError(f"unknown command: {cmd}")

    def _game(self) -> Game:
        if self.game is None:
            raise ValueError("no game in progress; call new_game first")
        return self.game

    def _results(self, with_surprise: bool) -> Results:
        """Results of the finished game; the slow surprise part only when asked for."""
        game = self._game()
        if not game.finished:
            raise ValueError("results are available after the last turn")
        cached = self.results
        if cached is None or (with_surprise and not cached.surprise_done):
            baseline = None if cached is None else cached.baseline
            self.results = compute_results(self.content, game.sim.result(), baseline,
                                           with_surprise)
            return self.results
        return cached

    def _benchmark(self, seed: str, kind: str) -> dict[str, Any]:
        """Timing helpers for the performance check (Settings) and the UI test.

        kind "run": one 52-tick run without actions. kind "results": a short
        scripted game scored against its baseline, with surprise (the slowest
        thing the results screen does).
        """
        if kind == "run":
            result = run(self.content, seed, [])
            return {"events": len(result.log), "digest": result.log.digest()}
        if kind == "results":
            player = run(self.content, seed, list(BENCHMARK_PLAYS))
            scored = compute_results(self.content, player)
            return {"ripple_size": scored.diff.ripple_size,
                    "noise_runs": int(self.content.theme["scoring"]["surprise_noise_runs"])}
        raise ValueError(f"unknown benchmark kind: {kind}")
