// Checks electron/stitch.js: scrolls a made-up page (with a sticky header and
// footer, blank stretches and repeating rows) through a fixed viewport, feeds
// the frames to the stitcher and compares the stitched image with the page.
//   node scripts/stitch-test.cjs
const Stitcher = require("../electron/stitch.js");

function rng(seed) { return () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff); }

function makePage(W, H, seed) {
  const r = rng(seed);
  const data = new Uint8ClampedArray(W * H * 4).fill(255);
  let y = 10;
  while (y < H - 20) {
    const kind = r();
    if (kind < 0.15) { y += 40 + Math.floor(r() * 120); continue; } // blank stretch
    const lineH = 10 + Math.floor(r() * 14);
    const repeat = kind > 0.85 ? 4 : 1; // a little table of identical rows
    const words = [];
    let x = 8;
    while (x < W - 20) { const w = 10 + Math.floor(r() * 50); words.push([x, w, Math.floor(r() * 120)]); x += w + 6 + Math.floor(r() * 10); }
    for (let k = 0; k < repeat && y < H - 20; k++) {
      for (const [x0, w, shade] of words) {
        for (let yy = y; yy < y + lineH - 3; yy++) for (let xx = x0; xx < Math.min(W, x0 + w); xx++) {
          const i = (yy * W + xx) * 4; data[i] = shade; data[i + 1] = shade + 40; data[i + 2] = 200 - shade;
        }
      }
      y += lineH + 4;
    }
  }
  return { data, width: W, height: H };
}

function viewport(page, offset, W, H, header, footer, cursor, side = 0, flicker = 0, dock = 0, shade = 0) {
  const data = new Uint8ClampedArray(W * H * 4);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4;
      if (x < side) { data[i] = (x * 7 + y * 3 + (y > 8 && y < 34 ? flicker : 0)) % 255; data[i + 1] = (y * 5) % 255; data[i + 2] = 80; data[i + 3] = 255; continue; }
      if (y < header) { const n = y >= header - 2 ? shade : 0; data[i] = 30 + n; data[i + 1] = 60 + (x % 50) + n; data[i + 2] = 90 + n; data[i + 3] = 255; continue; }
      if (y >= H - footer) { data[i] = 200; data[i + 1] = 120; data[i + 2] = (x * 3) % 255; data[i + 3] = 255; continue; }
      const j = ((offset + y) * W + x) * 4;
      data[i] = page.data[j]; data[i + 1] = page.data[j + 1]; data[i + 2] = page.data[j + 2]; data[i + 3] = 255;
    }
  }
  for (let y = H - dock; y < H; y++) for (let x = 0; x < W; x++) {
    const i = (y * W + x) * 4; const icon = (Math.floor(x / 24) % 2) ? 40 : 220;
    data[i] = (data[i] + icon) >> 1; data[i + 1] = (data[i + 1] + 120) >> 1; data[i + 2] = (data[i + 2] + 200) >> 1;
  }
  if (cursor) for (let y = cursor.y; y < cursor.y + 20; y++) for (let x = cursor.x; x < cursor.x + 12; x++) {
    const i = (y * W + x) * 4; data[i] = 0; data[i + 1] = 0; data[i + 2] = 0;
  }
  return { data, width: W, height: H };
}

function run({ W = 320, H = 420, header = 0, footer = 0, steps, cursor = null, seed = 7, side = 0, flicker = false, dock = 0, shadow = false }) {
  const pageH = 6000;
  const page = makePage(W, pageH, seed);
  const st = new Stitcher(W, H);
  const out = new Uint8ClampedArray(W * pageH * 2 * 4);
  let offset = 0, lastFrame = null, lost = 0;
  const frames = [0, ...steps];
  for (const step of frames) {
    offset += step;
    const f = viewport(page, offset, W, H, header, footer, cursor, side, flicker ? Math.floor(Math.random() * 200) : 0, dock, shadow ? Math.floor(Math.random() * 6) : 0);
    const res = st.add(f, cursor ? { top: cursor.y, bottom: cursor.y + 20 } : null);
    if (res.status === "lost") lost++;
    for (const w of res.writes) out.set(f.data.subarray(w.from * W * 4, w.to * W * 4), w.outY * W * 4);
    if (res.writes.length) lastFrame = f;
  }
  const fin = st.finish();
  if (fin.footer) out.set(lastFrame.data.subarray(fin.footer.from * W * 4, fin.footer.to * W * 4), fin.footer.outY * W * 4);
  const content = H - header - footer;
  const expected = header + (offset + content) + footer;
  // Compare the scrolled part with the page (skip rows a pointer may still sit on).
  let bad = 0;
  for (let y = header; y < fin.height - footer; y++) {
    const py = y - header; // page row (offset 0 shows page row 0 under the header)
    if ((cursor || dock) && y >= fin.height - footer - (H - footer - (cursor ? Math.min(cursor.y, H - dock) : H - dock))) break;
    for (let x = side; x < W; x += 3) {
      const i = (y * W + x) * 4, j = ((py + header) * W + x) * 4;
      if (Math.abs(out[i] - page.data[j]) > 2) { bad++; break; }
    }
  }
  return { height: fin.height, expected, bad, lost };
}

const cases = [
  { name: "plain, steady scroll", steps: Array(25).fill(90) },
  { name: "uneven steps", steps: [40, 130, 7, 200, 60, 60, 160, 15, 250, 90, 120, 33, 180] },
  { name: "sticky header and footer", header: 48, footer: 36, steps: [70, 120, 70, 200, 45, 300, 90, 90] },
  { name: "pointer over the area", cursor: { x: 150, y: 200 }, steps: Array(20).fill(110) },
  { name: "pauses (same frame twice)", steps: [100, 0, 0, 120, 0, 80, 140] },
  { name: "another page", seed: 99, steps: Array(30).fill(75) },
  { name: "flickering window beside the header", side: 130, W: 420, header: 40, flicker: true, steps: [60, 140, 95, 170, 40, 200, 120, 80, 150, 90, 90] },
  { name: "translucent Dock over the bottom, pointer in the middle", dock: 40, cursor: { x: 150, y: 180 }, steps: [80, 120, 60, 150, 100, 90, 130, 70, 110, 95] },
  { name: "header whose bottom edge shimmers", header: 50, shadow: true, steps: Array(18).fill(95) },
  { name: "still sidebar beside the scrolling part", side: 130, W: 420, header: 40, steps: [60, 140, 95, 170, 40, 200, 120, 80, 150] },
];
let failed = 0;
for (const c of cases) {
  const r = run(c);
  const ok = r.height === r.expected && r.bad === 0;
  if (!ok) failed++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${c.name}: height ${r.height} (expected ${r.expected}), mismatched rows ${r.bad}, lost frames ${r.lost}`);
}
process.exit(failed ? 1 : 0);
