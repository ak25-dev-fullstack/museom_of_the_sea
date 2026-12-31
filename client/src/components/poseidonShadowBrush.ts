/**
 * @module components/poseidonShadowBrush
 *
 * Small drawing helpers shared by the files that draw Poseidon's shadow: colours, repeatable
 * randomness, smooth curves, soft patches of light, and the cloud and foam textures.
 */
import { mix, type Rgb, type ShadowLook } from './poseidonShadowLooks';

export type Point = [number, number];
export type Ctx = CanvasRenderingContext2D;

/** Everything one frame needs. */
export interface ShadowFrame {
  look: ShadowLook;
  /** Storm time in seconds. It runs faster when he is angrier. */
  t: number;
  /** 0 to 1: how much he is stirring because he is thinking of an answer. */
  stir: number;
  /** 0 to 1: how bright the lightning is right now. */
  flash: number;
  /** Changes with every strike, so each bolt has its own shape. */
  strike: number;
}

/** Where he stands on the canvas, and how big he is. */
export interface Place {
  x: number;
  y: number;
  scale: number;
}

export const rgba = ([r, g, b]: Rgb, alpha: number) =>
  `rgba(${Math.round(r)}, ${Math.round(g)}, ${Math.round(b)}, ${Math.max(0, Math.min(1, alpha))})`;

export const mixRgb = (a: Rgb, b: Rgb, k: number): Rgb => [
  mix(a[0], b[0], k),
  mix(a[1], b[1], k),
  mix(a[2], b[2], k),
];

export const lerpPoint = (a: Point, b: Point, k: number): Point => [
  mix(a[0], b[0], k),
  mix(a[1], b[1], k),
];

/** A repeatable "random" number from 0 to 1, so he keeps the same hair in every frame. */
export const noise = (seed: number) => {
  const n = Math.sin(seed * 127.1) * 43758.5453;
  return n - Math.floor(n);
};

/** A smooth curve through some points (Catmull-Rom), as a list of closely spaced points. */
export function curve(points: Point[], steps: number, closed = false): Point[] {
  const count = points.length;
  const at = (i: number) =>
    points[closed ? (i + count) % count : Math.max(0, Math.min(count - 1, i))] as Point;
  const result: Point[] = [];
  for (let i = 0; i < (closed ? count : count - 1); i++) {
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    for (let s = 0; s < steps; s++) {
      const k = s / steps;
      const on = (axis: 0 | 1) =>
        0.5 *
        (2 * b[axis] +
          (c[axis] - a[axis]) * k +
          (2 * a[axis] - 5 * b[axis] + 4 * c[axis] - d[axis]) * k * k +
          (3 * b[axis] - a[axis] - 3 * c[axis] + d[axis]) * k * k * k);
      result.push([on(0), on(1)]);
    }
  }
  if (!closed) result.push(at(count - 1));
  return result;
}

/** Starts a new path along some points. */
export function trace(ctx: Ctx, points: Point[], closed = false) {
  ctx.beginPath();
  points.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
  if (closed) ctx.closePath();
}

/** Fills a curved shape that changes width along its length: a finger, a lock of hair. */
export function taper(ctx: Ctx, points: Point[], widths: number[], steps = 4) {
  const line = curve(points, steps);
  const last = line.length - 1;
  const left: Point[] = [];
  const right: Point[] = [];
  line.forEach(([x, y], i) => {
    const before = line[Math.max(0, i - 1)] as Point;
    const after = line[Math.min(last, i + 1)] as Point;
    const angle = Math.atan2(after[1] - before[1], after[0] - before[0]);
    const place = (i / last) * (widths.length - 1);
    const from = Math.floor(place);
    const start = widths[from] ?? 0;
    const half = mix(start, widths[from + 1] ?? start, place - from) / 2;
    left.push([x + Math.sin(angle) * half, y - Math.cos(angle) * half]);
    right.push([x - Math.sin(angle) * half, y + Math.cos(angle) * half]);
  });
  trace(ctx, [...left, ...right.reverse()], true);
  ctx.fill();
}

/** A soft oval patch of one colour that fades out at its edge. */
export function patch(
  ctx: Ctx,
  [x, y]: Point,
  [rx, ry]: Point,
  color: Rgb,
  alpha: number,
  turn = 0,
) {
  if (alpha < 0.004) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(turn);
  ctx.scale(rx, ry);
  const soft = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
  soft.addColorStop(0, rgba(color, alpha));
  soft.addColorStop(0.45, rgba(color, alpha * 0.62));
  soft.addColorStop(1, rgba(color, 0));
  ctx.fillStyle = soft;
  ctx.fillRect(-1, -1, 2, 2);
  ctx.restore();
}

const TEXTURE_SIZE = 256;
/** `clouds` are round and puffy with dark creases; `foam` is the reverse: a web of thin lines. */
export type TextureName = 'clouds' | 'foam';
const textures: Partial<Record<TextureName, HTMLCanvasElement>> = {};

/** A white texture that repeats without a seam. Made once, then reused. */
function makeTexture(name: TextureName): HTMLCanvasElement {
  const ready = textures[name];
  if (ready) return ready;
  const size = TEXTURE_SIZE;
  const texture = document.createElement('canvas');
  textures[name] = texture;
  texture.width = size;
  texture.height = size;
  const ctx = texture.getContext('2d') as Ctx;
  const image = ctx.createImageData(size, size);
  const smooth = (k: number) => k * k * k * (k * (k * 6 - 15) + 10);
  // Gradient noise, about -1 to 1. Each corner of a cell pulls in its own direction, which avoids
  // the square look of plain random values.
  const layer = (x: number, y: number, cells: number) => {
    const [px, py] = [(x / size) * cells, (y / size) * cells];
    const [ix, iy] = [Math.floor(px), Math.floor(py)];
    const [fx, fy] = [px - ix, py - iy];
    const wrap = (cell: number) => ((cell % cells) + cells) % cells;
    const corner = (dx: number, dy: number) => {
      const angle = noise(wrap(ix + dx) + wrap(iy + dy) * 57 + cells * 131) * Math.PI * 2;
      return Math.cos(angle) * (fx - dx) + Math.sin(angle) * (fy - dy);
    };
    const [kx, ky] = [smooth(fx), smooth(fy)];
    const top = mix(corner(0, 0), corner(1, 0), kx);
    return mix(top, mix(corner(0, 1), corner(1, 1), kx), ky) * 1.5;
  };
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      // Bending the grid first makes the clouds curl.
      const bentX = x + layer(x, y, 4) * 20;
      const bentY = y + layer(x + 91, y + 47, 4) * 20;
      let sum = 0;
      let strength = 0.5;
      for (const cells of [3, 6, 12, 24, 48, 96]) {
        // Folding the noise gives round, puffy edges instead of plain fog.
        sum += Math.abs(layer(bentX, bentY, cells)) * strength;
        strength *= 0.62;
      }
      const puffy = (sum - 0.17) / 0.4;
      const webbed = (0.37 - sum) / 0.24;
      const k = Math.max(0, Math.min(1, name === 'clouds' ? puffy : webbed));
      image.data.set([255, 255, 255, 255 * smooth(k)], (y * size + x) * 4);
    }
  }
  ctx.putImageData(image, 0, 0);
  return texture;
}

/**
 * Fills the whole canvas with a texture, shifted by some pixels. With `destination-in`
 * it cuts what is already there into the shape of the texture. `flat` below 1 squashes it.
 */
export function fillClouds(
  ctx: Ctx,
  tile: number,
  shiftX: number,
  shiftY: number,
  { name = 'clouds', flat = 1 }: { name?: TextureName; flat?: number } = {},
) {
  const pattern = ctx.createPattern(makeTexture(name), 'repeat');
  if (!pattern) return;
  const size = tile / TEXTURE_SIZE;
  const tall = size * flat;
  ctx.save();
  ctx.translate(shiftX, shiftY);
  ctx.scale(size, tall);
  ctx.fillStyle = pattern;
  ctx.fillRect(-shiftX / size, -shiftY / tall, ctx.canvas.width / size, ctx.canvas.height / tall);
  ctx.restore();
}
