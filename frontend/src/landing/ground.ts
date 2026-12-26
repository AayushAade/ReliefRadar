/**
 * Turns the packed elevation picture into what the 3D map needs. It reads, smooths and packs about a million points,
 * which froze slow phones when done on the page's own thread, so it runs in a worker (ground.worker.ts).
 */
import { DataUtils } from "three/src/extras/DataUtils.js";

export interface Ground {
  west: number;
  south: number;
  east: number;
  north: number;
  width: number;
  height: number;
}

export interface Land {
  meta: Ground;
  /** Smoothed heights in metres, for placing things on the land. */
  soft: Float32Array<ArrayBuffer>;
  /** Positive inside India, negative outside, fading across the border. */
  edge: Float32Array<ArrayBuffer>;
  /** Height, border, smoothed height and state lines as half floats, ready to be a texture. */
  packed: Uint16Array<ArrayBuffer>;
}

/** Average over a small square, one direction at a time, so ridges read as ridges and not as needles. */
function blur(src: Float32Array<ArrayBuffer>, w: number, h: number, r: number): Float32Array<ArrayBuffer> {
  const mid = new Float32Array(src.length);
  const out = new Float32Array(src.length);
  const n = 2 * r + 1;
  for (let y = 0; y < h; y++) {
    let sum = 0;
    for (let k = -r; k <= r; k++) sum += Math.max(0, src[y * w + Math.max(0, Math.min(w - 1, k))]!);
    for (let x = 0; x < w; x++) {
      mid[y * w + x] = sum / n;
      sum += Math.max(0, src[y * w + Math.min(w - 1, x + r + 1)]!) - Math.max(0, src[y * w + Math.max(0, x - r)]!);
    }
  }
  for (let x = 0; x < w; x++) {
    let sum = 0;
    for (let k = -r; k <= r; k++) sum += mid[Math.max(0, Math.min(h - 1, k)) * w + x]!;
    for (let y = 0; y < h; y++) {
      out[y * w + x] = sum / n;
      sum += mid[Math.min(h - 1, y + r + 1) * w + x]! - mid[Math.max(0, y - r) * w + x]!;
    }
  }
  return out;
}

export async function prepareGround(canvas: (w: number, h: number) => HTMLCanvasElement | OffscreenCanvas): Promise<Land> {
  const [meta, blob] = await Promise.all([fetch("/geo/terrain.json").then((r) => r.json() as Promise<Ground>), fetch("/geo/terrain.webp").then((r) => r.blob())]);
  // Read the picture's numbers exactly, with no colour management in the way.
  const bitmap = await createImageBitmap(blob, { colorSpaceConversion: "none", premultiplyAlpha: "none" });
  const { width: W, height: H } = meta;
  const ctx = canvas(W, H).getContext("2d", { willReadFrequently: true }) as CanvasRenderingContext2D;
  ctx.drawImage(bitmap, 0, 0);
  bitmap.close();
  const px = ctx.getImageData(0, 0, W, H).data;
  const n = W * H;
  const metres = new Float32Array(n);
  const edge = new Float32Array(n);
  const lines = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    // The top bit of the first byte marks a state border, the rest is height in half metres.
    metres[i] = ((px[i * 4]! & 127) * 256 + px[i * 4 + 1]!) / 2 - 100;
    lines[i] = px[i * 4]! >> 7;
    edge[i] = px[i * 4 + 2]! - 128;
  }
  const soft = blur(blur(metres, W, H, 2), W, H, 1);
  const packed = new Uint16Array(n * 4);
  for (let i = 0; i < n; i++) {
    packed[i * 4] = DataUtils.toHalfFloat(metres[i]!);
    packed[i * 4 + 1] = DataUtils.toHalfFloat(edge[i]!);
    packed[i * 4 + 2] = DataUtils.toHalfFloat(soft[i]!);
    packed[i * 4 + 3] = DataUtils.toHalfFloat(lines[i]!);
  }
  return { meta, soft, edge, packed };
}
