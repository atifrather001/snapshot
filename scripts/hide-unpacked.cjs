// After a build, move the unpacked app folders electron-builder leaves in
// release/ (mac, mac-arm64, win-unpacked) into release/unpacked.noindex/.
// Spotlight and Launchpad skip ".noindex" folders, so the only Snapshot.app
// they offer is the one in Applications. The installers stay in release/.
const fs = require("fs");
const path = require("path");
const release = path.join(__dirname, "..", "release");
const dest = path.join(release, "unpacked.noindex");
fs.mkdirSync(dest, { recursive: true });
for (const name of fs.readdirSync(release)) {
  if (!/^(mac(-arm64|-universal)?|win-unpacked)$/.test(name)) continue;
  const to = path.join(dest, name);
  fs.rmSync(to, { recursive: true, force: true });
  fs.renameSync(path.join(release, name), to);
  console.log(`  • moved release/${name} to release/unpacked.noindex/${name}`);
}
