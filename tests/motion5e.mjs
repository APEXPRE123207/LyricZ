// Preserve each Edge screenshot byte-for-byte inside a silent APNG frame.
import { crc32 } from "node:zlib";
import fs from "node:fs";
import assert from "node:assert/strict";
const read = (time) =>
  fs.readFileSync(
    "src-tauri/target/evidence5e/motion/" +
      time +
      (time === 8400 ? "-retake" : "") +
      ".png",
  );
function number(n) {
  const bytes = Buffer.alloc(4);
  bytes.writeUInt32BE(n);
  return bytes;
}
function chunk(type, ...parts) {
  const data = Buffer.concat([Buffer.from(type), ...parts]);
  return Buffer.concat([number(data.length - 4), data, number(crc32(data))]);
}
const first = read(4000);
const out = [first.subarray(0, 33), chunk("acTL", number(48), number(0))];
let seq = 0;
for (let i = 0; i < 48; i++) {
  const png = read(4000 + 100 * i);
  assert.ok(first.subarray(0, 33).equals(png.subarray(0, 33)));
  out.push(
    chunk(
      "fcTL",
      number(seq++),
      first.subarray(16, 24),
      Buffer.alloc(8),
      Buffer.from([0, 1, 0, 10, 0, 0]),
    ),
  );
  for (let pos = 8; pos < png.length;) {
    const length = png.readUInt32BE(pos);
    if (png.toString("ascii", pos + 4, pos + 8) === "IDAT") {
      const bytes = png.subarray(pos + 8, pos + 8 + length);
      out.push(i ? chunk("fdAT", number(seq++), bytes) : chunk("IDAT", bytes));
    }
    pos += length + 12;
  }
}
out.push(chunk("IEND"));
fs.writeFileSync("sample/Phase-5E/Checkpoint-motion.apng", Buffer.concat(out), {
  flag: "wx",
});
