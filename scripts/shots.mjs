// Visual matrix: platforms, viewports and the capture modal.
import puppeteer from "puppeteer-core";
import { mkdir } from "node:fs/promises";

const OUT = process.argv[2] ?? "/tmp/snapshot-shots";
const BASE = process.env.BASE ?? "http://127.0.0.1:5178/";
await mkdir(OUT, { recursive: true });
const browser = await puppeteer.connect({ browserURL: "http://127.0.0.1:9222" });
const errors = [];

const view = async (name, url, width, height, wait = 900) => {
  const page = await browser.newPage();
  page.on("pageerror", (e) => errors.push(`${name}: ${e}`));
  await page.setViewport({ width, height });
  await page.goto(url, { waitUntil: "networkidle0" });
  await new Promise((r) => setTimeout(r, wait));
  await page.screenshot({ path: `${OUT}/${name}.png` });
  await page.close();
};

await view("win-home-1280", `${BASE}?platform=win32`, 1280, 800);
await view("mac-home-1024", `${BASE}`, 1024, 768);
await view("capture-modal", `${BASE}?screen=capture`, 1440, 900);
await view("win-editor-1280", `${BASE}?screen=editor&platform=win32`, 1280, 800);
await view("library-1440", `${BASE}?scroll=2450`, 1440, 900);
await view("features-1440", `${BASE}?scroll=1450`, 1440, 900);
console.log(JSON.stringify({ errors }, null, 2));
await browser.disconnect();
