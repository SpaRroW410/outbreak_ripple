# Performance: how it is measured, and how to measure on a phone

SDD section 11 asks for one full 52-tick run under 2 seconds in the Pyodide build on a
mid-range phone, and an initial load under 10 seconds on 4G with caching afterwards.

## What `make check` measures (automatically)

`tests/ui/smoke.mjs` times the engine inside the Pyodide web worker in headless desktop
Chromium and writes `reports/performance.json` (summarised in `docs/QUALITY_REPORT.md`):

- one 52-tick run without actions (median of 5);
- the full results computation, including the "surprise" noise runs (median of 3);
- the two steps of the results screen as the player sees them.

These are **desktop numbers, not phone numbers**. Chromium's CPU throttling (DevTools
"4x slowdown") does not reach dedicated web workers, where the engine runs, so it cannot
fake a slower phone. This was checked: throttling the page or the worker target left the
run time unchanged (see ADR-016).

## Measuring on a real phone (manual, about 5 minutes)

1. Open the app on the phone:
   - from GitHub Pages, once the owner has turned Pages on (see below), or
   - on the same Wi-Fi as a computer: `python -m tools.build_web` then
     `python -m tools.serve 8000 --lan`, and open `http://<computer's IP address>:8000/`
     on the phone. (The offline cache does not install over plain http; that is expected.)
2. Wait for the home screen, then open **Settings > Performance check** and tap **Run**.
3. Note the two numbers it shows, the phone model and the browser line. They are only
   shown on screen; nothing is sent anywhere.
4. Record them in `docs/CHECKLIST.md` (Phase 4, performance) with the date and phone model.

What the numbers mean:
- **One 52-week run**: compare with the 2,000 ms budget.
- **Full results screen work**: the slowest thing the game does (baseline run plus
  `surprise_noise_runs` extra runs). Only the ripple score waits for it; the rest of the
  results screen appears after one run.

If the full results work is too slow on the target phones (say over 10 seconds), lower
`scoring.surprise_noise_runs` in `content/themes/default.json` (each run removed saves
about one "52-week run"). 0 turns the surprise factor off (ripple score then shows 0).

## First load on 4G (`make firstload`, not part of `make check`)

`tests/ui/firstload.mjs` loads the built app through a throttling proxy, because Chromium's
own network and CPU throttling does not reach the web worker that downloads Pyodide. Each
response waits one round trip, then all responses share one link. The two link profiles are
this project's assumptions, not measured networks: "4G" 9 Mbit/s with 60 ms round trip, and
"slow 4G" 1.6 Mbit/s with 150 ms. Each runs with and without gzip, because it was not
checked whether GitHub Pages compresses `.wasm` files. "Engine ready" means Pyodide, the
engine and the content are loaded. Desktop CPU, so a phone adds Pyodide start-up time.

Measured 2026-12-24 (budget 10 s):

| Link | gzip | Downloaded | Engine ready, first visit | Repeat visit |
|---|---|---|---|---|
| 4G | yes | 6.5 MB | 9.9 s | 2.8 s, 0 bytes downloaded |
| 4G | no | 13.7 MB | 15.9 s | 2.8 s, 0 bytes |
| slow 4G | yes | 6.5 MB | 36.6 s | 2.6 s, 0 bytes |
| slow 4G | no | 13.7 MB | 72.4 s | 2.5 s, 0 bytes |

The home screen itself appears within 0.5 to 1.8 s; the engine keeps loading behind it.
Before ADR-023 the first visit downloaded everything twice (27.5 MB without gzip), because
the service worker fetched all files again while the page was still loading them.

What would make the first load smaller (not done; each needs a decision): check that the
host serves `.wasm` gzipped or Brotli-compressed; remove unused modules from Pyodide's
`python_stdlib.zip` (2.5 MB, already compressed); show the home screen and briefing text
while the engine loads (already the case) and tell students to open the app once on Wi-Fi
before a session.

## Publishing on GitHub Pages (owner, one time)

1. Repository Settings > Pages > Build and deployment > Source: **GitHub Actions**.
2. Merge to `main` (or run the **pages** workflow by hand from the Actions tab).
3. The site appears at `https://<owner>.github.io/<repository>/`. It is public, even if the
   repository is private (and Pages on a private repository needs a paid plan).
