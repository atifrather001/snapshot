// Desktop-only: real All-in-One capture -> editor, through the bridge.
import puppeteer from "puppeteer-core";
const browser = await puppeteer.connect({ browserURL: "http://127.0.0.1:9333", defaultViewport: null });
const page = (await browser.pages()).find((p) => p.url().startsWith("file://"));
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
await page.evaluate(() => { document.querySelector(".hero-cta .primary-btn")?.dispatchEvent(new MouseEvent("click", { bubbles: true })); });
await page.waitForSelector(".source-grid .source", { timeout: 20000 });
const count = await page.$$eval(".source-grid .source", (els) => els.length);
await page.screenshot({ path: "/tmp/electron-sources.png" });
await page.click(".source-grid .source");
await page.waitForSelector(".stage-image", { timeout: 25000 });
await new Promise((r) => setTimeout(r, 1500));
const doc = await page.evaluate(() => {
  const img = document.querySelector(".stage-image");
  return {
    name: document.querySelector(".canvas-meta .doc-name")?.textContent,
    natural: `${img.naturalWidth}x${img.naturalHeight}`,
    zoom: document.querySelector(".zoom-label")?.textContent,
    meta: document.querySelector(".canvas-meta")?.textContent?.replace(/\s+/g, " ").trim(),
  };
});
await page.screenshot({ path: "/tmp/electron-editor-real.png" });
console.log(JSON.stringify({ sourceCount: count, doc, errors: errors.slice(0, 5) }, null, 2));
await browser.disconnect();
