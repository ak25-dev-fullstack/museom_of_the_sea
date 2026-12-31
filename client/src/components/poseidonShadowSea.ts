/**
 * @module components/poseidonShadowSea
 *
 * Everything round Poseidon: the storm clouds, the light and lightning behind him, and the waves
 * he rises out of.
 */
import { mix, type Rgb } from './poseidonShadowLooks';
import {
  lerpPoint,
  mixRgb,
  noise,
  patch,
  rgba,
  fillClouds,
  trace,
  type Ctx,
  type Place,
  type Point,
  type ShadowFrame,
} from './poseidonShadowBrush';

/** How far below his neck the sea starts, in his own units. */
export const SEA_LEVEL = 405;

/** One layer of clouds, coloured by whatever `paint` fills in. Drawn small, so it stays soft. */
function cloudLayer(
  ctx: Ctx,
  small: Ctx,
  [tile, shiftX, shiftY]: [number, number, number],
  paint: (small: Ctx, shrink: number) => void,
) {
  const { width, height } = ctx.canvas;
  const shrink = small.canvas.width / width;
  small.clearRect(0, 0, small.canvas.width, small.canvas.height);
  paint(small, shrink);
  small.globalCompositeOperation = 'destination-in';
  fillClouds(small, tile * shrink, shiftX * shrink, shiftY * shrink);
  small.globalCompositeOperation = 'source-over';
  ctx.drawImage(small.canvas, 0, 0, width, height);
}

/** The sky: dark storm clouds that open up and glow behind him. */
export function drawSky(ctx: Ctx, small: Ctx, frame: ShadowFrame, place: Place) {
  const { look, t, stir, flash } = frame;
  const { width, height } = ctx.canvas;
  const { x, scale } = place;
  const strength = look.light * (1 + 0.22 * stir + 0.04 * Math.sin(t * 1.3)) + flash * 0.4;
  const y = place.y - 190 * scale;

  ctx.fillStyle = rgba(mixRgb(look.sky, [0, 4, 8], 0.35), 0.94);
  ctx.fillRect(0, 0, width, height);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  patch(ctx, [x, y + 60 * scale], [620 * scale, 620 * scale], look.glow, 0.42 * strength);
  patch(ctx, [x, y - 160 * scale], [330 * scale, 300 * scale], look.glow, 0.3 * strength);
  cloudLayer(ctx, small, [820 * scale, x + t * 5 * scale, 90 * scale], (layer, shrink) => {
    const lit = layer.createRadialGradient(
      x * shrink,
      (y - 60 * scale) * shrink,
      0,
      x * shrink,
      y * shrink,
      760 * scale * shrink,
    );
    lit.addColorStop(0, rgba(mixRgb(look.glow, look.rim, 0.5), 0.62 * strength));
    lit.addColorStop(0.4, rgba(look.glow, 0.5 * strength));
    lit.addColorStop(1, rgba(look.glow, 0.06 * strength));
    layer.fillStyle = lit;
    layer.fillRect(0, 0, layer.canvas.width, layer.canvas.height);
  });
  ctx.restore();

  if (look.beam > 0.02) drawBeams(ctx, frame, place, strength);
  drawVeins(ctx, frame, place);

  // Darker clouds in front, thickest away from the opening above him.
  cloudLayer(ctx, small, [610 * scale, x - t * 9 * scale, 330 * scale], (layer, shrink) => {
    const dark = layer.createRadialGradient(
      x * shrink,
      y * shrink,
      120 * scale * shrink,
      x * shrink,
      y * shrink,
      700 * scale * shrink,
    );
    dark.addColorStop(0, rgba(look.sky, 0.3));
    dark.addColorStop(1, rgba(mixRgb(look.sky, [0, 0, 0], 0.35), 0.92));
    layer.fillStyle = dark;
    layer.fillRect(0, 0, layer.canvas.width, layer.canvas.height);
  });
}

/** Sunbeams from a gap in the clouds, straight above him. */
function drawBeams(ctx: Ctx, { look, t }: ShadowFrame, { x, y, scale }: Place, strength: number) {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const top = Math.min(-60 * scale, y - 760 * scale);
  const bottom = y + 40 * scale;
  for (let i = 0; i < 9; i++) {
    const across = (i / 8 - 0.5) * 2;
    const shimmer = 0.6 + 0.4 * Math.sin(t * 0.45 + i * 1.7);
    const alpha = 0.13 * look.beam * strength * shimmer * (1 - Math.abs(across) * 0.6);
    const light = ctx.createLinearGradient(0, top, 0, bottom);
    light.addColorStop(0, rgba(look.rim, alpha));
    light.addColorStop(0.55, rgba(look.glow, alpha * 0.8));
    light.addColorStop(1, rgba(look.glow, 0));
    ctx.fillStyle = light;
    // Several widths on top of each other give each beam a soft edge.
    for (const wide of [1, 0.7, 0.4]) {
      const half = mix(26, 58, noise(i + 60)) * wide * scale;
      const from = x + across * 70 * scale;
      const to = x + across * 330 * scale;
      trace(
        ctx,
        [
          [from - half * 0.3, top],
          [from + half * 0.3, top],
          [to + half, bottom],
          [to - half, bottom],
        ],
        true,
      );
      ctx.fill();
    }
  }
  ctx.restore();
}

/** The points of a jagged line, for lightning and sparks. */
export function jagged(from: Point, to: Point, size: number, seed: number, parts: number): Point[] {
  const points: Point[] = [from];
  for (let i = 1; i < parts; i++) {
    const [x, y] = lerpPoint(from, to, i / parts);
    points.push([
      x + (noise(seed + i) - 0.5) * size,
      y + (noise(seed + i + 50) - 0.5) * size * 0.6,
    ]);
  }
  points.push(to);
  return points;
}

/** Draws a bolt as a wide glow with a thin bright core, plus smaller branches. */
function bolt(
  ctx: Ctx,
  { look }: ShadowFrame,
  [from, to]: [Point, Point],
  seed: number,
  size: number,
  alpha: number,
  branches = 3,
) {
  const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
  const line = jagged(from, to, length * 0.17, seed, 9).flatMap((point, i, all) => {
    const next = all[i + 1];
    return next ? jagged(point, next, length * 0.045, seed + i * 5, 3).slice(0, -1) : [point];
  });
  trace(ctx, line);
  for (const [wide, strong] of [
    [9, 0.1],
    [3.6, 0.28],
    [1.3, 1],
  ] as Point[]) {
    ctx.lineWidth = Math.max(0.6, size * wide);
    ctx.strokeStyle = rgba(
      wide < 2 ? mixRgb(look.rim, [255, 255, 255], 0.45) : look.rim,
      alpha * strong,
    );
    ctx.stroke();
  }
  for (let i = 0; i < branches; i++) {
    const start = line[4 + Math.floor(noise(seed + i * 7) * 18)] as Point;
    const heading = Math.atan2(to[1] - from[1], to[0] - from[0]);
    const turn = heading + (noise(seed + i * 11) > 0.5 ? 1 : -1) * mix(0.4, 1.1, noise(seed + i));
    const far = length * mix(0.2, 0.42, noise(seed + i * 3));
    const end: Point = [start[0] + Math.cos(turn) * far, start[1] + Math.sin(turn) * far];
    bolt(
      ctx,
      { look } as ShadowFrame,
      [start, end],
      seed + i * 23 + 5,
      size * 0.55,
      alpha * 0.6,
      branches - 2,
    );
  }
}

/** Where the lightning runs: from the clouds, round both sides of him. In his own units. */
const VEINS: [Point, Point][] = [
  [
    [60, -520],
    [-250, -110],
  ],
  [
    [-160, -480],
    [-60, -270],
  ],
  [
    [-250, -170],
    [-420, 210],
  ],
  [
    [90, -500],
    [250, -120],
  ],
  [
    [230, -190],
    [440, 120],
  ],
  [
    [-330, -420],
    [-520, -60],
  ],
  [
    [400, -470],
    [470, -160],
  ],
  [
    [-200, 20],
    [-250, 330],
  ],
  [
    [260, 60],
    [230, 320],
  ],
  [
    [-620, -380],
    [-760, 160],
  ],
  [
    [660, -400],
    [800, 140],
  ],
];

/**
 * Lightning that lives in the clouds. Each bolt fades in and out over several seconds, so it
 * never flashes. The sudden strike is separate, and rare: see `flash` in `PoseidonShadow`.
 */
function drawVeins(ctx: Ctx, frame: ShadowFrame, { x, y, scale }: Place) {
  const { look, t, flash, strike } = frame;
  if (look.storm < 0.02) return;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  const place = ([px, py]: Point): Point => [x + px * scale, y + py * scale];
  VEINS.forEach(([from, to], i) => {
    const life = t * 0.11 + noise(i + 5);
    const shape = Math.floor(life);
    const fade = Math.sin((life - shape) * Math.PI) ** 0.6;
    const alpha = Math.min(1, look.storm * 1.5) * fade * mix(0.45, 0.9, noise(i + 17));
    bolt(ctx, frame, [place(from), place(to)], i * 97 + shape * 13, 2.1 * scale, alpha);
  });
  if (flash > 0.02) {
    const side = strike % 2 === 0 ? -1 : 1;
    const ends: [Point, Point] = [place([side * 150, -620]), place([side * 430, 380])];
    bolt(ctx, frame, ends, strike * 13, 4.5 * scale, flash, 4);
  }
  ctx.restore();
}

/**
 * How high the water stands at one spot, from about -1 to 1: long swells with sharp crests that
 * lean, and smaller waves riding on them.
 */
function waveHeight(across: number, t: number, seed: number) {
  const lean = across + Math.sin(across * 1.3 + t * 0.34 + seed * 2.1) * 0.32;
  const peaked = (angle: number) => 1 - 2 * Math.abs(Math.sin(angle)) ** 0.75;
  return (
    peaked(lean * 0.95 + t * 0.17 + seed * 2.1) * 0.62 +
    peaked(across * 2.3 - t * 0.24 + seed * 4.7) * 0.2 +
    Math.sin(across * 8.7 + t * 0.9 + seed) * 0.05 +
    Math.sin(across * 17.3 - t * 1.3 + seed * 3) * 0.03
  );
}

/** Mist where he meets the water, so his body fades into it. Drawn behind the waves. */
export function drawMist(ctx: Ctx, small: Ctx, { look, t }: ShadowFrame, place: Place) {
  const { width, height } = ctx.canvas;
  const { x, scale } = place;
  const y = place.y + (SEA_LEVEL - 25) * scale;
  cloudLayer(ctx, small, [460 * scale, x + t * 12 * scale, y], (layer, shrink) => {
    const band = layer.createLinearGradient(
      0,
      (y - 150 * scale) * shrink,
      0,
      (y + 120 * scale) * shrink,
    );
    const mist = mixRgb(look.sea, look.foam, 0.28);
    band.addColorStop(0, rgba(mist, 0));
    band.addColorStop(0.6, rgba(mist, 0.5));
    band.addColorStop(1, rgba(mist, 0.7));
    layer.fillStyle = band;
    layer.fillRect(0, 0, width * shrink, height * shrink);
  });
}

/** Rows of waves in front of him, from the far ones to the near ones, with foam and spray. */
export function drawWaves(ctx: Ctx, small: Ctx, frame: ShadowFrame, place: Place) {
  const { look, t } = frame;
  const { width, height } = ctx.canvas;
  const { x, scale } = place;
  const rows = 5;
  const step = Math.max(4, Math.round(10 * scale));
  for (let row = 0; row < rows; row++) {
    const near = row / (rows - 1);
    const size = mix(85, 120, near) * mix(0.3, 1, look.swell) * scale;
    const length = mix(300, 430, near) * scale;
    const level = place.y + (SEA_LEVEL + 40 + row * 78 + near * 40) * scale;
    const seed = row * 1.7 + 0.6;
    const crest: Point[] = [];
    for (let px = -step; px <= width + step; px += step) {
      const across = (px - x) / length;
      // The first rows climb at his sides, as if he had just broken the surface.
      const climb = Math.min(1, Math.abs(px - x) / (420 * scale)) * (1 - near) * 0.6;
      crest.push([px, level - (waveHeight(across, t, seed) + climb) * size]);
    }
    const top = level - size * 1.4;
    const bottom = level + size * 0.6 + 170 * scale;

    ctx.save();
    trace(ctx, [...crest, [width + step, height + 9], [-step, height + 9]], true);
    ctx.clip();
    const water = ctx.createLinearGradient(0, top, 0, bottom);
    water.addColorStop(0, rgba(mixRgb(look.sea, look.foam, 0.2 - near * 0.1), 1));
    water.addColorStop(0.35, rgba(look.sea, 1));
    water.addColorStop(1, rgba(mixRgb(look.sea, [0, 3, 7], 0.75), 1));
    ctx.fillStyle = water;
    ctx.fillRect(0, top, width, height - top);
    drawFoam(ctx, crest, frame, scale, row);
    ctx.restore();

    drawCrest(ctx, crest, frame, scale, row);
    if (row < 3) drawSplash(ctx, small, frame, place, crest, row);
  }
}

/**
 * Foam on the face of a wave: torn, stretched cloud shapes that are densest just below the crest
 * and follow its slope. Drawn in upright slices, each slanted like its own bit of the crest.
 */
function drawFoam(ctx: Ctx, crest: Point[], { look, t }: ShadowFrame, scale: number, row: number) {
  const texture = foamTexture(look.foam);
  const deep = mix(130, 210, row / 4) * scale;
  const stretch = 1.15 * scale;
  const heights = crest.map(([, y]) => y);
  const highest = Math.min(...heights);
  const range = Math.max(1, Math.max(...heights) - highest);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < crest.length - 1; i++) {
    const [x, y] = crest[i] as Point;
    const [nextX, nextY] = crest[i + 1] as Point;
    const wide = nextX - x;
    const slice = wide / stretch;
    const from = (((i * slice + row * 83 + t * 6) % texture.width) + texture.width) % texture.width;
    const slope = Math.abs(nextY - y) / wide;
    const width = Math.min(slice, texture.width - from);
    ctx.save();
    ctx.transform(1, (nextY - y) / wide, 0, 1, x, y);
    const peak = 1 - (y - highest) / range;
    ctx.globalAlpha = Math.min(1, 0.16 + peak * 0.5 + slope * 0.25 + look.swell * 0.12);
    ctx.drawImage(texture, from, 0, width, texture.height, 0, 0, wide, deep);
    ctx.restore();
  }
  ctx.restore();
}

let foam: { key: string; canvas: HTMLCanvasElement } | null = null;

/** Squashed clouds in the colour of the foam, fading downwards. Remade when the colour changes. */
function foamTexture(color: Rgb): HTMLCanvasElement {
  const key = color.map(Math.round).join();
  if (foam?.key === key) return foam.canvas;
  const canvas = foam?.canvas ?? document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d') as Ctx;
  const fade = ctx.createLinearGradient(0, 0, 0, canvas.height);
  fade.addColorStop(0, rgba(color, 1));
  fade.addColorStop(0.1, rgba(color, 0.85));
  fade.addColorStop(0.3, rgba(color, 0.42));
  fade.addColorStop(0.6, rgba(color, 0.2));
  fade.addColorStop(1, rgba(color, 0));
  ctx.fillStyle = fade;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.globalCompositeOperation = 'destination-in';
  fillClouds(ctx, 256, 0, 30, { name: 'foam', flat: 0.5 });
  foam = { key, canvas };
  return canvas;
}

/** The lit foam along the top of a wave: brightest on the peaks, with spray flying off them. */
function drawCrest(ctx: Ctx, crest: Point[], { look, t }: ShadowFrame, scale: number, row: number) {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const heights = crest.map(([, y]) => y);
  const highest = Math.min(...heights);
  const range = Math.max(1, Math.max(...heights) - highest);
  crest.forEach(([x, y], i) => {
    const next = crest[i + 1];
    if (!next) return;
    const peak = 1 - (y - highest) / range;
    const patchy = 0.35 + 0.65 * noise(i * 3 + row * 91);
    const alpha = (0.08 + 0.7 * peak ** 2) * patchy * (0.5 + look.swell * 0.4);
    // A soft glow round the peaks, where the light catches the foam.
    if (peak > 0.6 && i % 3 === 0) {
      const wide = 46 * peak * scale;
      patch(ctx, [x, y], [wide, wide * 0.5], look.foam, 0.16 * peak * patchy);
    }
    ctx.lineWidth = Math.max(0.6, mix(1, 4, peak * patchy) * scale);
    ctx.strokeStyle = rgba(look.foam, alpha);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(...next);
    ctx.stroke();
    if (peak < 0.45) return;
    for (let drop = 0; drop < 3; drop++) {
      const seed = i * 7 + drop * 31 + row * 211;
      const rise = (noise(seed) + t * 0.25 * (0.5 + noise(seed + 1))) % 1;
      const up = rise * mix(20, 85, noise(seed + 2)) * peak * look.swell * scale;
      const size = mix(0.6, 2.2, noise(seed + 3)) * scale;
      ctx.fillStyle = rgba(look.foam, 0.75 * peak * (1 - rise));
      ctx.fillRect(x + (noise(seed + 4) - 0.3) * 40 * scale * rise, y - up, size, size);
    }
  });
  ctx.restore();
}

/** Bursts of spray along the wave, torn by the wind and thickest on its peaks. */
function drawSplash(
  ctx: Ctx,
  small: Ctx,
  frame: ShadowFrame,
  place: Place,
  crest: Point[],
  row: number,
) {
  const { look, t } = frame;
  const { x, scale } = place;
  const heights = crest.map(([, y]) => y);
  const highest = Math.min(...heights);
  const range = Math.max(1, Math.max(...heights) - highest);
  const level = highest + range / 2;
  const every = Math.max(
    1,
    Math.round((70 * scale) / ((crest[1]?.[0] ?? 1) - (crest[0]?.[0] ?? 0))),
  );
  const shift: [number, number, number] = [
    230 * scale,
    x + (t * 9 + row * 77) * scale,
    level - t * 16 * scale,
  ];
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  cloudLayer(ctx, small, shift, (layer, shrink) => {
    for (let i = 0; i < crest.length; i += every) {
      const [px, py] = crest[i] as Point;
      const peak = 1 - (py - highest) / range;
      // On the first row the sea also breaks against his sides.
      const beside = row === 0 ? Math.exp(-(((Math.abs(px - x) / scale - 330) / 130) ** 2)) : 0;
      const strong = Math.min(1, peak ** 1.5 * mix(0.8, 0.5, row / 2) + beside * 0.7);
      const beat = 0.8 + 0.2 * Math.sin(t * 0.7 + i);
      const tall = mix(30, 125, look.swell * strong * beat) * scale;
      patch(
        layer,
        [px * shrink, (py - tall * 0.12) * shrink],
        [105 * scale * shrink, tall * shrink],
        look.foam,
        0.8 * strong * mix(0.45, 1, look.swell),
      );
    }
  });
  ctx.restore();
}

/** Specks of spray and embers drifting up past him. */
export function drawSpecks(ctx: Ctx, { look, t }: ShadowFrame) {
  const { width, height } = ctx.canvas;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 60; i++) {
    const near = 0.35 + noise(i) * 0.65;
    const climb = (noise(i + 100) + t * 0.022 * near) % 1;
    const x = (noise(i + 200) + Math.sin(t * 0.4 + i) * 0.012) * width;
    const twinkle = 0.6 + 0.4 * Math.sin(t * 1.2 + i * 2.4);
    ctx.fillStyle = rgba(look.rim, 0.35 * near * twinkle * Math.sin(climb * Math.PI));
    ctx.beginPath();
    ctx.arc(x, height * (1 - climb), near * Math.max(0.8, height * 0.0018), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}
