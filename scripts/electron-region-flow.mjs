// Desktop-only: Region capture -> drag on overlay -> editor + library file.
// Start the app first: npx electron . --remote-debugging-port=9333
import puppeteer from "puppeteer-core";
const out = process.argv[2] || "/tmp";
const browser = await puppeteer.connect({ browserURL: "http://127.0.0.1:9333", defaultViewport: null });
const page = (await browser.pages()).find((p) => p.url().includes("dist/index.html"));
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
await page.evaluate(() => { document.querySelector(".hero-cta .primary-btn")?.dispatchEvent(new MouseEvent("click", { bubbles: true })); });
await page.waitForSelector(".capture-tool", { timeout: 20000 });
const perm = await page.evaluate(() => window.snapshot.capturePermission());
await page.evaluate(() => { [...document.querySelectorAll(".capture-tool")].find((b) => b.textContent.includes("Region")).click(); });
const target = await browser.waitForTarget((t) => t.url().includes("regionOverlay.html"), { timeout: 20000 });
const overlay = await target.page();
await overlay.waitForFunction(() => document.getElementById("frame").naturalWidth > 0, { timeout: 15000 });
const frame = await overlay.evaluate(() => ({ w: innerWidth, h: innerHeight, nat: document.getElementById("frame").naturalWidth, dpr: devicePixelRatio }));
await overlay.screenshot({ path: `${out}/overlay.png` });
await overlay.mouse.move(100, 120);
await overlay.mouse.down();
await overlay.mouse.move(300, 250, { steps: 8 });
await overlay.mouse.move(500, 420, { steps: 8 });
await overlay.mouse.up();
await page.waitForSelector(".stage-image", { timeout: 20000 });
await new Promise((r) => setTimeout(r, 800));
const doc = await page.evaluate(() => {
  const img = document.querySelector(".stage-image");
  return { natural: `${img.naturalWidth}x${img.naturalHeight}`, name: document.querySelector(".canvas-meta .doc-name")?.textContent };
});
const lib = await page.evaluate(() => window.snapshot.libraryList());
await page.screenshot({ path: `${out}/editor-region.png` });
console.log(JSON.stringify({ perm, frame, doc, newest: lib[0], errors }, null, 2));
await browser.disconnect();
