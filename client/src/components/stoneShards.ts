/**
 * @module components/stoneShards
 *
 * How the stone breaks. The cracks run along the edges of the pieces, so the stone falls apart
 * exactly where it cracked. Points are in percent of the screen.
 */
type Point = readonly [x: number, y: number];

const CENTRE: Point = [50, 46];
/** The direction of each crack in degrees. Uneven, so it does not look like a star. */
const ANGLES = [8, 41, 67, 104, 139, 163, 201, 236, 262, 301, 334];
/** How far from the centre each crack meets the ring of cracks around it. */
const RING = [19, 25, 16, 23, 18, 26, 17, 24, 20, 27, 18];
/** How far each crack bends sideways, in degrees. */
const BENDS = [7, -6, 8, -5, 6, -8, 5, -7, 8, -5, 6];
/** Past the corners of the screen. */
const EDGE = 95;

function pointAt(angle: number, distance: number): Point {
  const radians = (angle * Math.PI) / 180;
  return [CENTRE[0] + Math.cos(radians) * distance, CENTRE[1] + Math.sin(radians) * distance];
}

const rays = ANGLES.map((angle, i) => {
  const ring = RING[i]!;
  const bend = BENDS[i]!;
  return {
    near: pointAt(angle + bend * 2, ring * 0.5),
    ring: pointAt(angle, ring),
    far: pointAt(angle + bend, ring + 22),
    edge: pointAt(angle, EDGE),
  };
});

const toPath = (points: readonly Point[]) =>
  points.map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${x.toFixed(1)} ${y.toFixed(1)}`).join(' ');

/** The cracks after the first tap: a few long ones. */
export const FIRST_CRACKS = rays
  .filter((_, i) => i % 3 === 0)
  .map((ray) => toPath([CENTRE, ray.near, ray.ring, ray.far]))
  .join(' ');

/** The cracks after the second tap: all of them, right to the edge of the screen. */
export const ALL_CRACKS = [
  ...rays.map((ray) => toPath([CENTRE, ray.near, ray.ring, ray.far, ray.edge])),
  `${toPath(rays.map((ray) => ray.ring))} Z`,
].join(' ');

export interface Shard {
  /** A CSS `clip-path` that cuts the piece out of the whole stone. */
  clipPath: string;
  /** The middle of the piece, which it spins around. */
  origin: string;
  /** How far it is thrown sideways, in vw. */
  drift: number;
  /** How far it turns as it falls, in degrees. */
  spin: number;
  /** Wait before it falls, in ms. */
  delay: number;
}

function createShard(points: readonly Point[], index: number): Shard {
  // Points far off the screen would put the middle of the piece out of sight.
  const onScreen = (value: number) => Math.min(100, Math.max(0, value));
  const x = points.reduce((sum, point) => sum + onScreen(point[0]), 0) / points.length;
  const y = points.reduce((sum, point) => sum + onScreen(point[1]), 0) / points.length;
  return {
    clipPath: `polygon(${points.map((p) => `${p[0].toFixed(1)}% ${p[1].toFixed(1)}%`).join(', ')})`,
    origin: `${x.toFixed(1)}% ${y.toFixed(1)}%`,
    drift: Math.round((x - CENTRE[0]) * 0.35),
    spin: (index % 2 === 0 ? 1 : -1) * (14 + ((index * 17) % 30)),
    delay: (index * 53) % 240,
  };
}

/** Every piece of the stone. Together they cover the whole screen. */
export const SHARDS: readonly Shard[] = rays.flatMap((ray, i) => {
  const next = rays[(i + 1) % rays.length]!;
  return [
    createShard([CENTRE, ray.near, ray.ring, next.ring, next.near], i * 2),
    createShard([ray.ring, ray.far, ray.edge, next.edge, next.far, next.ring], i * 2 + 1),
  ];
});
