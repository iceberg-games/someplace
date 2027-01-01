// GIF encoder worker (gifenc, MIT). Receives RGBA frames and returns GIF bytes.
import { GIFEncoder, quantize, applyPalette } from "./gifenc.esm.js";

self.onmessage = (event) => {
  const { id, frames, width, height, delays, colors } = event.data;
  try {
    const gif = GIFEncoder();
    const maxColors = Math.max(16, Math.min(256, colors || 256));
    for (let i = 0; i < frames.length; i++) {
      const rgba = new Uint8Array(frames[i]);
      const palette = quantize(rgba, maxColors, { format: "rgb565" });
      const index = applyPalette(rgba, palette, "rgb565");
      gif.writeFrame(index, width, height, {
        palette,
        delay: delays[i],
        repeat: 0,
      });
      self.postMessage({ id, progress: (i + 1) / frames.length });
    }
    gif.finish();
    const bytes = gif.bytes();
    self.postMessage({ id, done: true, bytes: bytes.buffer }, [bytes.buffer]);
  } catch (error) {
    self.postMessage({ id, error: String((error && error.message) || error) });
  }
};
