/**
 * Where everybody stands in the family tree, the lines between them, and how the opening picture
 * fills the screen. Only sums: `FamilyTree` measures the space and draws the result.
 */
import { RELATIVES, type RelativeId } from '../content/familyTree';

/** A line has the id of the person it leads to. Two lines join a couple instead. */
export type LineId = RelativeId | 'kronos-rhea' | 'hera-zeus';

/** The space there is, in px. */
export interface TreeSpace {
  /** The part of the screen that shows the tree. */
  width: number;
  height: number;
  /** Where the tree itself starts inside that part, and how wide it is. */
  stageLeft: number;
  stageTop: number;
  stageWidth: number;
}

/** A portrait's place in the tree, in px. */
export interface Spot {
  left: number;
  top: number;
  width: number;
}

export interface TreeLine {
  id: LineId;
  colour: string;
  /** The SVG path. */
  d: string;
}

export interface TreeLayout {
  height: number;
  spots: Readonly<Record<RelativeId, Spot>>;
  lines: readonly TreeLine[];
}

type Point = readonly [x: number, y: number];

const SIBLINGS = ['hestia', 'demeter', 'hades', 'hera'] as const;
const MOTHERS = ['amphitrite', 'medusa', 'thoosa', 'aethra'] as const;
/** Each child stands under the mother in the same place of the list above. */
const CHILDREN = ['triton', 'pegasus', 'polyphemus', 'theseus'] as const;
const ZEUS_CHILDREN = ['athena', 'ares', 'apollo', 'artemis'] as const;

const POSEIDON_LINE = '#4fb7dc';
const ZEUS_LINE = '#e9b862';
const TITAN_LINE = '#d79a5b';

/** Room under a portrait for the name and the relation. */
const LABEL = 42;
const POSEIDON_LABEL = 50;
/** From this width the whole tree fits side by side. */
const WIDE = 800;
/** On a wide screen: the height taken by everything but the portraits. */
const WIDE_GAPS = 256;

/** A path through points, with rounded corners. */
function roundedPath(points: readonly Point[], radius = 16): string {
  const distance = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const towards = (from: Point, to: Point, by: number): Point => {
    const length = distance(from, to);
    if (length === 0) return from;
    const move = (a: number, b: number) => Number((a + ((b - a) * by) / length).toFixed(1));
    return [move(from[0], to[0]), move(from[1], to[1])];
  };
  const corners = points.slice(1, -1).map((corner, i) => {
    const before = points[i]!;
    const after = points[i + 2]!;
    const cut = Math.min(radius, distance(before, corner) / 2, distance(corner, after) / 2);
    return `L${towards(corner, before, cut)}Q${corner} ${towards(corner, after, cut)}`;
  });
  return `M${points[0]}${corners.join('')}L${points.at(-1)}`;
}

/** Places everybody in the space there is, and joins them up. */
export function layOutTree(space: TreeSpace): TreeLayout {
  const width = space.stageWidth;
  const isWide = width >= WIDE;
  const freeHeight = space.height - space.stageTop - WIDE_GAPS;
  const size = isWide
    ? Math.max(94, Math.min(freeHeight / 4.75, width * 0.098, 150))
    : Math.min(width * 0.225, 138);

  const spots = {} as Record<RelativeId, Spot>;
  const lines: TreeLine[] = [];

  /** Stands a person at `x` percent of the width, with the top of the portrait at `top`. */
  function place(id: RelativeId, x: number, top: number, scale = 1) {
    const portraitWidth = size * scale * (id === 'poseidon' ? 0.8 : 1);
    spots[id] = { left: (width * x) / 100 - portraitWidth / 2, top, width: portraitWidth };
  }
  const placeRow = (ids: readonly RelativeId[], xs: readonly number[], top: number) =>
    ids.forEach((id, i) => place(id, xs[i]!, top));

  const centreOf = (id: RelativeId) => spots[id].left + spots[id].width / 2;
  const heightOf = (id: RelativeId) => spots[id].width / (id === 'poseidon' ? 0.8 : 1);
  const middleOf = (id: RelativeId) => spots[id].top + heightOf(id) / 2;
  const endOf = (id: RelativeId) =>
    spots[id].top + heightOf(id) + (id === 'poseidon' ? POSEIDON_LABEL : LABEL);
  /** Where a line meets a portrait: a little inside its soft top edge. */
  const topOf = (id: RelativeId) => spots[id].top + size * 0.09;

  const addLine = (id: LineId, colour: string, points: readonly Point[]) =>
    lines.push({ id, colour, d: roundedPath(points) });
  /** The line from one person down to another, turning at the height `bend`. */
  const descend = (from: RelativeId, to: RelativeId, bend: number): Point[] => [
    [centreOf(from), endOf(from)],
    [centreOf(from), bend],
    [centreOf(to), bend],
    [centreOf(to), topOf(to)],
  ];
  /** The line between Kronos and Rhea. Their children's lines start in the middle of it. */
  const joinTitans = () =>
    addLine('kronos-rhea', TITAN_LINE, [
      [centreOf('kronos') + spots.kronos.width * 0.42, middleOf('kronos')],
      [centreOf('rhea') - spots.rhea.width * 0.42, middleOf('kronos')],
    ]);
  const fromTitans = (id: RelativeId, bend: number) => {
    const x = (centreOf('kronos') + centreOf('rhea')) / 2;
    addLine(id, TITAN_LINE, [
      [x, middleOf('kronos')],
      [x, bend],
      [centreOf(id), bend],
      [centreOf(id), topOf(id)],
    ]);
  };

  let height: number;
  if (isWide) {
    const siblingBend = size + LABEL + 13;
    placeRow(['kronos', 'rhea'], [40, 56], 0);
    placeRow([...SIBLINGS, 'zeus'], [6, 18, 30, 68, 84], siblingBend + 16);
    place('poseidon', 48, siblingBend + 4, 1.75);
    const motherBend = endOf('poseidon') + 12;
    const motherRow = motherBend + 15;
    const childRow = motherRow + size + LABEL + 16;
    placeRow(MOTHERS, [8, 24, 40, 56], motherRow);
    placeRow(CHILDREN, [8, 24, 40, 56], childRow);
    placeRow(ZEUS_CHILDREN.slice(0, 2), [74, 94], motherRow);
    placeRow(ZEUS_CHILDREN.slice(2), [74, 94], childRow);
    height = childRow + size + LABEL + 4;

    joinTitans();
    for (const id of [...SIBLINGS, 'zeus', 'poseidon'] as const) fromTitans(id, siblingBend);
    addLine('hera-zeus', ZEUS_LINE, [
      [centreOf('hera') + spots.hera.width * 0.44, middleOf('hera')],
      [centreOf('zeus') - spots.zeus.width * 0.44, middleOf('zeus')],
    ]);
    for (const id of MOTHERS) addLine(id, POSEIDON_LINE, descend('poseidon', id, motherBend));
    for (const id of ZEUS_CHILDREN) {
      addLine(id, ZEUS_LINE, descend('zeus', id, spots[id].top - 3));
    }
  } else {
    const siblingBend = size + LABEL + 12;
    const siblingRow = siblingBend + 14;
    const brotherBend = siblingRow + size + LABEL + 14;
    placeRow(['kronos', 'rhea'], [30, 70], 0);
    placeRow(SIBLINGS, [12, 36, 64, 88], siblingRow);
    place('poseidon', 31, brotherBend + 14, 2.15);
    place('zeus', 77, brotherBend + 14 + size * 0.35, 1.4);
    const motherBend = endOf('poseidon') + 20;
    const motherRow = motherBend + 14;
    const childRow = motherRow + size + LABEL + 16;
    const zeusBend = childRow + size + LABEL + 20;
    placeRow(MOTHERS, [11, 35, 59, 83], motherRow);
    placeRow(CHILDREN, [11, 35, 59, 83], childRow);
    placeRow(ZEUS_CHILDREN, [12, 37, 62, 87], zeusBend + 14);
    height = zeusBend + 14 + size + LABEL + 4;

    joinTitans();
    for (const id of SIBLINGS) fromTitans(id, siblingBend);
    for (const id of ['zeus', 'poseidon'] as const) fromTitans(id, brotherBend);
    addLine('hera-zeus', ZEUS_LINE, [
      [centreOf('hera'), endOf('hera')],
      [centreOf('hera'), spots.zeus.top + size * 0.25],
    ]);
    for (const id of MOTHERS) addLine(id, POSEIDON_LINE, descend('poseidon', id, motherBend));
    // Zeus's line runs down the right edge, past Poseidon's children.
    const edge = width * 0.985;
    for (const id of ZEUS_CHILDREN) {
      addLine(id, ZEUS_LINE, [
        [centreOf('zeus'), endOf('zeus')],
        [centreOf('zeus'), endOf('zeus') + 10],
        [edge, endOf('zeus') + 10],
        [edge, zeusBend],
        [centreOf(id), zeusBend],
        [centreOf(id), topOf(id)],
      ]);
    }
  }
  CHILDREN.forEach((id, i) => {
    const mother = MOTHERS[i]!;
    addLine(id, POSEIDON_LINE, [
      [centreOf(mother), endOf(mother) + 1],
      [centreOf(id), topOf(id)],
    ]);
  });

  return { height, spots, lines };
}

const isOneOf = (ids: readonly RelativeId[], id: RelativeId) => ids.includes(id);

/** The lines that lead from a person to Poseidon. */
export function routeToPoseidon(id: RelativeId): LineId[] {
  if (isOneOf(['poseidon', 'kronos', 'rhea'], id)) return ['kronos-rhea', 'poseidon'];
  if (isOneOf(MOTHERS, id)) return [id];
  const child = CHILDREN.findIndex((name) => name === id);
  if (child >= 0) return [id, MOTHERS[child]!];
  if (id === 'ares') return ['ares', 'hera-zeus', 'zeus', 'poseidon'];
  if (isOneOf(ZEUS_CHILDREN, id)) return [id, 'zeus', 'poseidon'];
  return [id, 'poseidon'];
}

/** Everyone who stays lit while a person's card is open: the way to Poseidon and close family. */
export function litWith(id: RelativeId): ReadonlySet<LineId> {
  const route = routeToPoseidon(id);
  const { parents = [], partner, children = [] } = RELATIVES[id];
  const lit = new Set<LineId>([id, 'poseidon', ...route, ...parents, ...children]);
  if (partner) lit.add(partner);
  if (route.includes('poseidon')) lit.add('kronos').add('rhea');
  return lit;
}

/** The stages of the opening in which people and lines appear. */
export type ArrivalStage = 'parents' | 'siblings' | 'children';

/** When a person, and the line to them, appears in the opening. */
export function arrivalOf(id: LineId): ArrivalStage {
  if (id === 'poseidon' || id === 'kronos' || id === 'rhea' || id === 'kronos-rhea') {
    return 'parents';
  }
  const isChild = id !== 'hera-zeus' && isOneOf([...CHILDREN, ...ZEUS_CHILDREN], id);
  return isChild ? 'children' : 'siblings';
}

// ---------- The opening picture ----------

/** The size of the family picture and where Poseidon's face is in it, in its own px. */
const PICTURE = { width: 1672, height: 941, faceX: 1365, faceY: 205 };

/** Where each god's portrait was cut from the picture. */
const CUT_FROM: Partial<Record<RelativeId, Spot>> = {
  hera: { left: 150, top: 10, width: 300 },
  zeus: { left: 628, top: 0, width: 345 },
  poseidon: { left: 1195, top: 8, width: 366 },
  ares: { left: 95, top: 430, width: 315 },
  athena: { left: 500, top: 440, width: 330 },
  apollo: { left: 905, top: 470, width: 330 },
  artemis: { left: 1310, top: 478, width: 330 },
};

/** How the picture is scaled and moved to fill the screen, and the light on Poseidon. */
export interface PictureFrame {
  scale: number;
  left: number;
  top: number;
  width: number;
  light: { x: number; y: number; radius: number };
}

/** Fills the screen with the picture, with Poseidon in view on any shape of screen. */
export function framePicture({ width, height }: TreeSpace): PictureFrame {
  const scale = Math.max(width / PICTURE.width, height / PICTURE.height);
  const pictureWidth = PICTURE.width * scale;
  const poseidonAt = width * (height > width ? 0.5 : 0.8);
  const left = Math.min(0, Math.max(width - pictureWidth, poseidonAt - PICTURE.faceX * scale));
  const top = Math.min(0, (height - PICTURE.height * scale) * 0.2);
  return {
    scale,
    left,
    top,
    width: pictureWidth,
    light: {
      x: left + PICTURE.faceX * scale,
      y: top + PICTURE.faceY * scale,
      radius: Math.min(height * 0.62, 330 * scale),
    },
  };
}

/**
 * The CSS transform that puts a portrait back over the same god in the picture, so they can fly
 * from there to their place in the tree. Undefined for anyone who is not in the picture.
 */
export function flightFrom(id: RelativeId, spot: Spot, space: TreeSpace): string | undefined {
  const cut = CUT_FROM[id];
  if (!cut) return undefined;
  const frame = framePicture(space);
  // In the tree the portraits are square, cut a little below the top. Only Poseidon's is whole.
  const cutTop = cut.top + (id === 'poseidon' ? 0 : cut.width * 0.0625);
  const x = frame.left + cut.left * frame.scale - space.stageLeft - spot.left;
  const y = frame.top + cutTop * frame.scale - space.stageTop - spot.top;
  return `translate(${x}px, ${y}px) scale(${(cut.width * frame.scale) / spot.width})`;
}
