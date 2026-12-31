/**
 * @module components/poseidonShadowDraw
 *
 * Draws one frame of Poseidon rising out of a storm: the sky and the light behind him
 * (`poseidonShadowSea`), his body (`poseidonShadowFigure`) with a lit edge round it, his eyes,
 * and the waves in front. Plain canvas code with no React.
 */
import {
  fillClouds,
  mixRgb,
  patch,
  rgba,
  trace,
  type Ctx,
  type Place,
  type Point,
} from './poseidonShadowBrush';
import type { ShadowFrame } from './poseidonShadowBrush';
import {
  drawEyes,
  drawFreeArm,
  drawHead,
  drawTorso,
  drawTridentArm,
  tridentTips,
} from './poseidonShadowFigure';
import { drawMist, drawSky, drawSpecks, drawWaves, jagged } from './poseidonShadowSea';
import type { ShadowLook } from './poseidonShadowLooks';

export type { ShadowFrame } from './poseidonShadowBrush';

/** Hidden canvases: his outline and the lit edge round it (as big as the scene), and clouds. */
export interface ShadowLayers {
  figure: Ctx;
  rim: Ctx;
  /** Smaller than the scene: clouds are soft anyway, and this is much quicker to draw. */
  clouds: Ctx;
}

/** Where he stands on the canvas, and how big he is. */
export function placeFigure(width: number, height: number, t: number): Place {
  // Big enough to loom, small enough that the trident stays on a narrow phone screen.
  const scale = Math.min(height / 1060, width / 900);
  return { scale, x: width / 2, y: height * 0.37 + Math.sin(t * 0.8) * 4 * scale };
}

/** Moves to his own units, with a very slight sway. */
function enterFigure(ctx: Ctx, { x, y, scale }: Place, t: number) {
  ctx.translate(x, y);
  ctx.rotate(Math.sin(t * 0.5) * 0.006);
  ctx.scale(scale, scale);
}

/**
 * Lights the edge of his outline. For each side, a nudged copy is cut out of his outline, and
 * the thin sliver that is left is drawn in the colour of the light behind him.
 */
function drawRim(ctx: Ctx, { figure, rim }: ShadowLayers, look: ShadowLook, place: Place) {
  const { width, height } = figure.canvas;
  const { x, scale } = place;
  const y = place.y - 60 * scale;
  const edge = Math.max(0.8, 2.6 * scale);
  const lit = rim.createRadialGradient(x, y, 60 * scale, x, y, 560 * scale);
  lit.addColorStop(0, rgba(look.rim, 0.95));
  lit.addColorStop(0.6, rgba(look.rim, 0.7));
  lit.addColorStop(1, rgba(look.rim, 0.15));
  ctx.save();
  ctx.globalAlpha = 0.35 + 0.65 * Math.min(1, look.detail * 2);
  for (const [shiftX, shiftY] of [
    [0, edge],
    [edge * 0.7, 0],
    [-edge * 0.7, 0],
  ] as Point[]) {
    rim.globalCompositeOperation = 'source-over';
    rim.clearRect(0, 0, width, height);
    rim.drawImage(figure.canvas, 0, 0);
    rim.globalCompositeOperation = 'destination-out';
    rim.drawImage(figure.canvas, shiftX, shiftY);
    rim.globalCompositeOperation = 'source-in';
    rim.fillStyle = lit;
    rim.fillRect(0, 0, width, height);
    ctx.drawImage(rim.canvas, 0, 0);
  }
  ctx.restore();
}

/** Draws him on the hidden canvas, then copies him into the scene with his lit edge. */
function drawFigure(ctx: Ctx, layers: ShadowLayers, { look, t }: ShadowFrame, place: Place) {
  const { figure } = layers;
  const { width, height } = figure.canvas;
  figure.clearRect(0, 0, width, height);
  figure.save();
  enterFigure(figure, place, t);
  drawTorso(figure, look, Math.sin(t * 1.1));
  drawTridentArm(figure, look);
  // The hand that says "stop" is nearest to the visitor, so then it goes over his hair.
  if (look.halt < 0.5) drawFreeArm(figure, look, t);
  drawHead(figure, look, t);
  if (look.halt >= 0.5) drawFreeArm(figure, look, t);
  figure.restore();
  // Rough, weathered skin. `source-atop` keeps it inside his outline.
  figure.save();
  figure.globalCompositeOperation = 'source-atop';
  figure.globalAlpha = 0.09 * look.detail;
  fillClouds(figure, 150 * place.scale, place.x, place.y, { name: 'foam' });
  figure.restore();

  ctx.drawImage(figure.canvas, 0, 0);
  drawRim(ctx, layers, look, place);
}

/** His eyes, and the sparks on the trident. */
function drawFire(ctx: Ctx, { look, t, stir }: ShadowFrame, place: Place) {
  ctx.save();
  enterFigure(ctx, place, t);
  ctx.globalCompositeOperation = 'lighter';
  drawEyes(ctx, look, Math.min(1, look.eyes + stir * 0.35));
  if (look.charge > 0.02) {
    const [left, middle, right] = tridentTips(look) as [Point, Point, Point];
    for (const tip of [left, middle, right]) patch(ctx, tip, [60, 60], look.eye, 0.6 * look.charge);
    const beat = Math.floor(t * 5);
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = rgba(mixRgb(look.rim, [255, 255, 255], 0.3), 0.8 * look.charge);
    trace(ctx, jagged(left, middle, 30, beat, 5));
    ctx.stroke();
    trace(ctx, jagged(middle, right, 30, beat + 20, 5));
    ctx.stroke();
  }
  ctx.restore();
}

/** Draws one whole frame onto `ctx`. */
export function drawShadowFrame(ctx: Ctx, layers: ShadowLayers, frame: ShadowFrame) {
  const { width, height } = ctx.canvas;
  const place = placeFigure(width, height, frame.t);
  ctx.clearRect(0, 0, width, height);
  drawSky(ctx, layers.clouds, frame, place);
  drawFigure(ctx, layers, frame, place);
  drawFire(ctx, frame, place);
  drawMist(ctx, layers.clouds, frame, place);
  drawWaves(ctx, layers.clouds, frame, place);
  drawSpecks(ctx, frame);
}
