// Interaction QA for the local preview: drives the real page in Chrome, saves
// screenshots, and reports console errors + DOM assertions.
import puppeteer from "puppeteer-core";
import { mkdir } from "node:fs/promises";

const OUT = process.argv[2] ?? "/tmp/snapshot-qa";
const BASE = process.env.BASE ?? "http://127.0.0.1:5178/";
await mkdir(OUT, { recursive: true });

const browser = await puppeteer.connect({ browserURL: "http://127.0.0.1:9222", defaultViewport: { width: 1440, height: 900 } });
const page = await browser.newPage();
const errors = [];
page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
page.on("pageerror", (e) => errors.push(String(e)));

const shot = async (name) => page.screenshot({ path: `${OUT}/${name}.png` });

for (const [name, y] of [["home-0", 0], ["home-1", 420], ["home-2", 900], ["home-3", 1500], ["home-4", 2300], ["home-5", 3100], ["home-6", 3900], ["home-7", 4800]]) {
  await page.goto(`${BASE}?scroll=${y}`, { waitUntil: "networkidle0" });
  await new Promise((r) => setTimeout(r, 650));
  await shot(name);
}

await page.goto(`${BASE}?screen=editor`, { waitUntil: "networkidle0" });
await new Promise((r) => setTimeout(r, 900));
await shot("editor-initial");

const box = await page.$eval(".stage-inner", (el) => {
  const r = el.getBoundingClientRect();
  return { x: r.x, y: r.y, w: r.width, h: r.height };
});
const at = (fx, fy) => ({ x: box.x + box.w * fx, y: box.y + box.h * fy });

const clickRail = async (label) => {
  const handles = await page.$$(".rail-btn");
  for (const h of handles) {
    const t = await h.evaluate((el) => el.getAttribute("title") ?? "");
    if (t.toLowerCase().startsWith(label.toLowerCase())) { await h.click(); return true; }
  }
  return false;
};

await clickRail("Arrow");
const a = at(0.18, 0.28), b = at(0.52, 0.5);
await page.mouse.move(a.x, a.y); await page.mouse.down();
await page.mouse.move(b.x, b.y, { steps: 12 }); await page.mouse.up();

await clickRail("Shape");
const c = at(0.6, 0.22), d = at(0.82, 0.4);
await page.mouse.move(c.x, c.y); await page.mouse.down();
await page.mouse.move(d.x, d.y, { steps: 12 }); await page.mouse.up();

await clickRail("Blur");
const e = at(0.2, 0.6), f = at(0.4, 0.72);
await page.mouse.move(e.x, e.y); await page.mouse.down();
await page.mouse.move(f.x, f.y, { steps: 10 }); await page.mouse.up();

await clickRail("Text");
const g = at(0.55, 0.72);
await page.mouse.click(g.x, g.y);
await new Promise((r) => setTimeout(r, 250));
await page.keyboard.type("Ship it");
await page.keyboard.press("Enter");

await new Promise((r) => setTimeout(r, 350));
const counts = await page.evaluate(() => {
  const el = document.querySelector(".app-window.editor");
  return {
    objects: el?.dataset.objects,
    past: el?.dataset.past,
    tool: el?.dataset.tool,
    texts: [...document.querySelectorAll(".stage-svg text")].map((t) => t.textContent),
    zoom: document.querySelector(".zoom-label")?.textContent ?? null,
  };
});
await shot("editor-annotated");

await clickRail("Move");
const m1 = at(0.35, 0.4), m2 = at(0.45, 0.46);
await page.mouse.move(m1.x, m1.y); await page.mouse.down();
await page.mouse.move(m2.x, m2.y, { steps: 10 }); await page.mouse.up();
await shot("editor-moved");

const beforeUndo = await page.evaluate(() => document.querySelector(".app-window.editor")?.dataset.objects);
await page.keyboard.down("Meta"); await page.keyboard.press("KeyZ"); await page.keyboard.up("Meta");
await new Promise((r) => setTimeout(r, 250));
const afterUndoKey = await page.evaluate(() => document.querySelector(".app-window.editor")?.dataset.objects);
// Toolbar undo button as a control for the keyboard path.
const undoBtn = await page.$$(".tb-group .tb");
if (undoBtn[0]) await undoBtn[0].click();
await new Promise((r) => setTimeout(r, 250));
const afterUndoButton = await page.evaluate(() => document.querySelector(".app-window.editor")?.dataset.objects);
await shot("editor-undo");

console.log(JSON.stringify({ box, counts, beforeUndo, afterUndoKey, afterUndoButton, errors: errors.slice(0, 8) }, null, 2));
await page.close();
await browser.disconnect();
