// First-load measurement (SDD 11: "initial load under 10 seconds on 4G with caching
// afterwards"). Not part of `make check` (it takes a few minutes): run `make firstload`.
//
// Chromium's own throttling does not reach the web worker that downloads Pyodide, so the
// throttling happens in a small proxy in front of tools/serve.py: every response waits one
// round-trip time, then its bytes share one link of the given speed. The link profiles below
// are this project's assumptions for "4G", not measured networks. Each profile is run with
// and without gzip, because whether a host compresses .wasm files varies (GitHub Pages
// behaviour was not checked). Results go to reports/firstload.json.

import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import http from "node:http";
import path from "node:path";
import zlib from "node:zlib";
import { chromium, ROOT } from "./helpers.mjs";

const PROFILES = [
  { name: "4G (assumed 9 Mbit/s, 60 ms round trip)", mbps: 9, rttMs: 60 },
  { name: "slow 4G (assumed 1.6 Mbit/s, 150 ms round trip)", mbps: 1.6, rttMs: 150 },
];
const SERVER_PORT = 8771;
const PROXY_PORT = 8772;
const BUDGET_MS = 10000;
const NOT_COMPRESSED = [".zip", ".png"];

// Conditional requests pass through, so the browser's HTTP cache works as with a real host.
const CONDITIONAL = ["if-modified-since", "if-none-match"];

function fetchOrigin(request) {
  const headers = {};
  for (const name of CONDITIONAL) {
    if (request.headers[name]) headers[name] = request.headers[name];
  }
  return new Promise((resolve, reject) => {
    http.get(`http://127.0.0.1:${SERVER_PORT}${request.url}`, { headers }, (response) => {
      const chunks = [];
      response.on("data", (chunk) => chunks.push(chunk));
      response.on("end", () => resolve({ status: response.statusCode,
        headers: response.headers, body: Buffer.concat(chunks) }));
    }).on("error", reject);
  });
}

/** A proxy whose responses share one link of `mbps`, each delayed by `rttMs`. */
function startProxy(profile, gzip) {
  let linkFreeAt = 0;
  const stats = { bytes: 0 };
  const server = http.createServer(async (request, response) => {
    await new Promise((resolve) => setTimeout(resolve, profile.rttMs));
    const origin = await fetchOrigin(request);
    let body = origin.body;
    const headers = { "cache-control": "no-cache" };
    for (const name of ["content-type", "last-modified", "etag"]) {
      if (origin.headers[name]) headers[name] = origin.headers[name];
    }
    if (body.length > 0 && gzip && !NOT_COMPRESSED.some((end) => request.url.split("?")[0].endsWith(end))) {
      body = zlib.gzipSync(body);
      headers["content-encoding"] = "gzip";
    }
    headers["content-length"] = String(body.length);
    stats.bytes += body.length;
    response.writeHead(origin.status, headers);
    const bytesPerMs = (profile.mbps * 1e6) / 8 / 1000;
    for (let offset = 0; offset < body.length; offset += 16384) {
      const chunk = body.subarray(offset, offset + 16384);
      const start = Math.max(Date.now(), linkFreeAt);
      linkFreeAt = start + chunk.length / bytesPerMs;
      await new Promise((resolve) => setTimeout(resolve, linkFreeAt - Date.now()));
      response.write(chunk);
    }
    response.end();
  });
  return new Promise((resolve) => server.listen(PROXY_PORT, "127.0.0.1",
    () => resolve({ server, stats })));
}

/** Time to the home screen and to a ready engine, first visit then cached visit. */
async function measure(browser, profile, gzip) {
  const { server, stats } = await startProxy(profile, gzip);
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  const url = `http://127.0.0.1:${PROXY_PORT}/index.html`;
  const visit = async () => {
    const began = Date.now();
    await page.goto(url);
    await page.waitForSelector("#start", { timeout: 300000 });
    const home = Date.now() - began;
    await page.evaluate(() => window.outbreakRipple.call("get_concepts"));
    return { home_ms: home, engine_ready_ms: Date.now() - began };
  };
  const first = await visit();
  const firstBytes = stats.bytes;
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null, null,
    { timeout: 300000 });
  stats.bytes = 0;
  const cached = await visit();
  await context.close();
  server.close();
  return { profile: profile.name, gzip, downloaded_mb: +(firstBytes / 1e6).toFixed(2),
    first_visit: first, cached_visit: { ...cached, downloaded_bytes: stats.bytes },
    first_visit_within_budget: first.engine_ready_ms <= BUDGET_MS };
}

const origin = spawn("python3", ["-m", "tools.serve", String(SERVER_PORT)], { cwd: ROOT });
await new Promise((resolve) => origin.stdout.once("data", resolve));
const browser = await chromium.launch();
const results = [];
try {
  for (const profile of PROFILES) {
    for (const gzip of [true, false]) results.push(await measure(browser, profile, gzip));
  }
} finally {
  await browser.close();
  origin.kill();
}
const report = { budget_ms: BUDGET_MS, note: "engine_ready = the worker answered its first "
  + "command (Pyodide, engine and content loaded). Desktop CPU; on a phone Pyodide start-up "
  + "adds CPU time on top of the download.", results };
mkdirSync(path.join(ROOT, "reports"), { recursive: true });
writeFileSync(path.join(ROOT, "reports/firstload.json"), `${JSON.stringify(report, null, 2)}\n`);
console.log(JSON.stringify(report, null, 2));
