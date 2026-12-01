// Generates monochrome tray icons (macOS template images + a Windows variant).
const fs = require("node:fs");
const zlib = require("node:zlib");
const path = require("node:path");

function crc32(buf) {
  let c, crc = 0xffffffff;
  for (let n = 0; n < buf.length; n++) {
    c = (crc ^ buf[n]) & 0xff;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    crc = (crc >>> 8) ^ c;
  }
  return (crc ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function png(size, rgb, draw) {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0;
    for (let x = 0; x < size; x++) {
      // 4x4 supersampling for smooth edges
      let cov = 0;
      for (let sy = 0; sy < 4; sy++) for (let sx = 0; sx < 4; sx++) {
        if (draw((x + (sx + 0.5) / 4) / size * 16, (y + (sy + 0.5) / 4) / size * 16)) cov++;
      }
      const o = y * (size * 4 + 1) + 1 + x * 4;
      raw[o] = rgb[0]; raw[o + 1] = rgb[1]; raw[o + 2] = rgb[2];
      raw[o + 3] = Math.round((cov / 16) * 255);
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr), chunk("IDAT", zlib.deflateSync(raw)), chunk("IEND", Buffer.alloc(0)),
  ]);
}
// Viewfinder: four corner brackets + a filled centre dot, in a 16x16 design grid.
function shape(x, y) {
  const t = 1.6, a = 1.5, b = 14.5, arm = 4.5;
  const inH = (yy) => y >= yy && y <= yy + t;
  const inV = (xx) => x >= xx && x <= xx + t;
  const corner =
    (inH(a) && ((x >= a && x <= a + arm) || (x >= b - arm && x <= b))) ||
    (inH(b - t) && ((x >= a && x <= a + arm) || (x >= b - arm && x <= b))) ||
    (inV(a) && ((y >= a && y <= a + arm) || (y >= b - arm && y <= b))) ||
    (inV(b - t) && ((y >= a && y <= a + arm) || (y >= b - arm && y <= b)));
  const dot = (x - 8) ** 2 + (y - 8) ** 2 <= 2.6 ** 2;
  return corner || dot;
}
const out = path.join(__dirname, "..", "electron", "assets");
fs.mkdirSync(out, { recursive: true });
fs.writeFileSync(path.join(out, "trayTemplate.png"), png(16, [0, 0, 0], shape));
fs.writeFileSync(path.join(out, "trayTemplate@2x.png"), png(32, [0, 0, 0], shape));
fs.writeFileSync(path.join(out, "tray-win.png"), png(32, [8, 122, 204], shape));
console.log("tray icons written to", out);
