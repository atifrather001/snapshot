// Builds the macOS text-grab helper (electron/bin/snapshot-ocr) as a universal
// binary from electron/ocr/mac-ocr.swift. Needs Xcode's command line tools.
// On other platforms it does nothing: Windows uses electron/ocr/win-ocr.ps1.
const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");

if (process.platform !== "darwin") { console.log("build-ocr: not macOS, skipping"); process.exit(0); }
const root = path.join(__dirname, "..");
const src = path.join(root, "electron", "ocr", "mac-ocr.swift");
const outDir = path.join(root, "electron", "bin");
const out = path.join(outDir, "snapshot-ocr");
fs.mkdirSync(outDir, { recursive: true });
const tmp = fs.mkdtempSync(path.join(require("node:os").tmpdir(), "snapshot-ocr-"));
const parts = [];
for (const arch of ["arm64", "x86_64"]) {
  const p = path.join(tmp, arch);
  execFileSync("xcrun", ["swiftc", "-O", "-target", `${arch}-apple-macos13.0`, src, "-o", p], { stdio: "inherit" });
  parts.push(p);
}
execFileSync("lipo", ["-create", ...parts, "-output", out], { stdio: "inherit" });
fs.rmSync(tmp, { recursive: true, force: true });
console.log("build-ocr: wrote", path.relative(root, out));
