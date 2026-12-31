import { writeFileSync, mkdirSync } from "node:fs";

function gif(path, frames) {
  const w = 48;
  const h = 48;
  const palette = [
    [18, 16, 28],
    [224, 177, 90],
    [125, 205, 192],
    [231, 160, 176],
    [244, 239, 230],
  ];
  const chunks = [];
  const push = (...bytes) => chunks.push(Buffer.from(bytes));
  chunks.push(Buffer.from("GIF89a"));
  push(w, 0, h, 0, 0xf2, 0, 0);
  for (let i = 0; i < 8; i++) {
    const c = palette[i] ?? [0, 0, 0];
    push(c[0], c[1], c[2]);
  }
  push(0x21, 0xff, 0x0b);
  chunks.push(Buffer.from("NETSCAPE2.0"));
  push(0x03, 0x01, 0x00, 0x00, 0x00);
  for (const frame of frames) {
    push(0x21, 0xf9, 0x04, 0x00, 0x0c, 0x00, 0x00, 0x00);
    push(0x2c, 0, 0, 0, 0, w, 0, h, 0, 0);
    const pixels = [];
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) pixels.push(frame(x, y) & 7);
    }
    // Uncompressed LZW, min code size 3.
    push(3);
    const codes = [];
    let clear = 8;
    codes.push(clear);
    for (const px of pixels) codes.push(px);
    codes.push(9);
    let bitBuf = 0;
    let bitCount = 0;
    const out = [];
    const codeSize = 4;
    for (const code of codes) {
      bitBuf |= code << bitCount;
      bitCount += codeSize;
      while (bitCount >= 8) {
        out.push(bitBuf & 255);
        bitBuf >>= 8;
        bitCount -= 8;
      }
    }
    if (bitCount) out.push(bitBuf & 255);
    for (let i = 0; i < out.length; i += 255) {
      const slice = out.slice(i, i + 255);
      push(slice.length, ...slice);
    }
    push(0);
  }
  push(0x3b);
  writeFileSync(path, Buffer.concat(chunks));
}

mkdirSync("public/sample-gifs", { recursive: true });
gif("public/sample-gifs/wave.gif", [
  (x, y) => (Math.abs(y - 24 - Math.sin(x / 4) * 8) < 3 ? 1 : 0),
  (x, y) => (Math.abs(y - 24 - Math.sin(x / 4 + 1) * 8) < 3 ? 1 : 0),
  (x, y) => (Math.abs(y - 24 - Math.sin(x / 4 + 2) * 8) < 3 ? 2 : 0),
]);
gif("public/sample-gifs/spark.gif", [
  (x, y) => ((x + y) % 12 < 2 ? 3 : 0),
  (x, y) => ((x + y + 4) % 12 < 2 ? 1 : 0),
  (x, y) => ((x - y + 48) % 12 < 2 ? 4 : 0),
]);
gif("public/sample-gifs/star.gif", [
  (x, y) => (Math.hypot(x - 24, y - 24) < 8 ? 1 : 0),
  (x, y) => (Math.hypot(x - 24, y - 24) < 12 ? 2 : 0),
  (x, y) => (Math.hypot(x - 24, y - 24) < 16 ? 4 : 0),
]);
console.log("wrote sample gifs");
