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

## First load on 4G

Not measured yet. The download is about 14 MB (mostly Pyodide); after the first visit the
service worker keeps everything on the device. To measure: Chrome DevTools > Network >
throttling "Fast 4G" with "Disable cache" and the service worker bypassed
(Application > Service workers > Bypass for network), then reload and read the time until
the home screen shows. Then reload again without bypass to see the cached load.

## Publishing on GitHub Pages (owner, one time)

1. Repository Settings > Pages > Build and deployment > Source: **GitHub Actions**.
2. Merge to `main` (or run the **pages** workflow by hand from the Actions tab).
3. The site appears at `https://<owner>.github.io/<repository>/`. It is public, even if the
   repository is private (and Pages on a private repository needs a paid plan).
