/**
 * @module components/poseidonShadowFigure
 *
 * Poseidon himself: his body, arms, hands, head and trident. Each part is a dark shape first,
 * then soft patches of light for the muscles and dark lines for the folds between them. How much
 * of that can be seen is up to `look.detail`, so a calm Poseidon stays a shadow.
 *
 * He is drawn in his own units: the base of his neck is (0, 0), up is negative, and his shoulders
 * are about 600 across. The arms are both drawn as the arm on the right; the other is mirrored.
 */
import { mix, type Rgb, type ShadowLook } from './poseidonShadowLooks';
import {
  curve,
  lerpPoint,
  mixRgb,
  noise,
  patch,
  rgba,
  taper,
  trace,
  type Ctx,
  type Point,
} from './poseidonShadowBrush';

const BLACK: Rgb = [0, 0, 0];

/** A dark fold with a thin lit edge below it, like the line under a muscle. */
function fold(ctx: Ctx, look: ShadowLook, points: Point[], width: number, strength = 1) {
  const line = curve(points, 6);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  trace(ctx, line);
  for (const [wide, alpha] of [
    [2.6, 0.16],
    [1.5, 0.26],
    [0.7, 0.45],
  ] as Point[]) {
    ctx.lineWidth = width * wide;
    ctx.strokeStyle = rgba(BLACK, alpha * strength * Math.min(1, look.detail * 1.7));
    ctx.stroke();
  }
}

/** One muscle: light from above on its upper side, shade underneath. */
function muscle(ctx: Ctx, look: ShadowLook, at: Point, size: Point, turn = 0, strength = 1) {
  const light = look.detail * strength;
  patch(ctx, at, size, look.skin, 0.5 * light, turn);
  const up: Point = [
    at[0] + Math.sin(turn) * size[1] * 0.38,
    at[1] - Math.cos(turn) * size[1] * 0.38,
  ];
  patch(ctx, up, [size[0] * 0.7, size[1] * 0.42], look.skin, 0.55 * light, turn);
}

/** Fills a shape, draws `inside` clipped to it, then lights its edge, or only part of it. */
function part(ctx: Ctx, look: ShadowLook, outline: Point[], inside: () => void, edge?: Point[]) {
  trace(ctx, outline, true);
  ctx.fillStyle = rgba(look.body, 1);
  ctx.fill();
  ctx.save();
  ctx.clip();
  inside();
  // The edge keeps an arm apart from the chest behind it.
  trace(ctx, edge ?? outline, !edge);
  ctx.lineJoin = 'round';
  ctx.lineWidth = 7;
  ctx.strokeStyle = rgba(BLACK, 0.35 * look.detail);
  ctx.stroke();
  ctx.lineWidth = 2.4;
  ctx.strokeStyle = rgba(look.skin, 0.55 * look.detail);
  ctx.stroke();
  ctx.restore();
}

/** Runs `draw` for the right side, then mirrored for the left. */
function bothSides(ctx: Ctx, draw: (side: number) => void) {
  for (const side of [1, -1]) {
    ctx.save();
    ctx.scale(side, 1);
    draw(side);
    ctx.restore();
  }
}

export function drawTorso(ctx: Ctx, look: ShadowLook, breath: number) {
  const s = 1 + breath * 0.01;
  // Neck, sloping neck muscles, shoulder, wide back, narrow waist, then torn cloth in the sea.
  const right: Point[] = [
    [54, -100],
    [70, -72],
    [112, -46],
    [172 * s, -20],
    [226 * s, 14],
    [242 * s, 74],
    [222 * s, 140],
    [214 * s, 196],
    [196 * s, 256],
    [172, 318],
    [162, 366],
    [178, 398],
    [198, 410],
    [190, 436],
    [226, 462],
    [224, 520],
    [250, 700],
  ];
  const left = right.map(([x, y]): Point => [-x, y]).reverse();
  part(ctx, look, [...curve(right, 5), ...curve(left, 5)], () => {
    bothSides(ctx, () => {
      // Neck muscles and collarbone.
      muscle(ctx, look, [92, -14], [92, 30], 0.3, 0.8);
      fold(
        ctx,
        look,
        [
          [22, 24],
          [84, 12],
          [150, 14],
          [196, 2],
        ],
        4,
        0.8,
      );
      muscle(ctx, look, [112, 8], [74, 9], -0.06, 0.8);
      // Chest: one broad plate with its lower edge curving up to the armpit.
      muscle(ctx, look, [104 * s, 82], [112, 70], -0.1, 1.15);
      muscle(ctx, look, [64, 112], [60, 40], 0.1, 0.55);
      patch(ctx, [110, 172], [112, 20], BLACK, 0.55 * look.detail, -0.18);
      fold(
        ctx,
        look,
        [
          [9, 146],
          [56, 164],
          [118, 158],
          [172, 128],
          [204, 84],
        ],
        6,
      );
      // Ribs and the muscles that grip them.
      for (let i = 0; i < 4; i++) {
        const y = 186 + i * 33;
        const x = 146 - i * 7;
        muscle(ctx, look, [x, y], [34, 13], 0.6, 0.6 - i * 0.08);
        fold(
          ctx,
          look,
          [
            [x - 30, y + 2],
            [x - 4, y + 19],
            [x + 24, y + 18],
          ],
          2.6,
          0.45,
        );
      }
      // The wide back muscle, seen from the front.
      muscle(ctx, look, [198, 190], [20, 76], 0.2, 0.6);
      fold(
        ctx,
        look,
        [
          [200, 128],
          [182, 190],
          [164, 262],
          [148, 326],
        ],
        4,
        0.6,
      );
      // Stomach.
      for (let i = 0; i < 4; i++) {
        const y = 196 + i * 46;
        const wide = 38 - i * 2;
        muscle(ctx, look, [37, y], [wide, 24], -0.05, 0.85 - i * 0.1);
        fold(
          ctx,
          look,
          [
            [6, y + 23],
            [38, y + 27],
            [70 - i * 2, y + 18],
          ],
          3,
          0.6,
        );
      }
      fold(
        ctx,
        look,
        [
          [84, 168],
          [80, 236],
          [78, 300],
          [58, 384],
        ],
        4,
        0.6,
      );
      muscle(ctx, look, [112, 340], [32, 48], -0.3, 0.7);
      fold(
        ctx,
        look,
        [
          [150, 340],
          [118, 378],
          [62, 412],
        ],
        5,
        0.8,
      );
      // Torn cloth.
      for (let i = 0; i < 6; i++) {
        const x = 12 + i * 34;
        fold(
          ctx,
          look,
          [
            [x, 402],
            [x + 12, 440],
            [x + 4 + i * 5, 520],
          ],
          5,
          0.7,
        );
        muscle(ctx, look, [x + 18, 428], [9, 40], -0.1, 0.4);
      }
    });
    fold(
      ctx,
      look,
      [
        [0, 30],
        [1, 92],
        [0, 152],
      ],
      5,
    );
    fold(
      ctx,
      look,
      [
        [0, 152],
        [2, 260],
        [0, 392],
      ],
      4,
      0.9,
    );
    // Under his beard and chin it is always dark.
    patch(ctx, [0, -20], [120, 70], BLACK, 0.7 * look.detail);
  });
}

/** Where one arm is. All of it as if it were the arm on the right. */
interface ArmPose {
  elbow: Point;
  wrist: Point;
}

const SHOULDER: Point = [222, 82];

/** Draws in the space of one bone: x runs from its start to its end, y across it. */
function alongBone(ctx: Ctx, from: Point, to: Point, normal: number, draw: () => void) {
  ctx.save();
  ctx.translate(...from);
  ctx.rotate(Math.atan2(to[1] - from[1], to[0] - from[0]));
  ctx.scale(Math.hypot(to[0] - from[0], to[1] - from[1]) / normal, 1);
  draw();
  ctx.restore();
}

function drawArm(ctx: Ctx, look: ShadowLook, { elbow, wrist }: ArmPose) {
  // Forearm first, so the upper arm overlaps it at the elbow. Negative y is the outer side.
  const turn = Math.atan2(wrist[1] - elbow[1], wrist[0] - elbow[0]);
  const down = Math.sin(turn) > 0 ? 1 : -1;
  alongBone(ctx, elbow, wrist, 150, () => {
    ctx.scale(1, down);
    const outline = curve(
      [
        [-34, 0],
        [-24, -36],
        [14, -52],
        [50, -54],
        [92, -40],
        [130, -27],
        [160, -24],
        [160, 24],
        [130, 27],
        [88, 42],
        [44, 52],
        [4, 46],
        [-26, 32],
      ],
      5,
      true,
    );
    part(ctx, look, outline, () => {
      muscle(ctx, look, [46, -26], [70, 25], 0.12, 1.1);
      muscle(ctx, look, [44, 22], [66, 21], -0.12, 0.8);
      fold(
        ctx,
        look,
        [
          [-14, -6],
          [40, 2],
          [92, -6],
          [140, -8],
        ],
        4,
        0.9,
      );
      fold(
        ctx,
        look,
        [
          [10, 26],
          [62, 26],
          [120, 12],
        ],
        3,
        0.7,
      );
      fold(
        ctx,
        look,
        [
          [26, -40],
          [76, -28],
          [132, -16],
        ],
        2.6,
        0.6,
      );
    });
  });

  alongBone(ctx, SHOULDER, elbow, 185, () => {
    const outline = curve(
      [
        [-74, 8],
        [-62, -44],
        [-22, -76],
        [30, -82],
        [78, -70],
        [112, -60],
        [150, -56],
        [184, -42],
        [206, -14],
        [200, 24],
        [168, 44],
        [126, 60],
        [84, 62],
        [36, 54],
        [-20, 58],
        [-60, 44],
      ],
      5,
      true,
    );
    part(
      ctx,
      look,
      outline,
      () => {
        // Shoulder cap in three bundles, then biceps and the muscle behind it.
        muscle(ctx, look, [8, -34], [84, 42], 0.05, 1.15);
        muscle(ctx, look, [2, 20], [66, 30], -0.1, 0.75);
        fold(
          ctx,
          look,
          [
            [-54, -8],
            [6, -12],
            [62, -26],
            [98, -34],
          ],
          3,
          0.6,
        );
        fold(
          ctx,
          look,
          [
            [-30, 50],
            [34, 32],
            [82, 4],
            [102, -40],
            [98, -66],
          ],
          5.5,
          1,
        );
        muscle(ctx, look, [128, 26], [58, 32], -0.08, 1.15);
        muscle(ctx, look, [142, -34], [52, 20], 0.15, 0.85);
        fold(
          ctx,
          look,
          [
            [92, 0],
            [134, -10],
            [186, -14],
          ],
          4.5,
          0.9,
        );
        fold(
          ctx,
          look,
          [
            [176, 38],
            [190, 12],
            [196, -18],
          ],
          4,
          0.7,
        );
        // A vein over the biceps.
        ctx.lineWidth = 2;
        ctx.strokeStyle = rgba(look.skin, 0.3 * look.detail);
        trace(
          ctx,
          curve(
            [
              [88, 40],
              [112, 24],
              [140, 32],
              [172, 18],
            ],
            5,
          ),
        );
        ctx.stroke();
      },
      outline.slice(14, 60),
    );
  });
}

/** The shape of an open hand. Lengths and widths are for a hand of size 1. */
interface HandPose {
  /** 0 points up, positive turns away from his body. */
  angle: number;
  size: number;
  /** How far apart the fingers are. */
  spread: number;
  /** How much each joint bends. */
  bend: number;
  /** How long the fingers look. Bent towards the visitor they look shorter. */
  reach: number;
  thumb: number;
}

const HANDS: Record<'rest' | 'low' | 'raised' | 'stop', HandPose> = {
  rest: { angle: Math.PI - 0.1, size: 1.05, spread: 0.07, bend: 0.12, reach: 0.85, thumb: 0.35 },
  low: { angle: Math.PI - 0.35, size: 1.2, spread: 0.24, bend: 0.5, reach: 1, thumb: 0.95 },
  raised: { angle: 0.12, size: 1.3, spread: 0.2, bend: -0.42, reach: 1.05, thumb: 0.95 },
  stop: { angle: -0.04, size: 2.05, spread: 0.085, bend: 0.01, reach: 1.02, thumb: 1.05 },
};

const blendHand = (a: HandPose, b: HandPose, k: number) =>
  Object.fromEntries(
    Object.entries(a).map(([key, value]) => [key, mix(value, b[key as keyof HandPose], k)]),
  ) as unknown as HandPose;

/** Goes through three poses: `reach` 0, 0.5 and 1. */
function through<T>(reach: number, poses: [T, T, T], blend: (a: T, b: T, k: number) => T): T {
  return reach < 0.5
    ? blend(poses[0], poses[1], reach * 2)
    : blend(poses[1], poses[2], reach * 2 - 1);
}

const FINGERS = [
  { x: -27, y: -62, length: 66, width: 19 },
  { x: -9, y: -68, length: 75, width: 20 },
  { x: 10, y: -66, length: 69, width: 19 },
  { x: 27, y: -57, length: 53, width: 16.5 },
];

function drawOpenHand(ctx: Ctx, look: ShadowLook, wrist: Point, hand: HandPose, t: number) {
  ctx.save();
  ctx.translate(...wrist);
  ctx.rotate(hand.angle);
  ctx.scale(hand.size, hand.size);

  const digits = [
    ...FINGERS.map(({ x, y, length, width }, i) => ({
      root: [x, y] as Point,
      from: (i - 1.4) * hand.spread + Math.sin(t * 0.9 + i) * 0.02,
      bend: hand.bend,
      length: length * hand.reach,
      width,
    })),
    { root: [-14, -12] as Point, from: -hand.thumb, bend: 0.16, length: 78, width: 24 },
  ];
  const lines = digits.map(({ root, from, bend, length }) => {
    const points: Point[] = [root];
    let angle = from;
    let [x, y] = root;
    for (const share of [0.42, 0.32, 0.26]) {
      x += Math.sin(angle) * length * share;
      y -= Math.cos(angle) * length * share;
      points.push([x, y]);
      angle += bend;
    }
    return points;
  });
  // Each has a lit copy below it, so that their edges stay apart.
  const drawDigit = (i: number) => {
    const line = lines[i] as Point[];
    const { width } = digits[i] as (typeof digits)[number];
    const tip = line[3] as Point;
    for (const [extra, color] of [
      [2, rgba(mixRgb(look.body, look.rim, 0.55 * Math.max(look.detail, look.halt * 0.8)), 1)],
      [0, rgba(look.body, 1)],
    ] as [number, string][]) {
      ctx.fillStyle = color;
      taper(
        ctx,
        line,
        [width * 1.08, width, width * 0.98, width * 0.72].map((w) => w + extra),
      );
      ctx.beginPath();
      ctx.arc(...tip, (width * 0.72 + extra) / 2, 0, Math.PI * 2);
      ctx.fill();
    }
    for (let joint = 0; joint < 3; joint++) {
      const at = lerpPoint(line[joint] as Point, line[joint + 1] as Point, 0.55);
      patch(ctx, at, [width * 0.42, width * 0.75], look.skin, 0.5 * look.detail);
    }
  };
  for (let i = 0; i < digits.length; i++) drawDigit(i);

  const palm = curve(
    [
      [-19, 12],
      [-27, -8],
      [-37, -28],
      [-38, -56],
      [-26, -72],
      [-8, -76],
      [12, -75],
      [32, -66],
      [37, -46],
      [32, -18],
      [21, 12],
    ],
    5,
    true,
  );
  trace(ctx, palm, true);
  ctx.fillStyle = rgba(look.body, 1);
  ctx.fill();
  ctx.save();
  ctx.clip();
  // Ball of the thumb, heel of the hand, and the lines of the palm.
  muscle(ctx, look, [-17, -24], [20, 27], -0.4, 0.85);
  muscle(ctx, look, [20, -30], [15, 30], 0.1, 0.7);
  muscle(ctx, look, [0, -62], [36, 11], 0, 0.8);
  fold(
    ctx,
    look,
    [
      [-32, -48],
      [-8, -42],
      [2, -22],
      [-4, 4],
    ],
    1.7,
    1,
  );
  fold(
    ctx,
    look,
    [
      [34, -50],
      [10, -49],
      [-18, -58],
    ],
    1.5,
    0.9,
  );
  ctx.restore();
  ctx.restore();
}

/** The arm he does not hold the trident with: hanging, a claw, or held up to say "stop". */
export function drawFreeArm(ctx: Ctx, look: ShadowLook, t: number) {
  const between = (poses: [Point, Point, Point], stop: Point) =>
    lerpPoint(through(look.reach, poses, lerpPoint), stop, look.halt);
  const sway = Math.sin(t * 0.7) * 4;
  const elbow = between(
    [
      [276, 240],
      [302, 246],
      [300, 258],
    ],
    [296, 232],
  );
  const wrist = between(
    [
      [296, 376],
      [326, 384],
      [374, 142],
    ],
    [262, 116],
  );
  wrist[1] += sway;
  // Halfway to "stop" the hand points outwards. Closer to him, it stays on a phone screen.
  wrist[0] -= Math.sin(look.halt * Math.PI) * 60;
  const hand = blendHand(
    through(look.reach, [HANDS.rest, HANDS.low, HANDS.raised], blendHand),
    HANDS.stop,
    look.halt,
  );
  ctx.save();
  ctx.scale(-1, 1);
  drawArm(ctx, look, { elbow, wrist });
  drawOpenHand(ctx, look, wrist, hand, t);
  ctx.restore();
}

/** Where the trident is held, for this look. */
export function tridentPose(look: ShadowLook) {
  return {
    hand: lerpPoint([318, 98], [336, 62], look.trident),
    elbow: lerpPoint([290, 244], [312, 252], look.trident),
    tilt: mix(0.03, -0.09, look.trident),
    /** From his hand to the crossbar. */
    above: mix(236, 250, look.trident),
    size: mix(0.95, 1.22, look.trident),
  };
}

/** The points of the trident, in his units. */
export function tridentTips(look: ShadowLook): Point[] {
  const { hand, tilt, above, size } = tridentPose(look);
  return (
    [
      [-58, 100],
      [0, 142],
      [58, 100],
    ] as Point[]
  ).map(([across, along]) => [
    hand[0] + Math.sin(tilt) * (above + along * size) + Math.cos(tilt) * across * size,
    hand[1] - Math.cos(tilt) * (above + along * size) + Math.sin(tilt) * across * size,
  ]);
}

function drawTrident(ctx: Ctx, look: ShadowLook) {
  const { hand, tilt, above, size } = tridentPose(look);
  ctx.save();
  ctx.translate(...hand);
  ctx.rotate(tilt);
  const metal = ctx.createLinearGradient(-9, 0, 9, 0);
  const lit = mixRgb(look.body, look.skin, 0.15 + 0.45 * look.detail);
  metal.addColorStop(0, rgba(lit, 1));
  metal.addColorStop(0.45, rgba(look.body, 1));
  metal.addColorStop(1, rgba(look.body, 1));
  ctx.fillStyle = metal;
  ctx.fillRect(-8.5, -above, 17, above + 620);
  // Rings round the shaft.
  for (const y of [-above + 6, -above + 26, -96, 74]) ctx.fillRect(-12, y, 24, 9);

  ctx.translate(0, -above);
  ctx.scale(size, size);
  ctx.fillStyle = rgba(mixRgb(look.body, look.skin, 0.12 * look.detail), 1);
  // Outer prongs: a heavy crescent, sweeping out and then up into two hooked points.
  bothSides(ctx, () => {
    ctx.beginPath();
    ctx.moveTo(-1, 14);
    ctx.bezierCurveTo(22, 12, 40, 2, 60, -12);
    ctx.bezierCurveTo(74, -30, 70, -52, 60, -72);
    ctx.lineTo(74, -60);
    ctx.lineTo(56, -106);
    ctx.lineTo(38, -62);
    ctx.lineTo(50, -70);
    ctx.bezierCurveTo(56, -46, 52, -30, 40, -22);
    ctx.bezierCurveTo(26, -12, 14, -14, 9, -22);
    ctx.lineTo(-1, -22);
    ctx.closePath();
    ctx.fill();
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = rgba(look.skin, 0.6 * look.detail);
    ctx.stroke();
  });
  // Middle prong with a broad barbed blade.
  trace(
    ctx,
    [
      [-7, 6],
      [-6, -92],
      [-22, -80],
      [-9, -118],
      [0, -148],
      [9, -118],
      [22, -80],
      [6, -92],
      [7, 6],
    ],
    true,
  );
  ctx.fill();
  ctx.lineWidth = 1.6;
  ctx.strokeStyle = rgba(look.skin, 0.5 * look.detail);
  ctx.stroke();
  ctx.restore();
}

/** His fist, closed round the shaft: the back of the hand, four fingers, and the thumb. */
function drawFist(ctx: Ctx, look: ShadowLook) {
  const { hand, tilt } = tridentPose(look);
  ctx.save();
  ctx.translate(...hand);
  ctx.rotate(tilt);
  const outline = curve(
    [
      [-26, -36],
      [4, -43],
      [32, -36],
      [40, -8],
      [38, 26],
      [22, 48],
      [-10, 46],
      [-28, 30],
      [-32, -4],
    ],
    5,
    true,
  );
  part(ctx, look, outline, () => muscle(ctx, look, [22, 0], [22, 44], 0, 0.7));
  for (let i = 0; i < 4; i++) {
    const y = -27 + i * 19;
    const wide = 52 - Math.abs(i - 1) * 4;
    const knuckle = curve(
      [
        [-33, y],
        [-27, y - 9.5],
        [0, y - 11],
        [wide - 32, y - 8],
        [wide - 28, y + 2],
        [wide - 34, y + 9],
        [0, y + 9.5],
        [-27, y + 9],
      ],
      4,
      true,
    );
    part(ctx, look, knuckle, () => {
      muscle(ctx, look, [-16, y - 1], [15, 9], 0, 1.2);
      muscle(ctx, look, [8, y - 1], [14, 8], 0, 0.8);
    });
  }
  ctx.restore();
}

/** The arm with the trident, and the trident in its fist. */
export function drawTridentArm(ctx: Ctx, look: ShadowLook) {
  const { hand, elbow } = tridentPose(look);
  drawArm(ctx, look, { elbow, wrist: [hand[0] + 6, hand[1] + 30] });
  drawTrident(ctx, look);
  drawFist(ctx, look);
}

/** One lock of hair or beard, waving in the wind. Angles are in radians; 0 points right. */
function lock(
  ctx: Ctx,
  look: ShadowLook,
  root: Point,
  angles: [number, number],
  length: number,
  width: number,
  wave: { t: number; phase: number; size: number },
  shine: number,
) {
  const parts = 7;
  const points: Point[] = [root];
  let [x, y] = root;
  for (let i = 1; i <= parts; i++) {
    const k = i / parts;
    const sway = Math.sin(wave.t * 1.4 + wave.phase - i * 1.05) * wave.size * k;
    const angle = mix(angles[0], angles[1], k ** 0.8) + sway;
    x += (Math.cos(angle) * length) / parts;
    y += (Math.sin(angle) * length) / parts;
    points.push([x, y]);
  }
  ctx.fillStyle = rgba(look.body, 1);
  taper(ctx, points, [width, width * 0.95, width * 0.6, width * 0.32, 0.8], 3);
  if (shine < 0.02) return;
  ctx.lineCap = 'round';
  for (const [offset, alpha] of [
    [-0.2, 0.5],
    [0.18, 0.26],
  ] as Point[]) {
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = rgba(look.skin, alpha * shine);
    trace(
      ctx,
      curve(
        points.slice(0, -1).map(([px, py]) => [px + offset * width, py]),
        3,
      ),
    );
    ctx.stroke();
  }
}

/** The middle of his skull. */
const HEAD: Point = [0, -122];

function drawHair(ctx: Ctx, look: ShadowLook, t: number, front: boolean) {
  const { hairLift, hairLength } = look;
  const strands = front ? 7 : 22;
  for (const side of [-1, 1]) {
    for (let i = 0; i < strands; i++) {
      const k = i / (strands - 1);
      const seed = i + (side > 0 ? 40 : 0) + (front ? 200 : 0);
      // Roots run from the top of his head down to the jaw.
      const around = mix(front ? -1.25 : -1.5, front ? 0.35 : 0.95, k);
      const root: Point = [
        side * Math.cos(around) * (front ? 45 : 40),
        HEAD[1] + Math.sin(around) * (front ? 58 : 52),
      ];
      const start = mix(
        mix(mix(-0.4, 0.15, Math.min(1, hairLift * 3)), 1.05, k),
        around + (noise(seed + 2) - 0.5) * 0.5,
        hairLift,
      );
      const hanging = mix(1.45, 1.75, noise(seed)) - (front ? 0.05 : 0.16) * (1 - k);
      const blown = mix(-1.15, 0.95, k) + (noise(seed + 9) - 0.5) * 0.9;
      const windy = mix(0.42, 1.3, k) + (noise(seed + 9) - 0.5) * 0.7;
      const lifted =
        hairLift < 0.5 ? mix(hanging, windy, hairLift * 2) : mix(windy, blown, hairLift * 2 - 1);
      const flip = (angle: number) => (side > 0 ? angle : Math.PI - angle);
      const reach =
        mix(front ? 105 : 150, front ? 150 : 215, noise(seed + 3)) *
        mix(mix(1, 0.62, Math.min(1, hairLift * 3)), 1, k);
      lock(
        ctx,
        look,
        root,
        [flip(start), flip(lifted)],
        reach * mix(hairLength, 0.72, Math.max(0, hairLift - 0.5) * 2 * (1 - k)),
        mix(17, 30, noise(seed + 5)) * mix(1, 0.72, hairLift),
        { t, phase: noise(seed + 7) * 6, size: 0.24 + hairLift * 0.5 },
        look.detail * mix(0.5, 1, noise(seed + 1)),
      );
    }
  }
}

function drawFace(ctx: Ctx, look: ShadowLook) {
  const skull = curve(
    [
      [0, -206],
      [38, -196],
      [55, -160],
      [55, -122],
      [48, -88],
      [30, -52],
      [0, -40],
      [-30, -52],
      [-48, -88],
      [-55, -122],
      [-55, -160],
      [-38, -196],
    ],
    5,
    true,
  );
  part(ctx, look, skull, () => {
    muscle(ctx, look, [0, -158], [40, 17], 0, 0.8);
    bothSides(ctx, () => {
      // Heavy brow, slanting down to the nose, with the eye socket dark below it.
      muscle(ctx, look, [26, -138], [26, 8], -0.32, 1.25);
      patch(ctx, [24, -122], [23, 13], BLACK, 0.9, -0.2);
      fold(
        ctx,
        look,
        [
          [4, -126],
          [20, -132],
          [44, -143],
        ],
        4,
        1.1,
      );
      fold(
        ctx,
        look,
        [
          [5, -140],
          [7, -152],
        ],
        2.4,
        0.9,
      );
      // Cheekbone, and the hollow under it.
      muscle(ctx, look, [33, -101], [19, 10], -0.45, 1.25);
      fold(
        ctx,
        look,
        [
          [13, -92],
          [24, -80],
          [30, -62],
        ],
        3.4,
        0.9,
      );
      // The side of the nose.
      muscle(ctx, look, [10, -91], [8, 6], 0, 0.9);
    });
    muscle(ctx, look, [0, -110], [7, 25], 0, 1.4);
    fold(
      ctx,
      look,
      [
        [-10, -84],
        [0, -81],
        [10, -84],
      ],
      2.6,
      1,
    );
  });
}

function drawBeard(ctx: Ctx, look: ShadowLook, t: number) {
  const open = look.roar;
  const long = mix(0.9, look.hairLength, 0.75);
  // Many separate locks, the outer ones first so that the longest lie on top in the middle.
  const locks = 26;
  for (let n = 0; n < locks; n++) {
    const i = n % 2 === 0 ? n / 2 : locks - 1 - (n - 1) / 2;
    const across = (i / (locks - 1) - 0.5) * 2;
    const seed = i + 300;
    const root: Point = [across * 46, -62 - across ** 2 * 34 + open * 14];
    const middle = 1 - Math.abs(across);
    lock(
      ctx,
      look,
      root,
      [Math.PI / 2 - across * 0.55, Math.PI / 2 + across * 0.3 + (noise(seed) - 0.5) * 0.4],
      mix(62, 168, middle ** 0.8) * long * mix(0.85, 1.12, noise(seed + 1)),
      mix(15, 21, noise(seed + 2)),
      { t, phase: noise(seed + 3) * 6, size: 0.14 + look.hairLift * 0.3 },
      Math.min(1, look.detail * 1.25 + 0.05),
    );
  }
  if (open > 0.02) {
    // The shouting mouth, with a hint of teeth.
    ctx.fillStyle = rgba(mixRgb(look.body, BLACK, 0.8), 1);
    ctx.beginPath();
    ctx.ellipse(0, -60 + open * 4, 17, 2 + 17 * open, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = rgba(look.skin, 0.75 * open);
    ctx.fillRect(-11, -72, 22, 4.5 * open);
    ctx.fillStyle = rgba(look.skin, 0.4 * open);
    ctx.fillRect(-9, -46, 18, 3 * open);
  }
  // Moustache, sweeping round the mouth.
  bothSides(ctx, (side) => {
    for (let i = 0; i < 4; i++) {
      lock(
        ctx,
        look,
        [2 + i * 3, -78 + i],
        [0.15 + i * 0.1, 1.75 - i * 0.12],
        72 - i * 8,
        10,
        { t, phase: i + side, size: 0.12 },
        Math.min(1, look.detail * 1.35 + 0.05),
      );
    }
  });
}

/** A band with seven tall points, longest in the middle, fanning outwards. */
function drawCrown(ctx: Ctx, look: ShadowLook) {
  ctx.beginPath();
  ctx.moveTo(-55, -168);
  ctx.quadraticCurveTo(0, -158, 55, -168);
  const points = 7;
  for (let i = 0; i < points; i++) {
    const across = (0.5 - i / (points - 1)) * 2;
    const tall = 82 - Math.abs(across) * 34 - (i % 2 === 0 ? 0 : 16);
    const base = across * 54;
    const y = -184 + Math.abs(across) * 14;
    ctx.lineTo(base + 9, y);
    ctx.quadraticCurveTo(base + across * 6 + 3, y - tall * 0.4, base + across * 24, y - tall);
    ctx.quadraticCurveTo(base + across * 6 - 3, y - tall * 0.4, base - 9, y);
  }
  ctx.closePath();
  const metal = ctx.createLinearGradient(0, -260, 0, -150);
  metal.addColorStop(0, rgba(mixRgb(look.body, look.rim, 0.12), 1));
  metal.addColorStop(1, rgba(mixRgb(look.body, look.skin, 0.3 * look.detail), 1));
  ctx.fillStyle = metal;
  ctx.fill();
  ctx.lineWidth = 1.8;
  ctx.strokeStyle = rgba(look.skin, 0.75 * look.detail);
  ctx.stroke();
}

export function drawHead(ctx: Ctx, look: ShadowLook, t: number) {
  drawHair(ctx, look, t, false);
  drawFace(ctx, look);
  drawBeard(ctx, look, t);
  drawHair(ctx, look, t, true);
  drawCrown(ctx, look);
}

/** His eyes: narrow and slanted, with a white-hot middle. */
export function drawEyes(ctx: Ctx, look: ShadowLook, brightness: number) {
  if (brightness < 0.02) return;
  bothSides(ctx, () => {
    const [x, y] = [23, -123];
    patch(ctx, [x, y], [30, 17], look.eye, 0.2 * brightness);
    for (const [size, color, alpha] of [
      [1, look.eye, 0.9],
      [0.62, mixRgb(look.eye, [255, 255, 255], 0.6), 1],
    ] as [number, Rgb, number][]) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(-0.2);
      ctx.scale(size, size);
      ctx.fillStyle = rgba(color, alpha * brightness);
      ctx.beginPath();
      ctx.moveTo(-14, 2);
      ctx.quadraticCurveTo(0, -7, 15, -1);
      ctx.quadraticCurveTo(2, 7, -14, 2);
      ctx.fill();
      ctx.restore();
    }
  });
}
