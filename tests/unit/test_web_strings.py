"""Every literal string key used by the web UI exists in content/i18n/en.json."""

import re
from pathlib import Path

from tools.content_io import load_bundle

WEB_JS = Path(__file__).resolve().parent.parent.parent / "web" / "js"
LITERAL_KEY = re.compile(r"""\bt\(\s*"([a-z_]+\.[a-zA-Z0-9_.]+)\"""")


def test_literal_ui_keys_have_english_text() -> None:
    strings = load_bundle()["i18n"]["en"]
    used: set[str] = set()
    for path in sorted(WEB_JS.glob("*.js")):
        used |= set(LITERAL_KEY.findall(path.read_text(encoding="utf-8")))
    assert len(used) > 50
    assert sorted(key for key in used if key not in strings) == []


def test_dynamic_ui_keys_have_english_text() -> None:
    strings = load_bundle()["i18n"]["en"]
    dynamic = [f"nav.{screen}" for screen in ("briefing", "turn", "feed", "results", "home",
                                              "library", "settings")]
    dynamic += [f"settings.theme_{value}" for value in ("system", "light", "dark")]
    dynamic += ["settings.theme", "settings.textScale", "quiz.pre_heading", "quiz.post_heading",
                "quiz.pre_intro", "quiz.post_intro", "results.badge.illustrative",
                "results.badge.reviewed"]
    families = ("surveillance", "immunisation", "communication", "staffing", "investigation",
                "meddle")
    dynamic += [f"turn.family.{family}" for family in families]
    assert sorted(key for key in dynamic if key not in strings) == []
