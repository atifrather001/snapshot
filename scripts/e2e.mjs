// End-to-end flow: Home -> capture modal -> sample -> editor -> save/copy/share -> back.
import puppeteer from "puppeteer-core";
import { mkdir } from "node:fs/promises";

const OUT = process.argv[2] ?? "/tmp/snapshot-e2e";
const BASE = process.env.BASE ?? "http://127.0.0.1:5178/";
await mkdir(OUT, { recursive: true });
const browser = await puppeteer.connect({ browserURL: "http://127.0.0.1:9222", defaultViewport: { width: 1440, height: 900 } });
const page = await browser.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
const log = [];

await page.goto(BASE, { waitUntil: "networkidle0" });
await new Promise((r) => setTimeout(r, 700));

// Home -> capture modal
await page.click(".hero-cta .primary-btn");
await page.waitForSelector(".modal", { timeout: 4000 });
log.push(["modal title", await page.$eval(".modal-head h2", (el) => el.textContent)]);
await page.screenshot({ path: `${OUT}/01-modal.png` });

// Sample capture -> editor
const buttons = await page.$$(".modal-foot .ghost-btn");
await buttons[0].click();
await page.waitForSelector(".app-window.editor", { timeout: 6000 });
await new Promise((r) => setTimeout(r, 900));
log.push(["editor doc", await page.$eval(".canvas-meta .doc-name", (el) => el.textContent)]);
log.push(["zoom", await page.$eval(".zoom-label", (el) => el.textContent)]);
log.push(["stage image", await page.$eval(".stage-image", (el) => el.naturalWidth + "x" + el.naturalHeight)]);
await page.screenshot({ path: `${OUT}/02-editor.png` });

// Share menu
await page.click(".share-wrap .primary-btn");
await page.waitForSelector(".menu", { timeout: 3000 });
log.push(["share items", await page.$$eval(".menu button", (els) => els.map((e) => e.textContent))]);
await page.screenshot({ path: `${OUT}/03-share.png` });
await page.keyboard.press("Escape");
await page.mouse.click(700, 500);

// Copy (browser path) then Save (download path)
await page.evaluate(() => {
  window.__downloads = [];
  const orig = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function patched() { window.__downloads.push(this.download); orig.call(this); };
});
const tb = await page.$$(".editor-toolbar .tb");
for (const b of tb) {
  const t = await b.evaluate((el) => (el.textContent ?? "").trim());
  if (t === "Copy") await b.click();
}
await new Promise((r) => setTimeout(r, 700));
log.push(["toast after copy", await page.$eval(".toast", (el) => el.textContent).catch(() => null)]);
for (const b of tb) {
  const t = await b.evaluate((el) => (el.textContent ?? "").trim());
  if (t === "Save") await b.click();
}
await new Promise((r) => setTimeout(r, 900));
log.push(["downloads", await page.evaluate(() => window.__downloads)]);
log.push(["toast after save", await page.$eval(".toast", (el) => el.textContent).catch(() => null)]);

// Crop flow
const rail = async (label) => {
  for (const h of await page.$$(".rail-btn")) {
    const t = await h.evaluate((el) => el.getAttribute("title") ?? "");
    if (t.toLowerCase().startsWith(label.toLowerCase())) { await h.click(); return true; }
  }
  return false;
};
await rail("Crop");
const box = await page.$eval(".stage-inner", (el) => { const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; });
await page.mouse.move(box.x + box.w * 0.15, box.y + box.h * 0.2);
await page.mouse.down();
await page.mouse.move(box.x + box.w * 0.7, box.y + box.h * 0.75, { steps: 10 });
await page.mouse.up();
await new Promise((r) => setTimeout(r, 300));
const applyBtn = await page.$(".inspector .primary-btn.small");
if (applyBtn) await applyBtn.click();
await new Promise((r) => setTimeout(r, 900));
log.push(["size after crop", await page.$eval(".canvas-meta", (el) => el.textContent)]);
await page.screenshot({ path: `${OUT}/04-cropped.png` });

// Back to library
await page.click(".tb-back");
await page.waitForSelector(".app-window.home", { timeout: 4000 });
log.push(["back home", true]);
await page.screenshot({ path: `${OUT}/05-back-home.png` });

console.log(JSON.stringify({ log, errors: errors.slice(0, 8) }, null, 2));
await page.close();
await browser.disconnect();
