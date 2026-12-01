// Verifies the packaged Electron renderer: screenshot + console errors.
import puppeteer from "puppeteer-core";

const browser = await puppeteer.connect({ browserURL: "http://127.0.0.1:9333", defaultViewport: null });
const pages = await browser.pages();
const page = pages.find((p) => p.url().startsWith("file://")) ?? pages[0];
const errors = [];
page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
page.on("pageerror", (e) => errors.push(String(e)));
await new Promise((r) => setTimeout(r, 1500));
const info = await page.evaluate(() => ({
  title: document.title,
  bridge: Boolean(window.snapshot),
  platform: window.snapshot?.platform ?? null,
  hasHome: Boolean(document.querySelector(".app-window.home")),
  chromeNative: document.querySelector(".window-chrome")?.className ?? null,
  trafficHidden: getComputedStyle(document.querySelector(".traffic") ?? document.body).display,
  webgl: (() => {
    const c = document.createElement("canvas");
    return Boolean(c.getContext("webgl2") || c.getContext("webgl"));
  })(),
  bodyText: document.body.innerText.slice(0, 120).replace(/\n/g, " | "),
}));
await page.screenshot({ path: "/tmp/electron-home.png" });
// Open the editor through the same bridge path the UI uses.
await page.evaluate(() => { const a = document.querySelector(".hero-cta .primary-btn"); a?.dispatchEvent(new MouseEvent("click", { bubbles: true })); });
await new Promise((r) => setTimeout(r, 900));
const modal = await page.evaluate(() => Boolean(document.querySelector(".modal")));
console.log(JSON.stringify({ info, modal, errors: errors.slice(0, 8) }, null, 2));
await browser.disconnect();
