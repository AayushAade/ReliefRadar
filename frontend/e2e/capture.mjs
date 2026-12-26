// Makes the pictures the site uses, from the running product. Needs the API on :8000 and the site on BASE.
//   node e2e/capture.mjs
import { mkdirSync, writeFileSync } from "node:fs";
import { chromium } from "playwright-core";

const BASE = process.env.BASE ?? "http://localhost:5173";
const out = new URL("../public/", import.meta.url).pathname;
mkdirSync(`${out}img`, { recursive: true });

const post = (path, body) => fetch(`${BASE}${path}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }).then((r) => r.json());
const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--use-angle=metal", "--enable-gpu"] });

// Chrome encodes the picture itself, so no image tools are needed.
async function shoot(page, file, format, quality) {
  const session = await page.context().newCDPSession(page);
  const { width, height } = page.viewportSize();
  const scale = await page.evaluate(() => devicePixelRatio);
  const { data } = await session.send("Page.captureScreenshot", { format, quality, clip: { x: 0, y: 0, width, height, scale } });
  writeFileSync(`${out}${file}`, Buffer.from(data, "base64"));
}

try {
  const board = await post("/api/workspaces", { dataset: "test" });
  await post(`/api/workspaces/${board.id}/replay`, { action: "finish" });

  const dashboard = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
  await dashboard.addInitScript((id) => localStorage.setItem("reliefradar.board", id), board.id);
  await dashboard.goto(`${BASE}/dashboard`);
  await dashboard.waitForTimeout(9000);
  await shoot(dashboard, "img/dashboard.webp", "webp", 82);
  await dashboard.close();

  const landing = await browser.newPage({ viewport: { width: 1200, height: 630 } });
  await landing.goto(BASE);
  await landing.waitForTimeout(6000);
  await shoot(landing, "og.jpg", "jpeg", 86);

  // The still that stands in for the 3D scene when WebGL is unavailable.
  await landing.setViewportSize({ width: 1600, height: 1000 });
  await landing.addStyleTag({ content: ".lp-words,.lp-float,.lp-lines,.lp-top,.lp-stage>div,.lp-stage>nav{display:none!important}" });
  await landing.waitForTimeout(2500);
  await shoot(landing, "img/relief.webp", "webp", 80);
} finally {
  await browser.close();
}
