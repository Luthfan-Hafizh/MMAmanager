// After the installer is built: the SHA-256 fingerprint of each file to hand out, written next to
// them (checksums.txt), with how a player checks theirs. A changed or damaged download gives
// another fingerprint.
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");

const dir = path.join(__dirname, "release");
const files = fs.readdirSync(dir).filter((f) => /\.(exe|zip|msi|7z)$/i.test(f));
const lines = files.map((f) => `${crypto.createHash("sha256").update(fs.readFileSync(path.join(dir, f))).digest("hex")}  ${f}`);
const text = [
  "MMA Manager: the fingerprints (SHA-256) of the official downloads.",
  "",
  ...lines,
  "",
  "To check a download on Windows, open PowerShell in the folder it's in and run:",
  "",
  ...files.map((f) => "    Get-FileHash \".\\" + f + "\""),
  "",
  "The Hash it shows must be exactly the one above (capital letters or not doesn't matter).",
  "If it isn't, the file was changed or damaged on the way: delete it and don't run it.",
  "",
].join("\r\n");
fs.writeFileSync(path.join(dir, "checksums.txt"), text);
console.log(lines.join("\n"));
