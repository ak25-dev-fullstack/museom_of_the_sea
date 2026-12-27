/**
 * @module components/poseidonShadowDraw
 *
 * Draws one frame of Poseidon's shadow in deep water: the light and sunbeams behind him, his
 * outline, his eyes, and specks drifting past. Plain canvas code with no React. The background
 * stays transparent, so the colours of `PoseidonMoodBackdrop` show through.
 */
import { mix, type Rgb, type ShadowLook } from './poseidonShadowLooks';

type Point = [number, number];
type Ctx = CanvasRenderingContext2D;

/** Everything one frame needs. */
export interface ShadowFrame {
  look: ShadowLook;
  /** Water time in seconds. It runs faster when he is angrier. */
  t: number;
  /** 0 to 1: how much he is stirring because he is thinking of an answer. */
  stir: number;
  /** 0 to 1: how bright the lightning is right now. */
  flash: number;
  /** Changes with every strike, so each bolt has its own shape. */
  strike: number;
}

/** Hidden canvases, the same size as the scene: his outline, and the lit edge round it. */
export interface ShadowLayers {
  figure: Ctx;
  rim: Ctx;
}

const rgba = ([r, g, b]: Rgb, alpha: number) =>
  `rgba(${Math.round(r)}, ${Math.round(g)}, ${Math.round(b)}, ${Math.max(0, Math.min(1, alpha))})`;

const lerpPoint = (a: Point, b: Point, k: number): Point => [
  mix(a[0], b[0], k),
  mix(a[1], b[1], k),
];

/** A repeatable "random" number from 0 to 1, so he keeps the same hair in every frame. */
const noise = (seed: number) => {
  const n = Math.sin(seed * 127.1) * 43758.5453;
  return n - Math.floor(n);
};

/** A smooth curve through some points (Catmull-Rom), as a list of closely spaced points. */
function curve(points: Point[], steps: number): Point[] {
  const at = (i: number) => points[Math.max(0, Math.min(points.length - 1, i))] as Point;
  const result: Point[] = [];
  for (let i = 0; i < points.length - 1; i++) {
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
  result.push(at(points.length - 1));
  return result;
}

/** Fills a curved shape that changes width along its length: an arm, a lock of hair. */
function taper(ctx: Ctx, points: Point[], widths: number[], steps = 5) {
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
  ctx.beginPath();
  [...left, ...right.reverse()].forEach(([x, y], i) =>
    i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y),
  );
  ctx.closePath();
  ctx.fill();
}

/** One lock of hair or beard, waving in the current. Angles are in radians; 0 points right. */
function lock(
  ctx: Ctx,
  root: Point,
  angles: [number, number],
  length: number,
  width: number,
  wave: { t: number; phase: number; size: number },
) {
  const parts = 6;
  const points: Point[] = [root];
  let [x, y] = root;
  for (let i = 1; i <= parts; i++) {
    const k = i / parts;
    const sway = Math.sin(wave.t * 1.5 + wave.phase - i * 0.85) * wave.size * k;
    const angle = mix(angles[0], angles[1], k) + sway;
    x += (Math.cos(angle) * length) / parts;
    y += (Math.sin(angle) * length) / parts;
    points.push([x, y]);
  }
  taper(ctx, points, [width, width * 0.85, width * 0.45, 1], 3);
}

/*
 * He is drawn in his own units: the base of his neck is (0, 0), up is negative, his shoulders
 * are about 540 across. `placeFigure` scales that to the screen.
 */

/** Where he stands on the canvas, and how big he is. */
export function placeFigure(width: number, height: number, look: ShadowLook, t: number) {
  // Big enough to loom, small enough that the trident stays on a narrow phone screen.
  const scale = Math.min(height / 860, width / 830);
  return {
    scale,
    x: width / 2,
    y: height * 0.47 + (look.sink * 540 + Math.sin(t * 0.8) * 6) * scale,
  };
}

function drawTorso(ctx: Ctx, breath: number) {
  const s = 1 + breath * 0.012;
  ctx.beginPath();
  ctx.moveTo(-44, -90);
  ctx.bezierCurveTo(-50, -40, -80, -22, -150 * s, -6);
  ctx.bezierCurveTo(-215 * s, 4, -262 * s, 30, -268 * s, 92);
  ctx.bezierCurveTo(-262 * s, 150, -226, 190, -206, 240);
  ctx.bezierCurveTo(-180, 330, -168, 400, -176, 760);
  ctx.lineTo(176, 760);
  ctx.bezierCurveTo(168, 400, 180, 330, 206, 240);
  ctx.bezierCurveTo(226, 190, 262 * s, 150, 268 * s, 92);
  ctx.bezierCurveTo(262 * s, 30, 215 * s, 4, 150 * s, -6);
  ctx.bezierCurveTo(80, -22, 50, -40, 44, -90);
  ctx.closePath();
  ctx.fill();
}

function drawHead(ctx: Ctx, look: ShadowLook, t: number) {
  // Skull, narrowing to the jaw.
  ctx.beginPath();
  ctx.moveTo(0, -204);
  ctx.bezierCurveTo(44, -204, 60, -170, 56, -130);
  ctx.bezierCurveTo(54, -92, 34, -58, 0, -50);
  ctx.bezierCurveTo(-34, -58, -54, -92, -56, -130);
  ctx.bezierCurveTo(-60, -170, -44, -204, 0, -204);
  ctx.fill();

  // Hair: hangs past his shoulders when calm, streams outwards when he is furious.
  const strands = 13;
  for (const side of [-1, 1]) {
    for (let i = 0; i < strands; i++) {
      const k = i / (strands - 1);
      const seed = i + (side > 0 ? 40 : 0);
      const start = mix(0.15, 1.1, k) - look.hairLift * 0.45;
      const hanging = mix(1.25, 1.75, noise(seed));
      const lifted = mix(-0.4, 1, k) + (noise(seed + 9) - 0.5) * 0.35;
      const end = mix(hanging, lifted, look.hairLift);
      const flip = (angle: number) => (side > 0 ? angle : Math.PI - angle);
      lock(
        ctx,
        [side * mix(38, 44, k), mix(-158, -84, k)],
        [flip(start), flip(end)],
        mix(130, 215, noise(seed + 3)) * (1 + look.hairLift * 0.1),
        mix(22, 32, noise(seed + 5)),
        { t, phase: noise(seed + 7) * 6, size: 0.3 + look.hairLift * 0.2 },
      );
    }
  }

  // Beard: a full shape down to his chest, ending in separate locks.
  ctx.beginPath();
  ctx.moveTo(-54, -122);
  ctx.bezierCurveTo(-66, -50, -50, 20, 0, 60);
  ctx.bezierCurveTo(50, 20, 66, -50, 54, -122);
  ctx.closePath();
  ctx.fill();

  // Crown: a band with seven tall points, longest in the middle, fanning outwards.
  ctx.beginPath();
  ctx.moveTo(-60, -158);
  ctx.quadraticCurveTo(0, -140, 60, -158);
  const points = 7;
  for (let i = 0; i < points; i++) {
    const k = 1 - i / (points - 1);
    const across = (k - 0.5) * 2;
    const tall = 104 - Math.abs(across) * 40 - (i % 2 === 0 ? 0 : 30);
    const base = across * 60;
    const y = -186 + Math.abs(across) * 14;
    ctx.lineTo(base + 10, y);
    ctx.quadraticCurveTo(base + across * 5, y - tall * 0.4, base + across * 26, y - tall);
    ctx.quadraticCurveTo(base + across * 3 - 2, y - tall * 0.4, base - 10, y);
  }
  ctx.closePath();
  ctx.fill();
}

/** Faint strands of light down his beard, which would otherwise vanish against his chest. */
function drawBeardLight(ctx: Ctx, look: ShadowLook, t: number) {
  ctx.lineCap = 'round';
  ctx.lineWidth = 2;
  for (let i = 0; i < 9; i++) {
    const across = i / 4 - 1;
    const sway = Math.sin(t * 1.2 + i * 0.7) * 7;
    const end = 118 - Math.abs(across) * 74;
    ctx.strokeStyle = rgba(look.rim, 0.2 - Math.abs(across) * 0.06);
    ctx.beginPath();
    ctx.moveTo(across * 40, -78 + Math.abs(across) * -14);
    ctx.bezierCurveTo(across * 66, -30, across * 58 + sway, 20, across * 26 + sway, end);
    ctx.stroke();
  }
}

/** Where his hands are and how the trident is held, for this look. */
function pose(look: ShadowLook) {
  const raise = Math.max(0, look.trident);
  const droop = Math.max(0, -look.trident);
  return {
    elbow: lerpPoint([318, 236], [386, 66], raise),
    hand: lerpPoint([372, 118 + droop * 200], [384, -104], raise),
    tilt: raise * 0.16 + droop * 0.5,
    /** From his hand to the crossbar of the trident. */
    above: mix(250, 112, raise),
  };
}

function drawArms(ctx: Ctx, look: ShadowLook, t: number) {
  const { elbow, hand } = pose(look);
  taper(ctx, [[130, 84], [225, 88], elbow], [90, 132, 74]);
  taper(ctx, [elbow, lerpPoint(elbow, hand, 0.4), hand], [76, 78, 40]);
  ctx.beginPath();
  ctx.arc(elbow[0], elbow[1], 37, 0, Math.PI * 2);
  ctx.ellipse(hand[0], hand[1], 27, 31, 0, 0, Math.PI * 2);
  ctx.fill();

  const otherElbow = lerpPoint([-306, 250], [-388, 74], look.reach);
  const otherHand = lerpPoint([-292, 420], [-440, -96], look.reach);
  taper(ctx, [[-130, 84], [-225, 88], otherElbow], [90, 132, 74]);
  taper(ctx, [otherElbow, lerpPoint(otherElbow, otherHand, 0.4), otherHand], [76, 78, 36]);
  ctx.beginPath();
  ctx.arc(otherElbow[0], otherElbow[1], 37, 0, Math.PI * 2);
  ctx.ellipse(otherHand[0], otherHand[1], 24, 28, 0, 0, Math.PI * 2);
  ctx.fill();

  // Fingers, spreading as he throws the hand out.
  const forward = Math.atan2(otherHand[1] - otherElbow[1], otherHand[0] - otherElbow[0]);
  for (let i = 0; i < 5; i++) {
    const spread = (i - 2) * mix(0.12, 0.42, look.reach) + Math.sin(t + i) * 0.04;
    const length = (i === 4 ? 46 : 66 - Math.abs(i - 1.5) * 6) * mix(0.7, 1, look.reach);
    const a = forward + spread;
    const root: Point = [otherHand[0] + Math.cos(a) * 14, otherHand[1] + Math.sin(a) * 14];
    const bend = a + 0.25;
    const knuckle: Point = [
      root[0] + Math.cos(a) * length * 0.55,
      root[1] + Math.sin(a) * length * 0.55,
    ];
    const tip: Point = [
      knuckle[0] + Math.cos(bend) * length * 0.5,
      knuckle[1] + Math.sin(bend) * length * 0.5,
    ];
    taper(ctx, [root, knuckle, tip], [17, 14, 4], 3);
  }
}

/** The points of the trident, in his units. */
function tridentTips(look: ShadowLook): Point[] {
  const { hand, tilt, above } = pose(look);
  return (
    [
      [-62, 104],
      [0, 138],
      [62, 104],
    ] as Point[]
  ).map(([across, along]) => [
    hand[0] + Math.sin(tilt) * (above + along) + Math.cos(tilt) * across,
    hand[1] - Math.cos(tilt) * (above + along) + Math.sin(tilt) * across,
  ]);
}

function drawTrident(ctx: Ctx, look: ShadowLook) {
  const { hand, tilt, above } = pose(look);
  ctx.save();
  ctx.translate(hand[0], hand[1]);
  ctx.rotate(tilt);
  // Shaft, with a collar under the head.
  ctx.fillRect(-6.5, -above, 13, above + 620);
  ctx.fillRect(-12, -above - 4, 24, 18);
  ctx.translate(0, -above);
  // Outer prongs: one crescent, thick in the middle, sweeping up into two points.
  ctx.beginPath();
  ctx.moveTo(0, 8);
  ctx.bezierCurveTo(-52, 4, -76, -34, -62, -104);
  ctx.bezierCurveTo(-52, -52, -36, -26, 0, -20);
  ctx.bezierCurveTo(36, -26, 52, -52, 62, -104);
  ctx.bezierCurveTo(76, -34, 52, 4, 0, 8);
  ctx.fill();
  // Barbs on the outer points.
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * 62, -104);
    ctx.lineTo(side * 84, -58);
    ctx.lineTo(side * 64, -66);
    ctx.lineTo(side * 48, -58);
    ctx.fill();
  }
  // Middle prong, with a leaf-shaped blade.
  ctx.fillRect(-5, -92, 10, 92);
  ctx.beginPath();
  ctx.moveTo(0, -138);
  ctx.lineTo(19, -84);
  ctx.lineTo(0, -94);
  ctx.lineTo(-19, -84);
  ctx.fill();
  ctx.restore();
}

/** Bowing lowers the head and tips it forward, so it looks shorter from the front. */
function enterHeadSpace(ctx: Ctx, bow: number) {
  ctx.translate(-10 * bow, 34 * bow);
  ctx.rotate(-0.1 * bow);
  ctx.scale(1, 1 - 0.14 * bow);
}

/** The light behind him, and the sunbeams that fan down from the surface. */
function drawLight(ctx: Ctx, frame: ShadowFrame, place: ReturnType<typeof placeFigure>) {
  const { look, t, stir, flash } = frame;
  const { width, height } = ctx.canvas;
  const strength = look.light * (1 + 0.25 * stir + 0.05 * Math.sin(t * 1.3)) + flash * 0.35;
  const y = place.y - 90 * place.scale;
  const size = 640 * place.scale;

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const beams = 9;
  for (let i = 0; i < beams; i++) {
    const angle = Math.PI / 2 + (i / (beams - 1) - 0.5) * 2 + Math.sin(t * 0.13 + i * 2.1) * 0.07;
    const spread = 0.028 + 0.05 * noise(i + 60);
    const shimmer = 0.55 + 0.45 * Math.sin(t * 0.45 + i * 1.7);
    const from: Point = [width / 2, -height * 0.35];
    const reach = height * 1.45;
    const beam = ctx.createLinearGradient(
      from[0],
      from[1],
      from[0] + Math.cos(angle) * reach,
      from[1] + Math.sin(angle) * reach,
    );
    beam.addColorStop(0.2, rgba(look.rim, 0.075 * strength * shimmer));
    beam.addColorStop(0.9, rgba(look.glow, 0));
    ctx.fillStyle = beam;
    // Several widths on top of each other give each beam a soft edge.
    for (const wide of [1, 0.86, 0.72, 0.58, 0.44, 0.3, 0.16]) {
      ctx.beginPath();
      ctx.moveTo(...from);
      for (const a of [angle - spread * wide, angle + spread * wide]) {
        ctx.lineTo(from[0] + Math.cos(a) * reach, from[1] + Math.sin(a) * reach);
      }
      ctx.fill();
    }
  }

  const halo = ctx.createRadialGradient(place.x, y, 0, place.x, y, size);
  halo.addColorStop(0, rgba(look.glow, 0.95 * strength));
  halo.addColorStop(0.3, rgba(look.glow, 0.5 * strength));
  halo.addColorStop(0.65, rgba(look.glow, 0.14 * strength));
  halo.addColorStop(1, rgba(look.glow, 0));
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, width, height);
  ctx.restore();
}

/** A jagged line between two points, for lightning and sparks. */
function jagged(ctx: Ctx, from: Point, to: Point, size: number, seed: number, parts: number) {
  ctx.beginPath();
  ctx.moveTo(...from);
  for (let i = 1; i < parts; i++) {
    const [x, y] = lerpPoint(from, to, i / parts);
    ctx.lineTo(x + (noise(seed + i) - 0.5) * size, y + (noise(seed + i + 50) - 0.5) * size * 0.6);
  }
  ctx.lineTo(...to);
}

/**
 * Lightning behind him, in the empty space beside the messages. Narrow screens have no such
 * space, so there only the light behind him flashes.
 */
function drawLightning(ctx: Ctx, { look, flash, strike }: ShadowFrame) {
  if (flash < 0.02) return;
  const { width, height } = ctx.canvas;
  if (width < height * 1.3) return;
  const x = width * (strike % 2 === 0 ? 0.09 : 0.92);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineJoin = 'round';
  const end: Point = [x + (noise(strike) - 0.5) * width * 0.12, height * 0.66];
  for (const [lineWidth, alpha] of [
    [height * 0.02, 0.12],
    [height * 0.008, 0.3],
    [height * 0.0028, 0.95],
  ] as Point[]) {
    ctx.lineWidth = lineWidth;
    ctx.strokeStyle = rgba(look.rim, alpha * flash);
    jagged(ctx, [x, 0], end, width * 0.05, strike * 13, 13);
    ctx.stroke();
    const fork = lerpPoint([x, 0], end, 0.45);
    jagged(ctx, fork, [fork[0] + width * 0.07, height * 0.52], width * 0.03, strike * 17, 6);
    ctx.stroke();
  }
  ctx.restore();
}

/** Draws his outline on the hidden canvas, fades it into the deep, and lights its top edge. */
function drawFigure(
  { figure, rim }: ShadowLayers,
  { look, t }: ShadowFrame,
  place: ReturnType<typeof placeFigure>,
) {
  const { width, height } = figure.canvas;
  figure.clearRect(0, 0, width, height);
  figure.save();
  figure.translate(place.x, place.y);
  figure.rotate(Math.sin(t * 0.5) * 0.008);
  figure.scale(place.scale, place.scale);
  figure.fillStyle = rgba(look.body, 1);
  drawTorso(figure, Math.sin(t * 1.1));
  drawTrident(figure, look);
  drawArms(figure, look, t);
  figure.save();
  enterHeadSpace(figure, look.bow);
  drawHead(figure, look, t);
  figure.restore();
  figure.restore();

  // The rim is what is left of a lit copy once the same shape, nudged down, is cut out of it.
  const edge = Math.max(1, 3.2 * place.scale);
  rim.clearRect(0, 0, width, height);
  rim.drawImage(figure.canvas, 0, 0);
  rim.globalCompositeOperation = 'destination-out';
  rim.drawImage(figure.canvas, 0, edge);
  rim.globalCompositeOperation = 'source-in';
  const lit = rim.createRadialGradient(
    place.x,
    place.y - 160 * place.scale,
    0,
    place.x,
    place.y - 160 * place.scale,
    560 * place.scale,
  );
  lit.addColorStop(0, rgba(look.rim, 0.85));
  lit.addColorStop(1, rgba(look.rim, 0.25));
  rim.fillStyle = lit;
  rim.fillRect(0, 0, width, height);
  rim.globalCompositeOperation = 'source-over';
  figure.drawImage(rim.canvas, 0, 0);

  figure.save();
  figure.translate(place.x, place.y);
  figure.scale(place.scale, place.scale);
  enterHeadSpace(figure, look.bow);
  drawBeardLight(figure, look, t);
  figure.restore();

  const deep = figure.createLinearGradient(0, height * 0.55, 0, height * 0.95);
  deep.addColorStop(0, 'rgba(0, 0, 0, 0)');
  deep.addColorStop(1, 'rgba(0, 0, 0, 1)');
  figure.globalCompositeOperation = 'destination-out';
  figure.fillStyle = deep;
  figure.fillRect(0, 0, width, height);
  figure.globalCompositeOperation = 'source-over';
}

/** Copies him into the scene in thin strips, each shifted a little, so water seems to bend him. */
function copyThroughWater(ctx: Ctx, source: HTMLCanvasElement, frame: ShadowFrame, scale: number) {
  const { width, height } = ctx.canvas;
  const strip = 3;
  for (let y = 0; y < height; y += strip) {
    const depth = y / scale;
    const shift =
      (Math.sin(depth * 0.021 + frame.t * 1.6) * 2.4 + Math.sin(depth * 0.057 - frame.t * 2.3)) *
      frame.look.wobble *
      scale;
    const size = Math.min(strip, height - y);
    ctx.drawImage(source, 0, y, width, size, shift, y, width, size);
  }
}

/** His eyes, and the sparks on the trident. */
function drawFire(ctx: Ctx, frame: ShadowFrame, place: ReturnType<typeof placeFigure>) {
  const { look, t, stir } = frame;
  ctx.save();
  ctx.translate(place.x, place.y);
  ctx.scale(place.scale, place.scale);
  ctx.globalCompositeOperation = 'lighter';

  const eyes = Math.min(1, look.eyes + stir * 0.35 * (1 - look.bow));
  if (eyes > 0.02) {
    ctx.save();
    enterHeadSpace(ctx, look.bow);
    for (const side of [-1, 1]) {
      const x = side * 23;
      const y = -126;
      const halo = ctx.createRadialGradient(x, y, 0, x, y, 34);
      halo.addColorStop(0, rgba(look.eye, 0.4 * eyes));
      halo.addColorStop(1, rgba(look.eye, 0));
      ctx.fillStyle = halo;
      ctx.fillRect(x - 34, y - 34, 68, 68);
      // Slanted slits: the inner corner is lower, which reads as a frown.
      ctx.fillStyle = rgba(look.eye, 0.75 * eyes);
      ctx.beginPath();
      ctx.moveTo(x - side * 13, y + 5);
      ctx.quadraticCurveTo(x + side * 2, y - 6, x + side * 15, y - 6);
      ctx.quadraticCurveTo(x + side * 4, y + 6, x - side * 13, y + 5);
      ctx.fill();
    }
    ctx.restore();
  }

  if (look.charge > 0.02) {
    const tips = tridentTips(look);
    for (const [x, y] of tips) {
      const glow = ctx.createRadialGradient(x, y, 0, x, y, 60);
      glow.addColorStop(0, rgba(look.eye, 0.6 * look.charge));
      glow.addColorStop(1, rgba(look.eye, 0));
      ctx.fillStyle = glow;
      ctx.fillRect(x - 60, y - 60, 120, 120);
    }
    const [left, middle, right] = tips as [Point, Point, Point];
    const beat = Math.floor(t * 5);
    ctx.lineWidth = 3;
    ctx.strokeStyle = rgba(look.rim, 0.7 * look.charge);
    jagged(ctx, left, middle, 30, beat, 5);
    ctx.stroke();
    jagged(ctx, middle, right, 30, beat + 20, 5);
    ctx.stroke();
  }
  ctx.restore();
}

/** Specks of light drifting up through the water. */
function drawSpecks(ctx: Ctx, { look, t }: ShadowFrame) {
  const { width, height } = ctx.canvas;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 70; i++) {
    const near = 0.35 + noise(i) * 0.65;
    const climb = (noise(i + 100) + t * 0.022 * near) % 1;
    const x = (noise(i + 200) + Math.sin(t * 0.4 + i) * 0.012) * width;
    const twinkle = 0.6 + 0.4 * Math.sin(t * 1.2 + i * 2.4);
    ctx.fillStyle = rgba(look.rim, 0.42 * near * twinkle * Math.sin(climb * Math.PI));
    ctx.beginPath();
    ctx.arc(x, height * (1 - climb), near * Math.max(1, height * 0.0028), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/** Draws one whole frame onto `ctx`. */
export function drawShadowFrame(ctx: Ctx, layers: ShadowLayers, frame: ShadowFrame) {
  const { width, height } = ctx.canvas;
  const place = placeFigure(width, height, frame.look, frame.t);
  ctx.clearRect(0, 0, width, height);
  drawLight(ctx, frame, place);
  drawLightning(ctx, frame);
  drawFigure(layers, frame, place);
  copyThroughWater(ctx, layers.figure.canvas, frame, place.scale);
  drawFire(ctx, frame, place);
  drawSpecks(ctx, frame);
}
