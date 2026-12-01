import puppeteer from "puppeteer-core";
const browser = await puppeteer.connect({ browserURL: "http://127.0.0.1:9333", defaultViewport: null });
const page = (await browser.pages()).find((p) => p.url().startsWith("file://"));
const result = await page.evaluate(async () => {
  const out = { sources: null, withThumb: 0, error: null, appInfo: null };
  try { out.appInfo = await window.snapshot.appInfo(); } catch (e) { out.error = String(e); }
  try {
    const list = await window.snapshot.captureDesktop();
    out.sources = list.length;
    out.withThumb = list.filter((s) => s.thumbnail).length;
    out.kinds = [...new Set(list.map((s) => s.kind))];
    out.names = list.slice(0, 4).map((s) => s.name);
  } catch (e) { out.error = String(e); }
  return out;
});
console.log(JSON.stringify(result, null, 2));
await browser.disconnect();
