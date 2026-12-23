import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DodecahedronGeometry,
  IcosahedronGeometry,
  OctahedronGeometry,
  RingGeometry,
  SphereGeometry,
  TorusGeometry,
  Vector3,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ROOMS } from '../balance';
import { PALETTE as P } from './palette';
import { SKIN, SKIN_SPAN, type Skin } from './skins';

/** What each colour is made of; a colour not here is smooth and plain. */
const MADE_OF: Record<string, Skin> = {
  [P.trunk]: SKIN.wood,
  [P.plank]: SKIN.plank,
  [P.crate]: SKIN.plank,
  [P.basket]: SKIN.straw,
  [P.walls]: SKIN.plaster,
  [P.wallShade]: SKIN.plaster,
  [P.stone[0]]: SKIN.masonry,
  [P.stone[1]]: SKIN.masonry,
  [P.rock]: SKIN.rock,
  [P.rockShade]: SKIN.rock,
  [P.soil[0]]: SKIN.dirt,
  [P.tree]: SKIN.leaf,
  [P.treeHighlight]: SKIN.leaf,
  [P.pine]: SKIN.leaf,
};

/**
 * Bakes vertex colours: faces pointing up get `top`, the rest get `side`. Each face also gets its
 * place on its skin: `skin` if given, or else what its colour is made of. Courses and shingles
 * run level round a wall or a roof, whatever its slope; wood runs along the piece's length.
 */
function paint(
  g: BufferGeometry,
  top: Color | string,
  side: Color | string = top,
  skin?: Skin,
): BufferGeometry {
  const geo = g.index ? g.toNonIndexed() : g;
  const normal = geo.getAttribute('normal');
  const pos = geo.getAttribute('position');
  const colors = new Float32Array(normal.count * 3);
  const skins = new Float32Array(normal.count * 3);
  const up = new Color(top);
  const other = new Color(side);
  geo.computeBoundingBox();
  const size = geo.boundingBox!.getSize(new Vector3());
  const long = new Vector3(
    size.x >= size.y && size.x >= size.z ? 1 : 0,
    size.y > size.x && size.y >= size.z ? 1 : 0,
    size.z > size.x && size.z > size.y ? 1 : 0,
  );
  const vec = () => new Vector3();
  const [a, b, c, n, u, v] = [vec(), vec(), vec(), vec(), vec(), vec()];
  for (let i = 0; i < normal.count; i += 3) {
    const color = normal.getY(i) > 0.7 ? top : side;
    const layer = skin ?? (typeof color === 'string' ? MADE_OF[color] : undefined) ?? SKIN.plain;
    a.fromBufferAttribute(pos, i);
    n.crossVectors(
      b.fromBufferAttribute(pos, i + 1).sub(a),
      c.fromBufferAttribute(pos, i + 2).sub(a),
    ).normalize();
    // Along the face: the piece's length for wood, else level; the end of a beam takes any way.
    u.copy(layer === SKIN.wood || layer === SKIN.plank ? long : u.set(n.z, 0, -n.x));
    u.addScaledVector(n, -u.dot(n));
    if (u.lengthSq() < 1e-3) u.set(1, 0, 0).addScaledVector(n, -n.x);
    if (u.lengthSq() < 1e-3) u.set(0, 0, 1);
    u.normalize();
    v.crossVectors(n, u);
    const span = SKIN_SPAN[layer];
    for (let k = i; k < i + 3; k++) {
      (normal.getY(k) > 0.7 ? up : other).toArray(colors, k * 3);
      a.fromBufferAttribute(pos, k);
      skins.set([a.dot(u) / span, a.dot(v) / span, layer], k * 3);
    }
  }
  geo.deleteAttribute('uv');
  geo.setAttribute('color', new BufferAttribute(colors, 3));
  geo.setAttribute('skin', new BufferAttribute(skins, 3));
  return geo;
}

function merge(...parts: BufferGeometry[]): BufferGeometry {
  const geo = mergeGeometries(parts);
  if (!geo) throw new Error('Could not merge model parts');
  return geo;
}

/**
 * Pushes each corner of `g` in or out by up to `amount` of its distance from the centre, the
 * same for corners that share a place, so low-poly rocks and crowns stop looking machined.
 */
function rough(g: BufferGeometry, amount: number, salt: number): BufferGeometry {
  const pos = g.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const [x, y, z] = [pos.getX(i), pos.getY(i), pos.getZ(i)];
    const n = Math.sin(x * 127.1 + y * 311.7 + z * 74.7 + salt) * 43758.5453;
    const k = 1 + (n - Math.floor(n) - 0.5) * 2 * amount;
    pos.setXYZ(i, x * k, y * k, z * k);
  }
  g.computeVertexNormals();
  return g;
}

/**
 * A tapering stone root that hangs below the island's edge, one unit tall, top at y = 0. Open
 * at the top: where the curving edge runs close, its rim tucks under the wall unseen.
 */
export function root(): BufferGeometry {
  return paint(new CylinderGeometry(0.4, 0.14, 1, 7, 1, true).translate(0, -0.5, 0), P.stone[0]);
}

/** A tree trunk, shared by round trees and pines. Open: its ends hide in the crown and ground. */
export function trunk(): BufferGeometry {
  // Flared at the foot, so it stands in the ground rather than on it.
  return paint(new CylinderGeometry(0.04, 0.07, 0.26, 6, 1, true).translate(0, 0.13, 0), P.trunk);
}

/** A stump: the foot of a trunk with a pale sawn top. */
export const stump = () =>
  merge(
    trunk(),
    paint(new ConeGeometry(0.042, 0.004, 6).translate(0, 0.258, 0), P.plank, P.plank, SKIN.wood),
  );

/** Darkens a crown toward its foot, where the light does not reach, and rounds its shading. */
function shadeCrown(g: BufferGeometry, low: number, high: number): BufferGeometry {
  const [pos, color] = [g.getAttribute('position'), g.getAttribute('color')];
  for (let i = 0; i < pos.count; i++) {
    const t = Math.min(1, Math.max(0, (pos.getY(i) - low) / (high - low)));
    const k = 0.5 + 0.6 * t;
    color.setXYZ(i, k, k, k);
  }
  return g;
}

/** A lump of leaves, its corners lit as a ball's are, so its few faces do not show. */
function leaves(r: number, x: number, y: number, z: number, salt: number): BufferGeometry {
  const g = rough(new IcosahedronGeometry(r, 0), 0.12, salt);
  const pos = g.getAttribute('position');
  const n = new Vector3();
  for (let i = 0; i < pos.count; i++) {
    n.fromBufferAttribute(pos, i).normalize();
    g.getAttribute('normal').setXYZ(i, n.x, n.y, n.z);
  }
  return paint(g.translate(x, y, z), '#ffffff', '#ffffff', SKIN.leaf);
}

/**
 * A round tree: its trunk, and a crown of leafy lumps, white so each instance takes its
 * season's colour. The trunk keeps its own (render/skins.ts).
 */
export function crown(): BufferGeometry {
  return merge(
    trunk(),
    shadeCrown(
      merge(
        leaves(0.2, 0, 0.42, 0, 1),
        leaves(0.15, 0.14, 0.35, 0.06, 2),
        leaves(0.14, -0.13, 0.38, -0.05, 3),
        leaves(0.14, 0.02, 0.57, -0.06, 4),
        leaves(0.13, 0.03, 0.4, -0.16, 5),
      ),
      0.24,
      0.62,
    ),
  );
}

/** Slides each face's skin so v is 0 at its foot: where a bough's ragged hem is cut. */
function fromHem(g: BufferGeometry): BufferGeometry {
  const skin = g.getAttribute('skin');
  for (let i = 0; i < skin.count; i += 3) {
    const foot = Math.min(skin.getY(i), skin.getY(i + 1), skin.getY(i + 2));
    for (let k = i; k < i + 3; k++) skin.setY(k, skin.getY(k) - foot);
  }
  return g;
}

/** A pine: its trunk and four drooping tiers of needles, white for the season's colour. */
export function pineCrown(): BufferGeometry {
  const tier = (r: number, h: number, y: number, turn: number) =>
    fromHem(
      paint(
        rough(new ConeGeometry(r, h, 7, 1, true).rotateY(turn), 0.09, turn * 10).translate(0, y, 0),
        '#ffffff',
        '#ffffff',
        SKIN.bough,
      ),
    );
  return merge(
    trunk(),
    shadeCrown(
      merge(
        tier(0.25, 0.3, 0.25, 0),
        tier(0.21, 0.29, 0.37, 0.35),
        tier(0.165, 0.27, 0.49, 0.7),
        tier(0.125, 0.25, 0.61, 1.1),
        tier(0.08, 0.24, 0.73, 1.5),
      ),
      0.12,
      0.8,
    ),
  );
}

/** A tuft of grass: five blades, white for the ground's colour, lit as the ground is. */
export function tuft(): BufferGeometry {
  const pos: number[] = [];
  const col: number[] = [];
  for (let i = 0; i < 5; i++) {
    const a = i * 2.4;
    const [x, z] = [Math.cos(a) * 0.022, Math.sin(a) * 0.022];
    const [wx, wz] = [-Math.sin(a) * 0.006, Math.cos(a) * 0.006];
    const h = 0.05 + 0.012 * (i % 3);
    pos.push(x - wx, 0, z - wz, x + wx, 0, z + wz, x * 2.4, h, z * 2.4);
    col.push(0.62, 0.62, 0.62, 0.62, 0.62, 0.62, 1.3, 1.25, 1.05);
  }
  const g = new BufferGeometry();
  const set = (name: string, list: number[]) =>
    g.setAttribute(name, new BufferAttribute(new Float32Array(list), 3));
  set('position', pos);
  set('color', col);
  set(
    'normal',
    pos.map((_, i) => (i % 3 === 1 ? 1 : 0)),
  );
  set(
    'skin',
    pos.map(() => 0),
  );
  return g;
}

/** A crag: spurs run down from an off-centre summit with gullies between, stepped as rock is. */
function crag(r: number, h: number, salt: number): BufferGeometry {
  const [sides, steps] = [10, 5];
  const at = (n: number) => {
    const v = Math.sin(n * 127.1 + salt * 311.7) * 43758.5453;
    return v - Math.floor(v) - 0.5;
  };
  const g = new ConeGeometry(r, h, sides, steps, true).translate(0, h / 2, 0);
  const pos = g.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const row = Math.floor(i / (sides + 1));
    // The seam's two ends are one corner.
    const col = (i % (sides + 1)) % sides;
    const up = row === 0 ? 1 : 1 - row / steps;
    const spur = row === 0 ? 1 : 1 + (col % 2 ? -0.17 : 0.13) + 0.26 * at(col * 7 + row * 31);
    const lean = 0.16 * r * up;
    const step = row === 0 || row === steps ? 0 : (0.55 * h * at(col * 13 + row * 5)) / steps;
    pos.setXYZ(i, pos.getX(i) * spur + lean, pos.getY(i) + step, pos.getZ(i) * spur - lean / 2);
  }
  g.computeVertexNormals();
  return g.toNonIndexed();
}

/** The faces of `g` that `keep` holds of, by the height of their middles and their number. */
function faces(g: BufferGeometry, keep: (y: number, n: number) => boolean): BufferGeometry {
  const pos = g.getAttribute('position');
  const list: number[] = [];
  for (let i = 0; i < pos.count; i += 3)
    if (keep((pos.getY(i) + pos.getY(i + 1) + pos.getY(i + 2)) / 3, i / 3))
      for (let k = i; k < i + 3; k++) list.push(pos.getX(k), pos.getY(k), pos.getZ(k));
  const out = new BufferGeometry();
  out.setAttribute('position', new BufferAttribute(new Float32Array(list), 3));
  out.setAttribute('uv', new BufferAttribute(new Float32Array((list.length / 3) * 2), 2));
  out.computeVertexNormals();
  return out;
}

/** A mountain: a tall crag with snow down its upper gullies, and a lower one at its shoulder. */
export function peak(): BufferGeometry {
  const h = 0.92;
  const tall = crag(0.42, h, 3);
  const snowy = (y: number, n: number) => y > h * (n % 2 ? 0.52 : 0.68);
  return merge(
    paint(
      faces(tall, (y, n) => !snowy(y, n)),
      P.rock,
    ),
    paint(faces(tall, snowy), P.snow),
    paint(crag(0.27, 0.46, 8).translate(0.24, 0, 0.2), P.rockShade),
  );
}

export function rocks(): BufferGeometry {
  const rock = (r: number, x: number, z: number, color: string, salt: number) =>
    paint(
      rough(new IcosahedronGeometry(r, 0), 0.18, salt)
        .scale(1, 0.7, 1)
        .rotateY(salt)
        .translate(x, r * 0.45, z),
      P.rock,
      color,
    );
  return merge(
    rock(0.2, -0.12, 0.04, P.rock, 1),
    rock(0.14, 0.18, -0.12, P.rockShade, 2),
    rock(0.1, 0.13, 0.22, P.rock, 3),
    rock(0.05, -0.02, 0.24, P.rockShade, 4),
  );
}

/** Rock for the caves, white for its depth's tint. */
export const caveStone = (g: BufferGeometry) => paint(g, '#ffffff', '#ffffff', SKIN.rock);

// Buildings (SPEC section 18). Each is built facing +z, the side the camera sees, on a tile
// centred at the origin with its ground at y = 0.

/** A box resting on y = `y`, its top face painted `top`. */
function box(
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
  color: string,
  top = color,
  skin?: Skin,
) {
  return paint(new BoxGeometry(w, h, d).translate(x, y + h / 2, z), top, color, skin);
}

/** A square pyramid roof over a `w` wide box whose walls end at `y`. */
function pyramid(w: number, h: number, x: number, y: number, z: number, color: string) {
  const r = (w / 2) * Math.SQRT2 * 1.18;
  return paint(
    new ConeGeometry(r, h, 4).rotateY(Math.PI / 4).translate(x, y + h / 2, z),
    color,
    color,
    roofSkin(color),
  );
}

/** A triangular prism lying along x, apex up, its base `width` wide resting on y = `y`. */
function prism(width: number, length: number, x: number, y: number, z: number, color: string) {
  const r = width / Math.sqrt(3);
  return paint(
    new CylinderGeometry(r, r, length, 3, 1, false, Math.PI / 2)
      .rotateZ(Math.PI / 2)
      .translate(x, y + r / 2, z),
    color,
  );
}

/** A roof's skin: golden roofs are thatch, plank and trunk ones boards, the rest shingles. */
const roofSkin = (color: string): Skin =>
  color === P.roofs[1] ? SKIN.straw : color === P.trunk ? SKIN.plank : SKIN.shingle;

/**
 * A gabled roof with its ridge along x over walls that end at `y`: two thick slopes that hang
 * past the walls, a ridge board, and the gable ends filled in with `wall`.
 */
function gable(
  width: number,
  length: number,
  h: number,
  x: number,
  y: number,
  z: number,
  color: string,
  wall: string = P.walls,
): BufferGeometry[] {
  const half = width / 2;
  const slope = Math.atan2(h, half);
  const over = 0.06;
  const run = Math.hypot(half, h) + over;
  const slab = (side: number) =>
    paint(
      new BoxGeometry(length + 0.1, 0.028, run)
        .translate(0, 0, run / 2)
        .rotateX(slope)
        .rotateY(side > 0 ? 0 : Math.PI)
        .translate(x, y + h + 0.012, z),
      color,
      color,
      roofSkin(color),
    );
  const end = (side: number) => {
    const g = new BufferGeometry();
    const at = side * (length / 2 - 0.004);
    const p =
      side > 0 ? [at, 0, half, at, 0, -half, at, h, 0] : [at, 0, -half, at, 0, half, at, h, 0];
    g.setAttribute('position', new BufferAttribute(new Float32Array(p), 3));
    g.computeVertexNormals();
    return paint(g.translate(x, y, z), wall);
  };
  const post = (side: number) => box(0.012, h, 0.022, x + side * (length / 2), y, z, P.trunk);
  return [
    slab(1),
    slab(-1),
    end(1),
    end(-1),
    post(1),
    post(-1),
    box(length + 0.12, 0.026, 0.034, x, y + h + 0.004, z, P.trunk),
  ];
}

/** Keeps only the faces turned at least `least` toward +z: the rest lie against the wall. */
function facing(g: BufferGeometry, least: number): BufferGeometry {
  const normal = g.getAttribute('normal');
  const keep: number[] = [];
  for (let i = 0; i < normal.count; i++) if (normal.getZ(i) >= least) keep.push(i);
  g.setIndex(keep);
  return g.toNonIndexed();
}

/** A framed window on the +z face of a wall at `z`: dark panes behind a cross of wood. */
const pane = (x: number, y: number, z: number, w = 0.075, h = 0.085) =>
  [
    box(w + 0.02, h + 0.02, 0.01, x, y - 0.01, z, P.trunk),
    box(w, h, 0.014, x, y, z, PANES),
    box(0.007, h, 0.018, x, y, z, P.trunk),
  ].map((g) => facing(g, 0.5));
const PANES = '#3B4148';

/** What stands on the +z face, on all four faces of a square or, given `side`, a long building. */
const around = (front: () => BufferGeometry[], side = front) =>
  [front, side, front, side].flatMap((face, i) => face().map((g) => g.rotateY((i * Math.PI) / 2)));

/** The timber frame of a wall `w` wide on a face at `z`: its left post (the next wall has the right), a sill, a plate and two braces. */
function frame(w: number, h: number, z: number): BufferGeometry[] {
  const t = 0.024;
  const lean = Math.atan2(h * 0.62, w * 0.2);
  const brace = (side: number) =>
    paint(
      new BoxGeometry(Math.hypot(w * 0.2, h * 0.62), 0.018, 0.012)
        .rotateZ(-side * lean)
        .translate(side * w * 0.38, h * 0.66, z),
      P.trunk,
    );
  return [
    box(t, h, t, -w / 2, 0, z, P.trunk),
    box(w, t, 0.016, 0, h - t, z, P.trunk),
    brace(-1),
    brace(1),
  ].map((g) => facing(g, -0.5));
}

function house(w: number, h: number, x: number, z: number, roof: string) {
  return [
    box(w, h, w, 0, 0, 0, P.walls, P.wallShade),
    box(w + 0.025, h * 0.18, w + 0.025, 0, 0, 0, P.stone[0]),
    ...around(() => frame(w, h, w / 2)),
    box(w * 0.28, h * 0.66, 0.02, -w * 0.12, 0, w / 2 + 0.008, P.trunk, P.plank),
    ...[1, 2, 3].flatMap((i) =>
      pane(0, h * 0.42, w / 2, w * 0.24, h * 0.3).map((g) => g.rotateY((i * Math.PI) / 2)),
    ),
    ...gable(w, w, h * 0.85, 0, h, 0, roof),
  ].map((g) => g.translate(x, 0, z));
}

const log = (x: number, y: number, z: number) =>
  paint(
    new CylinderGeometry(0.05, 0.05, 0.34, 8).rotateZ(Math.PI / 2).translate(x, y + 0.05, z),
    P.trunk,
    P.plank,
  );

/** Fired brick, its shade, and the slate of a brick house's roof (docs/LOOP.md, cycle 1). */
const BRICK = '#965540';
const BRICK_SHADE = '#7E4534';
const SLATE = '#5A6470';
/** Raw ore, and smelted metal (step 4, machines). */
const ORE_RED = '#9C5A3C';
const METAL = '#AEB8C2';
/** The car's paint, the van's, and window glass (P3b). */
const CAR = '#B8452F';
const VAN = '#3F6E9A';
const GLASS = '#8FB3C8';
MADE_OF[BRICK] = MADE_OF[BRICK_SHADE] = SKIN.brick;
for (const timber of ['#5E4128', '#7A5636', '#6B4A2E', '#8A6440']) MADE_OF[timber] = SKIN.wood;

/** How a walled building looks (step 5, rooms): its walls, roof and what stands inside. */
interface RoomLook {
  wall: string;
  shade: string;
  roof: string;
  /** What its walls are made of, and whether a timber frame shows in them. */
  skin: Skin;
  timber?: true;
  /** A hall has benches and a long table; a home has beds, a table and a hearth. */
  hall?: true;
}
const LOOKS: Record<WalledId, RoomLook> = {
  hut: {
    wall: P.walls,
    shade: P.wallShade,
    roof: P.roofs[0]!,
    skin: SKIN.plaster,
    timber: true,
  },
  'stone-house': {
    wall: P.stone[0]!,
    shade: P.stone[0]!,
    roof: P.roofs[0]!,
    skin: SKIN.masonry,
  },
  'brick-house': { wall: BRICK, shade: BRICK, roof: SLATE, skin: SKIN.brick },
  'long-hall': { wall: P.plank, shade: P.trunk, roof: P.hallRoof, skin: SKIN.plank, hall: true },
};
export type WalledId = 'hut' | 'stone-house' | 'brick-house' | 'long-hall';

/** How high a home's chimney stands over its hearth: where its smoke starts. */
export const CHIMNEY = 0.68;
/** Walls stand this high, a door this high, and the walls left when the inside shows. */
const WALL = 0.34;
const DOOR = 0.25;
const STUB = 0.06;
const THICK = 0.04;
const BLANKET = '#A8453A';
const FIRE = '#F0A040';

/**
 * A room at the explorer's scale, facing +z, its door in the middle of the front wall, centred
 * on the origin; `wide` makes it a cell longer along x. `closed` is how it stands from outside:
 * walls, roof and a bare floor. `open` is how it shows while the explorer is inside: the floor,
 * what stands on it and the walls cut to a stub. Only the room the explorer stands in has its
 * things drawn, which keeps a town of homes within the triangle budget.
 */
export function roomModel(type: WalledId, wide: boolean) {
  const look = LOOKS[type];
  const L = ROOMS.half + (wide ? 0.5 : 0);
  const D = ROOMS.half;
  const door = ROOMS.door;
  /** The walls between heights a and b, with the doorway left open up to DOOR. */
  const walls = (a: number, b: number) => {
    const h = b - a;
    const side = (x: number) =>
      box(THICK, h, 2 * D + THICK, x, a, 0, look.shade, look.wall, look.skin);
    const front = (sign: number) =>
      box(
        L - door,
        h,
        THICK,
        sign * (door + (L - door) / 2),
        a,
        D,
        look.shade,
        look.wall,
        look.skin,
      );
    const parts = [
      box(2 * L, h, THICK, 0, a, -D, look.shade, look.wall, look.skin),
      side(-L),
      side(L),
    ];
    parts.push(front(-1), front(1));
    const top = Math.max(a, DOOR);
    if (b > top)
      parts.push(box(2 * door, b - top, THICK, 0, top, D, look.shade, look.wall, look.skin));
    return parts;
  };
  const floor = box(2 * L, 0.012, 2 * D, 0, 0, 0, P.trunk, P.plank);
  const inside: BufferGeometry[] = [];
  const table = (x: number, z: number, w: number) => [
    box(w, 0.012, 0.12, x, 0.07, z, P.trunk, P.plank),
    box(0.025, 0.07, 0.025, x - w / 2 + 0.03, 0, z, P.trunk),
    box(0.025, 0.07, 0.025, x + w / 2 - 0.03, 0, z, P.trunk),
  ];
  const bench = (x: number, z: number, w: number) => [
    box(w, 0.012, 0.045, x, 0.04, z, P.trunk, P.plank),
    box(0.02, 0.04, 0.03, x - w / 2 + 0.03, 0, z, P.trunk),
    box(0.02, 0.04, 0.03, x + w / 2 - 0.03, 0, z, P.trunk),
  ];
  const hearth = (x: number, z: number) => [
    box(0.16, 0.05, 0.11, x, 0, z, P.stone[1]!, P.stone[0]!),
    box(0.08, 0.035, 0.05, x, 0.05, z + 0.01, FIRE),
  ];
  const bed = (x: number) => [
    box(0.14, 0.04, 0.26, x, 0, -D + 0.16, P.trunk, P.plank),
    box(0.13, 0.015, 0.18, x, 0.04, -D + 0.2, BLANKET),
    box(0.1, 0.02, 0.05, x, 0.04, -D + 0.07, P.walls),
  ];
  if (look.hall) {
    const w = 2 * L - 0.36;
    inside.push(...table(0, -0.02, w), ...bench(0, -0.14, w), ...bench(0, 0.1, w));
    inside.push(...hearth(-L + 0.12, -D + 0.08), ...hearth(L - 0.12, -D + 0.08));
  } else {
    inside.push(...bed(-L + 0.11), ...hearth(L - 0.12, -D + 0.08), ...table(L - 0.15, 0.12, 0.16));
    inside.push(...bench(L - 0.15, 0.24, 0.14));
    if (wide) inside.push(...bed(-L + 0.29), ...table(-0.1, 0.1, 0.22), ...bench(-0.1, 0.22, 0.2));
  }
  // Closed, the front is one wall with the door painted on and the floor unseen: a town of
  // homes stays within the triangle budget. Its window is the glow drawn at night.
  const h = look.hall ? 0.42 : 0.36;
  const closed = merge(
    box(2 * L + THICK, WALL, 2 * D + THICK, 0, 0, 0, look.shade, look.wall, look.skin),
    // A stone footing, the door in its frame, and windows by it and in the side walls.
    box(2 * L + 0.07, 0.05, 2 * D + 0.07, 0, 0, 0, P.stone[1]!, P.stone[0]!),
    box(2 * door + 0.04, DOOR + 0.02, 0.02, 0, 0, D + THICK / 2, P.trunk),
    box(2 * door, DOOR, 0.026, 0, 0, D + THICK / 2, P.plank),
    ...pane(-(L + door) / 2, 0.14, D + THICK / 2),
    ...pane((L + door) / 2, 0.14, D + THICK / 2),
    ...[-1, 1].flatMap((side) =>
      pane(0, 0.14, L + THICK / 2, 0.1).map((g) => g.rotateY((side * Math.PI) / 2)),
    ),
    ...pane(0, 0.14, D + THICK / 2, 0.1).map((g) => g.rotateY(Math.PI)),
    ...(look.timber
      ? around(
          () => frame(2 * L + THICK, WALL, D + THICK / 2),
          () => frame(2 * D + THICK, WALL, L + THICK / 2),
        )
      : []),
    ...gable(
      2 * D + THICK,
      2 * L + THICK,
      h,
      0,
      WALL,
      0,
      look.roof,
      look.timber ? P.walls : look.wall,
    ),
    // The hearth's chimney (scene.ts draws its smoke here).
    box(0.1, CHIMNEY - 0.1, 0.1, L - 0.12, 0.1, -D + 0.07, P.stone[0]!),
    box(0.12, 0.03, 0.12, L - 0.12, CHIMNEY, -D + 0.07, P.stone[1]!),
  );
  return { open: merge(floor, ...inside, ...walls(0, STUB)), closed };
}

/** A walled building whole, roof and all: as it stands from outside, and as a plan. */
const whole = (type: WalledId) => roomModel(type, false).closed;

/** How high a watchtower's platform stands: where its guard is drawn. */
export const TOWER_TOP = 0.9;

export const buildingModels = {
  hut: () => whole('hut'),
  woodcutter: () =>
    merge(
      ...house(0.34, 0.26, -0.12, -0.1, P.roofs[1]),
      log(0.12, 0, 0.22),
      log(0.12, 0, 0.32),
      log(0.12, 0.09, 0.27),
    ),
  quarry: () =>
    merge(
      box(0.2, 0.16, 0.2, -0.16, 0, -0.1, P.rockShade, P.rock),
      box(0.2, 0.16, 0.2, 0.08, 0, -0.14, P.rockShade, P.rock),
      box(0.2, 0.16, 0.2, -0.04, 0.16, -0.12, P.rockShade, P.rock),
      box(0.16, 0.12, 0.16, 0.2, 0, 0.18, P.rockShade, P.rock),
      box(0.16, 0.12, 0.16, -0.14, 0, 0.2, P.rockShade, P.rock),
    ),
  dock: () =>
    merge(
      box(0.3, 0.04, 0.9, 0, 0.0, 0.3, P.plank),
      box(0.05, 0.12, 0.05, -0.13, -0.1, 0.7, P.trunk),
      box(0.05, 0.12, 0.05, 0.13, -0.1, 0.7, P.trunk),
      box(0.16, 0.06, 0.34, 0.3, -0.06, 0.62, P.trunk, P.plank),
      box(0.12, 0.02, 0.06, 0.3, 0.0, 0.62, P.plank),
    ),
  // The crops are drawn on their own, growing through the year (REWORK R4).
  farm: () => box(0.86, 0.03, 0.86, 0, 0, 0, P.soil[0]),
  camp: () =>
    merge(
      prism(0.4, 0.42, -0.05, 0, 0, P.walls),
      box(0.025, 0.5, 0.025, 0.24, 0, 0.18, P.trunk),
      box(0.012, 0.1, 0.16, 0.24, 0.38, 0.26, P.roofs[0]),
      box(0.1, 0.06, 0.1, 0.18, 0, -0.22, P.trunk, P.plank),
    ),
  storehouse: () =>
    merge(
      box(0.74, 0.32, 0.5, 0, 0, 0, P.walls, P.wallShade),
      box(0.22, 0.24, 0.02, 0, 0, 0.25, P.trunk),
      ...gable(0.5, 0.74, 0.32, 0, 0.32, 0, P.roofs[2]),
      ...around(
        () => frame(0.74, 0.32, 0.25),
        () => frame(0.5, 0.32, 0.37),
      ),
    ),
  'stilt-house': () =>
    merge(
      ...[
        [-0.15, -0.15],
        [0.15, -0.15],
        [-0.15, 0.15],
        [0.15, 0.15],
      ].map(([x, z]) => box(0.05, 0.3, 0.05, x!, -0.12, z!, P.trunk)),
      box(0.5, 0.04, 0.5, 0, 0.14, 0, P.trunk, P.plank),
      ...house(0.36, 0.24, 0, 0, P.roofs[2]).map((g) => g.translate(0, 0.18, 0)),
    ),
  sawmill: () =>
    merge(
      box(0.5, 0.26, 0.38, -0.06, 0, -0.06, P.walls, P.wallShade),
      ...around(
        () => [...frame(0.5, 0.26, 0.19), ...pane(0, 0.1, 0.19)],
        () => frame(0.38, 0.26, 0.25),
      ).map((g) => g.translate(-0.06, 0, -0.06)),
      ...gable(0.38, 0.5, 0.28, -0.06, 0.26, -0.06, P.roofs[1]),
      paint(
        new CylinderGeometry(0.17, 0.17, 0.06, 12).rotateZ(Math.PI / 2).translate(0.24, 0.17, 0.08),
        P.plank,
        P.trunk,
      ),
      log(-0.1, 0, 0.27),
      log(-0.1, 0.09, 0.27),
    ),
  // Cut blocks stacked square beside a small shed: worked stone, not the rough quarry pile.
  mason: () =>
    merge(
      ...house(0.3, 0.24, -0.18, -0.16, P.roofs[2]),
      box(0.16, 0.1, 0.16, 0.16, 0, -0.08, P.rockShade, P.rock),
      box(0.16, 0.1, 0.16, 0.16, 0.1, -0.08, P.rockShade, P.rock),
      box(0.16, 0.1, 0.16, 0.16, 0, 0.12, P.rockShade, P.rock),
      box(0.16, 0.1, 0.16, -0.06, 0, 0.2, P.rockShade, P.rock),
      box(0.3, 0.02, 0.04, -0.1, 0, 0.36, P.plank),
    ),
  // Four small fruit trees in a square, with fruit.
  orchard: () =>
    merge(
      ...[
        [-0.2, -0.2],
        [0.2, -0.2],
        [-0.2, 0.2],
        [0.2, 0.2],
      ].flatMap(([x, z]) => [
        box(0.04, 0.12, 0.04, x!, 0, z!, P.trunk),
        paint(new SphereGeometry(0.12, 8, 6).translate(x!, 0.2, z!), P.treeHighlight, P.tree),
        paint(new SphereGeometry(0.025, 6, 4).translate(x! + 0.08, 0.22, z! + 0.07), '#E8A23A'),
        paint(new SphereGeometry(0.025, 6, 4).translate(x! - 0.06, 0.16, z! + 0.09), '#D8394B'),
      ]),
    ),
  'stone-house': () => whole('stone-house'),
  lantern: () =>
    merge(
      box(0.04, 0.42, 0.04, 0, 0, 0, P.trunk),
      box(0.12, 0.02, 0.04, 0.05, 0.4, 0, P.trunk),
      box(0.08, 0.1, 0.08, 0.1, 0.3, 0, P.light),
    ),
  smokehouse: () =>
    merge(
      box(0.4, 0.26, 0.34, -0.04, 0, -0.04, P.plank, P.trunk),
      ...gable(0.34, 0.4, 0.24, -0.04, 0.26, -0.04, P.trunk, P.trunk),
      box(0.08, 0.2, 0.08, 0.1, 0.36, -0.1, P.stone[1], P.stone[0]),
      // Fish drying on a rack in front.
      box(0.34, 0.02, 0.02, 0.02, 0.2, 0.26, P.trunk),
      box(0.02, 0.2, 0.02, -0.15, 0, 0.26, P.trunk),
      box(0.02, 0.2, 0.02, 0.19, 0, 0.26, P.trunk),
      ...[-0.07, 0.03, 0.12].map((x) => box(0.04, 0.09, 0.015, x, 0.1, 0.26, '#C8D4DC')),
    ),
  granary: () =>
    merge(
      paint(
        new CylinderGeometry(0.22, 0.24, 0.34, 10).translate(-0.06, 0.17, -0.04),
        P.walls,
        P.wallShade,
      ),
      paint(
        new ConeGeometry(0.29, 0.26, 10).translate(-0.06, 0.47, -0.04),
        P.roofs[1],
        P.roofs[1],
        SKIN.straw,
      ),
      box(0.12, 0.2, 0.02, -0.06, 0, 0.2, P.trunk),
      box(0.14, 0.12, 0.14, 0.24, 0, 0.18, P.plank, P.trunk),
    ),
  harbour: () =>
    merge(
      box(0.9, 0.05, 0.42, 0, 0, -0.08, P.plank),
      ...[-0.38, 0, 0.38].map((x) => box(0.06, 0.16, 0.06, x, -0.14, 0.1, P.trunk)),
      // A small boat with a mast, moored alongside.
      box(0.5, 0.08, 0.18, 0.02, -0.06, 0.28, P.trunk, P.plank),
      box(0.025, 0.42, 0.025, 0.02, 0.02, 0.28, P.trunk),
      prism(0.22, 0.02, 0.1, 0.1, 0.28, P.walls),
      box(0.16, 0.14, 0.16, -0.3, 0.05, -0.14, P.plank, P.trunk),
    ),
  // Landmarks: one of each per world, and taller than anything else.
  lighthouse: () =>
    merge(
      box(0.62, 0.06, 0.62, 0, 0, 0, P.stone[0], P.stone[1]),
      ...[0, 1, 2, 3].map((i) =>
        paint(
          new CylinderGeometry(0.19 - i * 0.015, 0.2 - i * 0.015, 0.28, 12).translate(
            0,
            0.2 + i * 0.28,
            0,
          ),
          i % 2 ? P.roofs[0] : P.walls,
          i % 2 ? P.roofs[0] : P.wallShade,
        ),
      ),
      box(0.34, 0.03, 0.34, 0, 1.18, 0, P.trunk),
      paint(new CylinderGeometry(0.11, 0.11, 0.15, 8).translate(0, 1.285, 0), P.light),
      paint(
        new ConeGeometry(0.16, 0.18, 8).translate(0, 1.45, 0),
        P.roofs[0],
        P.roofs[0],
        SKIN.shingle,
      ),
    ),
  // A timber hall with benches and a long table inside (step 5, rooms).
  'long-hall': () => whole('long-hall'),
  tower: () =>
    merge(
      box(0.4, 0.9, 0.4, 0, 0, 0, P.stone[0], P.stone[1]),
      ...[
        [-0.15, -0.15],
        [0.15, -0.15],
        [-0.15, 0.15],
        [0.15, 0.15],
      ].map(([x, z]) => box(0.1, 0.1, 0.1, x!, 0.9, z!, P.stone[0], P.stone[1])),
      box(0.12, 0.2, 0.02, 0, 0, 0.2, P.trunk),
      box(0.06, 0.1, 0.02, 0.08, 0.55, 0.2, P.trunk),
      box(0.02, 0.24, 0.02, 0, 1.0, 0, P.trunk),
      box(0.14, 0.08, 0.01, 0.07, 1.14, 0, P.roofs[2]),
    ),
  // A domed kiln of brick with its chimney, and fired bricks stacked beside it (cycle 1).
  kiln: () =>
    merge(
      paint(
        new SphereGeometry(0.27, 12, 7, 0, Math.PI * 2, 0, Math.PI / 2).translate(-0.04, 0, -0.04),
        BRICK,
        BRICK_SHADE,
      ),
      box(0.14, 0.11, 0.02, -0.04, 0, 0.225, P.trunk),
      box(0.09, 0.62, 0.09, 0.16, 0, -0.2, BRICK_SHADE, BRICK),
      box(0.11, 0.03, 0.11, 0.16, 0.62, -0.2, P.stone[1]),
    ),
  // Red brick walls and a slate roof: a brick street looks unlike a wooden one.
  'brick-house': () => whole('brick-house'),
  // A schoolhouse with a bell tower at one end (docs/EVOLVE.md, E2).
  school: () =>
    merge(
      ...house(0.46, 0.28, -0.06, 0.04, P.roofs[2]),
      box(0.14, 0.56, 0.14, 0.2, 0, -0.18, P.walls, P.wallShade),
      box(0.06, 0.08, 0.02, 0.2, 0.42, -0.11, P.light),
      pyramid(0.18, 0.2, 0.2, 0.56, -0.18, P.roofs[0]),
    ),
  // A plank bench on four legs with a vice and tools on top (step 2, crafting).
  workbench: () =>
    merge(
      box(0.44, 0.04, 0.24, 0, 0.2, 0, P.plank, P.trunk),
      ...[
        [-0.19, -0.09],
        [0.19, -0.09],
        [-0.19, 0.09],
        [0.19, 0.09],
      ].map(([x, z]) => box(0.04, 0.2, 0.04, x!, 0, z!, P.trunk)),
      box(0.36, 0.02, 0.18, 0, 0.07, 0, P.plank, P.trunk),
      box(0.06, 0.06, 0.08, -0.15, 0.24, 0.02, P.stone[1], P.stone[0]),
      box(0.14, 0.02, 0.03, 0.08, 0.24, 0.04, P.trunk),
      box(0.04, 0.04, 0.05, 0.15, 0.24, 0.04, P.stone[0]),
    ),
  // A ring of stones around crossed logs and a flame (step 2, crafting).
  campfire: () =>
    merge(
      ...Array.from({ length: 7 }, (_, i) => {
        const a = (i / 7) * Math.PI * 2;
        return paint(
          new DodecahedronGeometry(0.05, 0).translate(Math.cos(a) * 0.17, 0.03, Math.sin(a) * 0.17),
          P.stone[1],
          P.stone[0],
        );
      }),
      log(0, 0, 0).rotateY(Math.PI / 4),
      log(0, 0.02, 0).rotateY(-Math.PI / 4),
      paint(new ConeGeometry(0.07, 0.18, 6).translate(0, 0.17, 0), P.light),
      paint(new ConeGeometry(0.04, 0.11, 6).translate(0.03, 0.14, 0.02), '#F08A3A'),
    ),
  // A squat stone furnace with a glowing mouth and a tall chimney (step 4, machines).
  furnace: () =>
    merge(
      box(0.4, 0.3, 0.36, 0, 0, 0, P.stone[0], P.stone[1]),
      box(0.3, 0.06, 0.28, 0, 0.3, 0, P.stone[1], P.stone[0]),
      box(0.14, 0.1, 0.02, 0, 0.04, 0.18, '#F08A3A'),
      box(0.18, 0.03, 0.04, 0, 0.14, 0.19, P.stone[1]),
      box(0.1, 0.5, 0.1, 0.11, 0.3, -0.1, P.rockShade, P.rock),
      box(0.12, 0.03, 0.12, 0.11, 0.8, -0.1, P.stone[1]),
      paint(
        new CylinderGeometry(0.05, 0.06, 0.08, 6).translate(-0.24, 0.04, 0.12),
        ORE_RED,
        ORE_RED,
      ),
    ),
  // A timber tower over the vein, its engine box to one side; the bit turns apart (scene.ts).
  drill: () =>
    merge(
      ...[
        [-0.17, -0.17],
        [0.17, -0.17],
        [-0.17, 0.17],
        [0.17, 0.17],
      ].map(([x, z]) =>
        paint(
          new BoxGeometry(0.035, 0.66, 0.035)
            .translate(0, 0.33, 0)
            .rotateX(-z! * 0.35)
            .rotateZ(x! * 0.35)
            .translate(x!, 0, z!),
          P.trunk,
        ),
      ),
      box(0.22, 0.04, 0.22, 0, 0.62, 0, P.plank, P.trunk),
      box(0.3, 0.03, 0.03, 0, 0.32, 0.12, P.trunk),
      box(0.3, 0.03, 0.03, 0, 0.32, -0.12, P.trunk),
      box(0.16, 0.14, 0.14, 0.3, 0, 0.12, SLATE, P.stone[1]),
      box(0.04, 0.12, 0.04, 0.33, 0.14, 0.1, P.rockShade),
    ),
  // Planks on two rollers, laid along z (step 4, machines).
  belt: () =>
    merge(
      box(0.32, 0.03, 1.0, 0, 0.07, 0, P.plank, P.trunk),
      ...[-0.36, 0, 0.36].map((z) =>
        paint(
          new CylinderGeometry(0.04, 0.04, 0.36, 6).rotateZ(Math.PI / 2).translate(0, 0.05, z),
          SLATE,
        ),
      ),
      ...[-0.36, 0.36].flatMap((z) => [
        box(0.03, 0.07, 0.03, -0.17, 0, z, P.trunk),
        box(0.03, 0.07, 0.03, 0.17, 0, z, P.trunk),
      ]),
    ),
  // An open-fronted shed on posts over a forge and a long bench, a wheel leaning on it (P2).
  workshop: () =>
    merge(
      ...[
        [-0.3, -0.24],
        [0.3, -0.24],
        [-0.3, 0.24],
        [0.3, 0.24],
      ].map(([x, z]) => box(0.05, 0.5, 0.05, x!, 0, z!, P.trunk)),
      box(0.66, 0.5, 0.04, 0, 0, -0.26, P.walls, P.wallShade),
      pyramid(0.76, 0.3, 0, 0.5, 0, P.roofs[1]),
      box(0.4, 0.04, 0.16, -0.08, 0.2, -0.12, P.plank, P.trunk),
      box(0.14, 0.2, 0.14, 0.2, 0, -0.1, P.stone[0], P.stone[1]),
      box(0.08, 0.04, 0.08, 0.2, 0.2, -0.1, '#F08A3A'),
      paint(
        new CylinderGeometry(0.12, 0.12, 0.03, 10).rotateX(Math.PI / 2).translate(0.36, 0.12, 0.2),
        SLATE,
      ),
    ),
  // A road is drawn into the ground's colour (land.ts); this slab is never drawn (P3b).
  road: () => box(0.9, 0.01, 0.9, 0, 0, 0, P.rockShade),
  // A wide shed open at the front over a pit, a hoist beam across it and a tool rack (P3b).
  garage: () =>
    merge(
      box(0.8, 0.42, 0.04, 0, 0, -0.3, P.walls, P.wallShade),
      box(0.04, 0.42, 0.6, -0.38, 0, 0, P.walls, P.wallShade),
      box(0.04, 0.42, 0.6, 0.38, 0, 0, P.walls, P.wallShade),
      box(0.86, 0.04, 0.68, 0, 0.42, 0, P.trunk, P.roofs[1], SKIN.plank),
      box(0.3, 0.01, 0.4, 0, 0, 0, P.rockShade),
      box(0.7, 0.03, 0.03, 0, 0.36, 0.05, METAL),
      box(0.02, 0.14, 0.02, 0.05, 0.22, 0.05, SLATE),
      box(0.2, 0.12, 0.04, -0.22, 0.12, -0.26, P.trunk, P.plank),
    ),
  // A slipway of logs running down to the water at +z, a hull's ribs half built on it, and a
  // post with a coil of rope (run 1, the seas).
  shipyard: () =>
    merge(
      ...[-0.12, 0.12].map((x) =>
        paint(new BoxGeometry(0.05, 0.04, 0.95).rotateX(0.12).translate(x, 0.02, 0.2), P.trunk),
      ),
      ...[-0.15, 0.05, 0.25].flatMap((z) =>
        [-1, 1].map((side) =>
          paint(
            new BoxGeometry(0.025, 0.24, 0.025).rotateZ(side * 0.5).translate(side * 0.1, 0.13, z),
            P.plank,
          ),
        ),
      ),
      box(0.03, 0.06, 0.5, 0, 0.02, 0.05, P.plank),
      box(0.05, 0.36, 0.05, 0.32, 0, -0.28, P.trunk),
      box(0.1, 0.05, 0.1, 0.32, 0.08, -0.28, '#CDB98A'),
    ),
  // A tall thin timber tower: four legs splayed in a little, cross braces, a railed platform
  // at TOWER_TOP under a pointed roof, and a long ladder up the front (run 2, cycle 4).
  watchtower: () =>
    merge(
      ...[
        [-1, -1],
        [1, -1],
        [-1, 1],
        [1, 1],
      ].map(([sx, sz]) =>
        paint(
          new BoxGeometry(0.045, TOWER_TOP, 0.045)
            .translate(0, TOWER_TOP / 2, 0)
            .rotateX(sz! * 0.05)
            .rotateZ(-sx! * 0.05)
            .translate(sx! * 0.14, 0, sz! * 0.14),
          P.trunk,
        ),
      ),
      ...[0.3, 0.6].flatMap((y) => [
        box(0.3, 0.025, 0.025, 0, y, -0.13, P.plank),
        box(0.3, 0.025, 0.025, 0, y, 0.13, P.plank),
      ]),
      box(0.4, 0.04, 0.4, 0, TOWER_TOP, 0, P.plank, P.trunk),
      box(0.4, 0.1, 0.02, 0, TOWER_TOP + 0.04, -0.19, P.trunk),
      box(0.02, 0.1, 0.4, -0.19, TOWER_TOP + 0.04, 0, P.trunk),
      box(0.02, 0.1, 0.4, 0.19, TOWER_TOP + 0.04, 0, P.trunk),
      pyramid(0.5, 0.16, 0, TOWER_TOP + 0.3, 0, P.roofs[1]),
      merge(
        ...[-0.06, 0.06].map((x) => box(0.02, TOWER_TOP + 0.04, 0.02, x, 0, 0, P.plank)),
        ...[0.15, 0.35, 0.55, 0.75].map((y) => box(0.12, 0.015, 0.015, 0, y, 0, P.plank)),
      )
        .rotateX(-0.22)
        .translate(0, 0, 0.4),
    ),
  // A mine on a seam below (run 3, cycle 3): props round the seam, a windlass and a small cart
  // of ore in front, toward the open floor (+z). Drawn only in the cave.
  mine: () =>
    merge(
      box(0.07, 0.66, 0.07, -0.42, 0, 0.08, '#5E4128', '#7A5636'),
      box(0.07, 0.66, 0.07, 0.42, 0, 0.08, '#5E4128', '#7A5636'),
      box(0.94, 0.08, 0.1, 0, 0.66, 0.08, '#6B4A2E', '#8A6440'),
      box(0.04, 0.3, 0.04, -0.2, 0, 0.42, P.trunk),
      box(0.04, 0.3, 0.04, 0.2, 0, 0.42, P.trunk),
      paint(
        new CylinderGeometry(0.06, 0.06, 0.36, 10).rotateZ(Math.PI / 2).translate(0, 0.3, 0.42),
        '#8A6440',
        '#6B4A2E',
      ),
      box(0.02, 0.1, 0.02, 0.24, 0.24, 0.42, SLATE),
      box(0.24, 0.12, 0.16, 0.22, 0.05, 0.74, '#6B4A2E', '#5E4128'),
      paint(new DodecahedronGeometry(0.07, 0).translate(0.2, 0.19, 0.74), ORE_RED, ORE_RED),
      ...[
        [0.13, 0.68],
        [0.31, 0.68],
        [0.13, 0.8],
        [0.31, 0.8],
      ].map(([x, z]) =>
        paint(
          new CylinderGeometry(0.035, 0.035, 0.02, 8).rotateZ(Math.PI / 2).translate(x!, 0.035, z!),
          SLATE,
        ),
      ),
    ),
} satisfies Record<string, () => BufferGeometry>;

/** A watchtower with its guard standing on the platform (run 2, cycle 4). */
export const guardedTower = () =>
  merge(buildingModels.watchtower(), helper().translate(0, TOWER_TOP + 0.04, 0));

/** The drill's bit and its turning wheel, turned about y by the drawing clock (scene.ts). */
export const drillBit = () =>
  merge(
    paint(new CylinderGeometry(0.03, 0.03, 0.62, 6).translate(0, 0.31, 0), SLATE),
    paint(new ConeGeometry(0.06, 0.1, 6).rotateX(Math.PI).translate(0, 0.02, 0), P.stone[1]),
    box(0.22, 0.03, 0.04, 0, 0.5, 0, '#C9A04A'),
    box(0.04, 0.03, 0.22, 0, 0.5, 0, '#C9A04A'),
  );

// Stock (REWORK R2): one piece of a pile, resting on y = 0. Piles are built of these.

/** One piece of each resource's pile, and how far apart pieces sit in a row and a layer. */
export const pieces = {
  wood: {
    model: () =>
      paint(
        new CylinderGeometry(0.035, 0.035, 0.22, 7).rotateZ(Math.PI / 2).translate(0, 0.035, 0),
        P.trunk,
        P.plank,
      ),
    across: 0.072,
    up: 0.062,
  },
  stone: {
    model: () => box(0.1, 0.06, 0.08, 0, 0, 0, P.stone[0], P.rock),
    across: 0.088,
    up: 0.06,
  },
  food: {
    model: () =>
      merge(
        paint(new CylinderGeometry(0.048, 0.038, 0.05, 8).translate(0, 0.025, 0), P.basket),
        paint(
          new SphereGeometry(0.04, 7, 4, 0, Math.PI * 2, 0, Math.PI / 2).translate(0, 0.046, 0),
          P.produce,
        ),
      ),
    across: 0.1,
    up: 0.075,
  },
  supplies: {
    model: () => box(0.08, 0.075, 0.08, 0, 0, 0, P.crate, P.plank),
    across: 0.09,
    up: 0.075,
  },
  // A small stack of fired bricks (docs/LOOP.md, cycle 1).
  bricks: {
    model: () => box(0.11, 0.045, 0.06, 0, 0, 0, BRICK, BRICK_SHADE),
    across: 0.068,
    up: 0.046,
  },
  // A lump of ore, and a bar of metal (step 4, machines).
  ore: {
    model: () =>
      paint(new DodecahedronGeometry(0.045, 0).translate(0, 0.04, 0), ORE_RED, '#6E3E2A'),
    across: 0.085,
    up: 0.07,
  },
  metal: {
    model: () => box(0.12, 0.035, 0.05, 0, 0, 0, '#D8DEE4', METAL),
    across: 0.06,
    up: 0.036,
  },
  // A lump of tin ore, pale and dull (run 3, cycle 2).
  tin: {
    model: () =>
      paint(new DodecahedronGeometry(0.045, 0).translate(0, 0.04, 0), '#C3CBD0', '#7F8A90'),
    across: 0.085,
    up: 0.07,
  },
};

/**
 * A cave's sight (run 3, cycle 2): pale stone icicles grown up from a wet floor, tapered
 * cones a little over a cell across.
 */
export const caveSight = () =>
  merge(
    paint(new CylinderGeometry(0.5, 0.54, 0.03, 14).translate(0, 0.015, 0), '#CFC2A6'),
    ...[
      [0, 0, 0.8, 0.13],
      [0.24, 0.12, 0.5, 0.09],
      [-0.2, 0.16, 0.58, 0.1],
      [0.06, -0.26, 0.42, 0.08],
      [-0.28, -0.14, 0.32, 0.07],
      [0.32, -0.2, 0.26, 0.06],
      [-0.06, 0.34, 0.22, 0.05],
    ].map(([x, z, h, r]) =>
      paint(new ConeGeometry(r!, h!, 7).translate(x!, h! / 2, z!), '#F4EAD4', '#D2C09C'),
    ),
  );

/**
 * The Crystal Hall (run 3, cycle 4): long pale beams of gypsum lying and leaning across the
 * floor, six-sided prisms a cell and more long.
 */
export const crystalHall = () =>
  merge(
    ...[
      [0, 0.1, 1.5, 0.09, 0.3, 0.25],
      [0.15, -0.2, 1.2, 0.07, -0.6, 0.5],
      [-0.25, 0.2, 1.0, 0.06, 1.1, 0.7],
      [0.3, 0.3, 0.8, 0.05, 2.0, 0.9],
      [-0.1, -0.35, 0.9, 0.05, -1.4, 0.35],
    ].map(([x, z, len, r, turn, tilt]) =>
      paint(
        new CylinderGeometry(r!, r!, len!, 6)
          .rotateZ(Math.PI / 2 - tilt!)
          .rotateY(turn!)
          .translate(x!, r! + (len! / 2) * Math.sin(tilt!) * 0.6, z!),
        '#F6F8F4',
        '#C9D6DA',
      ),
    ),
  );

/** A way down (run 3, cycle 4): a dark shaft's timber collar and the top of a ladder. */
export const shaft = () =>
  merge(
    box(0.9, 0.06, 0.08, 0, 0, -0.42, '#5E4128', '#7A5636'),
    box(0.9, 0.06, 0.08, 0, 0, 0.42, '#5E4128', '#7A5636'),
    box(0.08, 0.06, 0.9, -0.42, 0, 0, '#5E4128', '#7A5636'),
    box(0.08, 0.06, 0.9, 0.42, 0, 0, '#5E4128', '#7A5636'),
    box(0.04, 0.5, 0.04, -0.16, 0, 0.3, '#7A5636'),
    box(0.04, 0.5, 0.04, 0.16, 0, 0.3, '#7A5636'),
    ...[0.15, 0.3, 0.45].map((y) => box(0.32, 0.03, 0.03, 0, y, 0.3, '#8A6440')),
  );

/** Timber props holding up an old working's roof: two posts and a cap beam (run 3). */
export const timberProps = () =>
  merge(
    box(0.07, 0.62, 0.07, -0.32, 0, 0, '#5E4128', '#7A5636'),
    box(0.07, 0.62, 0.07, 0.32, 0, 0, '#5E4128', '#7A5636'),
    box(0.8, 0.08, 0.1, 0, 0.62, 0, '#6B4A2E', '#8A6440'),
  );

/** A scaffold pole, half a tile tall, standing on y = 0. */
export const pole = () => paint(new BoxGeometry(0.024, 0.5, 0.024).translate(0, 0.25, 0), P.plank);

/** A farm's crop rows, white to be tinted green or gold, and stretched up as they grow. */
export const crops = () =>
  merge(
    ...[-0.3, -0.1, 0.1, 0.3].map((z) =>
      box(0.8, 0.07, 0.1, 0, 0.03, z, '#E4E4E4', '#FFFFFF', SKIN.straw),
    ),
  );

/** Animals, facing +z (REWORK R4). */
export const animals = {
  deer: () =>
    merge(
      box(0.06, 0.05, 0.13, 0, 0.06, 0, '#A0703F'),
      box(0.04, 0.05, 0.045, 0, 0.1, 0.075, '#8E6035'),
      box(0.05, 0.06, 0.02, 0, 0, 0.045, '#6B4A2B'),
      box(0.05, 0.06, 0.02, 0, 0, -0.045, '#6B4A2B'),
    ),
  fox: () =>
    merge(
      box(0.045, 0.035, 0.11, 0, 0.025, 0, '#C9652C'),
      box(0.04, 0.035, 0.04, 0, 0.04, 0.065, '#C9652C'),
      box(0.025, 0.025, 0.07, 0, 0.035, -0.085, '#E9DCCB'),
    ),
  bird: () =>
    merge(
      box(0.14, 0.006, 0.03, 0, 0, 0, '#39404C'),
      box(0.025, 0.015, 0.05, 0, 0, 0.01, '#39404C'),
    ),
  fish: () => box(0.025, 0.03, 0.08, 0, -0.015, 0, '#A8BCC8'),
};

/**
 * The first neighbouring town's look (P3c): round ochre walls under tall plum cone roofs, a look
 * no building of the player's has, and its people in plum.
 */
export const TOWN = { wall: '#E6C68A', shade: '#C8A465', roof: '#7B4F8E', shirt: '#7B4F8E' };

MADE_OF[TOWN.wall] = MADE_OF[TOWN.shade] = SKIN.plaster;

/** A round home of the neighbouring town, facing +z. */
export const townHome = () =>
  merge(
    paint(new CylinderGeometry(0.2, 0.22, 0.26, 10).translate(0, 0.13, 0), TOWN.shade, TOWN.wall),
    box(0.09, 0.17, 0.02, 0, 0, 0.21, P.trunk),
    paint(
      new ConeGeometry(0.29, 0.36, 10).translate(0, 0.26 + 0.18, 0),
      TOWN.roof,
      TOWN.roof,
      SKIN.shingle,
    ),
  );

/** The neighbouring town's hall: a wider round house with a tall roof and a finial. */
export const townHall = () =>
  merge(
    paint(new CylinderGeometry(0.34, 0.37, 0.34, 14).translate(0, 0.17, 0), TOWN.shade, TOWN.wall),
    box(0.13, 0.23, 0.02, 0, 0, 0.36, P.trunk),
    paint(
      new ConeGeometry(0.47, 0.56, 14).translate(0, 0.34 + 0.28, 0),
      TOWN.roof,
      TOWN.roof,
      SKIN.shingle,
    ),
    paint(new SphereGeometry(0.04, 8, 6).translate(0, 0.94, 0), P.light),
  );

/**
 * The people across the sea (run 1, cycle 4): square whitewashed homes under flat roofs, and in
 * the middle a market of stalls under red and blue awnings, its people in blue.
 */
export const FAR = {
  wall: '#FFFFFF',
  shade: '#FFFFFF',
  roof: '#D9B98C',
  red: '#C4563E',
  blue: '#3F6E9C',
  shirt: '#3F6E9C',
};

MADE_OF[FAR.wall] = MADE_OF[FAR.roof] = SKIN.plaster;

/** A square home with a flat roof and a lip round it, a door and a small awning, facing +z. */
export const farHome = () =>
  merge(
    box(0.36, 0.3, 0.36, 0, 0, 0, FAR.shade, FAR.wall),
    box(0.4, 0.04, 0.4, 0, 0.3, 0, FAR.shade, FAR.roof),
    box(0.09, 0.17, 0.02, 0, 0, 0.18, FAR.blue),
    box(0.16, 0.015, 0.08, 0, 0.19, 0.21, FAR.red),
  );

/** One stall: a counter, two posts and an awning sloping to the front, in `colour`. */
const stall = (x: number, z: number, turn: number, colour: string) =>
  merge(
    box(0.26, 0.09, 0.1, 0, 0, 0.04, P.trunk),
    box(0.02, 0.24, 0.02, -0.12, 0, 0.1, P.trunk),
    box(0.02, 0.24, 0.02, 0.12, 0, 0.1, P.trunk),
    paint(new BoxGeometry(0.32, 0.015, 0.22).rotateX(0.35).translate(0, 0.25, 0.06), colour),
  )
    .rotateY(turn)
    .translate(x, 0, z);

/** The market at its middle: four stalls round a square, awnings red and blue in turn. */
export const farMarket = () =>
  merge(
    ...[0, 1, 2, 3].map((i) => {
      const turn = (i * Math.PI) / 2;
      return stall(Math.sin(turn) * 0.3, Math.cos(turn) * 0.3, turn, i % 2 ? FAR.blue : FAR.red);
    }),
    box(0.1, 0.12, 0.1, 0, 0, 0, FAR.shade, FAR.wall),
  );

/** A boundary stone at the edge of a town's own ground (run 2, cycle 1): grey, standing. */
export const boundaryStone = () =>
  paint(
    rough(new IcosahedronGeometry(0.09, 0), 0.2, 5).scale(1, 2.4, 0.8).translate(0, 0.16, 0),
    P.rock,
    P.rockShade,
  );

/** Each town's look by its index (balance.ts TOWNS): its home, its middle and its people. */
export const TOWN_LOOKS = [
  { home: () => townHome(), hall: () => townHall(), shirt: TOWN.shirt },
  { home: farHome, hall: farMarket, shirt: FAR.shirt },
];

const TROUSERS = '#4B4538';
const BOOTS = '#3A2A1F';
const HAIR = '#5A3B26';

/** A helper at work: a tiny figure 0.14 tall in a belted tunic and hood, facing +z. */
export const helper = (shirt: string = P.shirt) => {
  const hood = `#${new Color(shirt).multiplyScalar(0.55).getHexString()}`;
  const arm = (side: number) =>
    paint(
      new CylinderGeometry(0.007, 0.009, 0.046, 5)
        .rotateZ(side * 0.22)
        .rotateX(-0.25)
        .translate(side * 0.031, 0.077, 0.005),
      shirt,
    );
  const leg = (x: number) =>
    paint(new CylinderGeometry(0.009, 0.011, 0.045, 5).translate(x, 0.022, 0), TROUSERS);
  return merge(
    leg(-0.013),
    leg(0.013),
    paint(new CylinderGeometry(0.019, 0.035, 0.066, 8, 1, true).translate(0, 0.071, 0), shirt),
    paint(new CylinderGeometry(0.0285, 0.03, 0.007, 8, 1, true).translate(0, 0.07, 0), BOOTS),
    arm(-1),
    arm(1),
    paint(new CylinderGeometry(0.014, 0.031, 0.018, 8, 1, true).translate(0, 0.104, 0), hood),
    // Few segments: a head is a few pixels across, and a hundred are drawn (run 2, cycle 4).
    paint(new SphereGeometry(0.022, 8, 6).translate(0, 0.121, 0.004), P.skin),
    paint(
      new SphereGeometry(0.027, 8, 5, 0, Math.PI * 2, 0, Math.PI * 0.62)
        .rotateX(-0.5)
        .translate(0, 0.122, -0.002),
      hood,
    ),
  );
};

/**
 * A tool in the explorer's hand, hanging from the shoulder as the arm does, so both swing as one:
 * the haft runs on past the hand, and the edge leads the swing.
 */
export function tool(kind: 'axe' | 'pick') {
  const haft = paint(
    new CylinderGeometry(0.0045, 0.0055, 0.125, 6).translate(0, -0.115, 0),
    P.plank,
  );
  if (kind === 'axe')
    return merge(
      haft,
      paint(new BoxGeometry(0.012, 0.034, 0.022).translate(0, -0.162, -0.006), P.rockShade),
      paint(new BoxGeometry(0.005, 0.05, 0.026).translate(0, -0.162, -0.028), P.stone[0]),
    );
  const arm = (side: number) =>
    paint(
      new ConeGeometry(0.0085, 0.066, 5)
        .rotateX((side * Math.PI) / 2)
        .rotateX(side * 0.28)
        .translate(0, -0.163, side * 0.034),
      P.rockShade,
    );
  return merge(haft, arm(-1), arm(1));
}

/** A bit of what was cut, a unit long along x and white for its colour: a log, a lump, a chip. */
export const bit = () =>
  paint(new CylinderGeometry(0.5, 0.5, 1, 7).rotateZ(Math.PI / 2), '#ffffff');

/**
 * The player's explorer, 0.21 tall and facing +z, in parts so it can walk: `body` holds the
 * torso, head, hat and pack; each limb hangs from its joint at the origin, to be swung.
 */
export function explorer() {
  const body = merge(
    // Torso, a belt, the head, and a wide-brimmed hat.
    paint(new CylinderGeometry(0.03, 0.036, 0.068, 14).translate(0, 0.113, 0), P.shirt),
    paint(
      new SphereGeometry(0.0305, 14, 6, 0, Math.PI * 2, 0, 1.4)
        .scale(1.15, 0.5, 1)
        .translate(0, 0.146, 0),
      P.shirt,
    ),
    paint(new CylinderGeometry(0.036, 0.05, 0.034, 14, 1, true).translate(0, 0.066, 0), P.shirt),
    paint(new CylinderGeometry(0.0375, 0.0375, 0.009, 14).translate(0, 0.084, 0), BOOTS),
    paint(new BoxGeometry(0.012, 0.011, 0.004).translate(0, 0.084, 0.038), '#C9A04A'),
    // A scarf, a nose and a short beard.
    paint(
      new TorusGeometry(0.021, 0.0085, 6, 14).rotateX(Math.PI / 2).translate(0, 0.151, 0),
      '#A8453A',
    ),
    paint(new SphereGeometry(0.006, 6, 5).translate(0, 0.176, 0.034), P.skin),
    paint(
      new SphereGeometry(0.0345, 12, 6, 0, Math.PI * 2, Math.PI * 0.6, Math.PI * 0.4).translate(
        0,
        0.178,
        0,
      ),
      HAIR,
    ),
    paint(new CylinderGeometry(0.012, 0.014, 0.012, 6).translate(0, 0.152, 0), P.skin),
    paint(new SphereGeometry(0.033, 12, 10).translate(0, 0.178, 0), P.skin),
    paint(new BoxGeometry(0.006, 0.006, 0.004).translate(-0.012, 0.182, 0.032), BOOTS),
    paint(new BoxGeometry(0.006, 0.006, 0.004).translate(0.012, 0.182, 0.032), BOOTS),
    paint(new CylinderGeometry(0.058, 0.058, 0.006, 16).translate(0, 0.199, 0), '#B98A4E'),
    paint(new CylinderGeometry(0.03, 0.034, 0.03, 12).translate(0, 0.215, 0), '#B98A4E'),
    paint(new CylinderGeometry(0.0345, 0.0345, 0.008, 12).translate(0, 0.205, 0), '#6E4A2A'),
    // The pack on the back, with a rolled blanket on top.
    paint(new BoxGeometry(0.056, 0.064, 0.03).translate(0, 0.114, -0.05), '#8C5E36'),
    paint(new BoxGeometry(0.044, 0.026, 0.006).translate(0, 0.104, -0.067), '#6E4A2A'),
    paint(
      new CylinderGeometry(0.013, 0.013, 0.066, 8).rotateZ(Math.PI / 2).translate(0, 0.152, -0.05),
      '#A8453A',
    ),
  );
  // One limb, one unit long and white with a grey end, hanging from its joint: each arm and leg
  // is this, scaled and tinted per instance, so all four cost one draw.
  const limb = merge(
    paint(new CylinderGeometry(0.58, 0.5, 1, 9).translate(0, -0.5, 0), '#ffffff'),
    paint(new SphereGeometry(0.58, 9, 5).scale(1, 0.25, 1), '#ffffff'),
    paint(new BoxGeometry(1.15, 0.2, 1.7).translate(0, -0.95, 0.2), '#5A5A5A'),
  );
  return { body, limb, legColor: TROUSERS, armColor: P.shirt };
}

/** The bike's wheel size and how far each axle lies from its middle (P3a). */
export const BIKE = { radius: 0.046, axle: 0.064 };
const FRAME = '#2F7A86';

/** The bike's frame, saddle and bars, facing +z at the explorer's scale, on the ground. */
export function bikeFrame() {
  const R = BIKE.radius;
  const tube = (len: number, y: number, z: number, tilt: number) =>
    paint(new BoxGeometry(0.013, 0.013, len).rotateX(tilt).translate(0, y, z), FRAME);
  return merge(
    tube(0.11, R + 0.03, 0, 0),
    tube(0.08, R + 0.012, -0.024, -0.6),
    tube(0.08, R + 0.012, 0.032, 0.6),
    tube(0.05, R + 0.01, -0.066, 0),
    paint(new BoxGeometry(0.02, 0.008, 0.032).translate(0, R + 0.05, -0.04), BOOTS),
    paint(new BoxGeometry(0.008, 0.04, 0.008).translate(0, R + 0.03, -0.04), FRAME),
    paint(new BoxGeometry(0.01, 0.07, 0.01).translate(0, R + 0.03, 0.06), FRAME),
    paint(new BoxGeometry(0.075, 0.01, 0.01).translate(0, R + 0.065, 0.06), BOOTS),
  );
}

/** Four fixed wheels at the corners of a body `long` along z and `wide` across (P3b). */
const fourWheels = (long: number, wide: number) =>
  [-1, 1].flatMap((sz) =>
    [-1, 1].map((sx) =>
      paint(
        // Six sides: as round as a wheel this small looks, and room in the drawing budget.
        new CylinderGeometry(0.03, 0.03, 0.02, 6)
          .rotateZ(Math.PI / 2)
          .translate((sx * wide) / 2, 0.03, (sz * long) / 2 - sz * 0.05),
        '#2B2B2B',
      ),
    ),
  );

/** The car: a low red body and a glass cabin on four wheels, facing +z (P3b). */
export const car = () =>
  merge(
    box(0.14, 0.05, 0.26, 0, 0.025, 0, CAR),
    box(0.12, 0.05, 0.12, 0, 0.075, -0.02, GLASS, CAR),
    box(0.1, 0.012, 0.01, 0, 0.04, 0.131, '#F4E6B0'),
    ...fourWheels(0.26, 0.15),
  );

/** The van: a cab in front and a tall box behind, on four wheels, facing +z (P3b). */
export const van = () =>
  merge(
    box(0.15, 0.05, 0.1, 0, 0.025, 0.11, VAN),
    box(0.13, 0.05, 0.08, 0, 0.075, 0.1, GLASS, VAN),
    box(0.16, 0.12, 0.22, 0, 0.025, -0.05, VAN, '#E9E4D8'),
    box(0.1, 0.012, 0.01, 0, 0.04, 0.161, '#F4E6B0'),
    ...fourWheels(0.32, 0.16),
  );

/** The boat: a plank hull with a pointed bow at +z, a thwart and two oars out (run 1). */
export const boat = () =>
  merge(
    box(0.15, 0.05, 0.24, 0, -0.03, -0.02, P.plank, P.trunk),
    paint(
      new ConeGeometry(0.106, 0.12, 4)
        .rotateY(Math.PI / 4)
        .rotateX(Math.PI / 2)
        .scale(1, 0.47, 1)
        .translate(0, -0.005, 0.16),
      P.trunk,
    ),
    box(0.15, 0.012, 0.03, 0, 0.0, 0.0, P.plank),
    ...[-1, 1].map((side) =>
      paint(
        new BoxGeometry(0.2, 0.008, 0.012).rotateZ(side * 0.25).translate(side * 0.15, 0.0, 0.0),
        '#D9B98A',
      ),
    ),
  );

/** The raft: six logs side by side under two crosspieces, facing +z (run 5). */
export const raft = () =>
  merge(
    ...[-2.5, -1.5, -0.5, 0.5, 1.5, 2.5].map((i) =>
      paint(
        new CylinderGeometry(0.02, 0.02, 0.3 + 0.02 * (Math.abs(i * 7) % 2), 8)
          .rotateX(Math.PI / 2)
          .translate(i * 0.04, -0.005, 0),
        P.trunk,
      ),
    ),
    ...[-1, 1].map((side) => box(0.25, 0.012, 0.022, 0, 0.012, side * 0.09, P.plank)),
  );

/** The ship: a long dark hull with a pointed bow at +z, a mast and a square sail (run 1). */
export const ship = () =>
  merge(
    box(0.2, 0.08, 0.4, 0, -0.04, -0.03, P.plank, P.trunk),
    paint(
      new ConeGeometry(0.141, 0.16, 4)
        .rotateY(Math.PI / 4)
        .rotateX(Math.PI / 2)
        .scale(1, 0.57, 1)
        .translate(0, 0, 0.25),
      P.trunk,
    ),
    box(0.016, 0.42, 0.016, 0, 0.04, 0.02, P.trunk),
    box(0.26, 0.2, 0.01, 0, 0.17, 0.03, '#F2EBDD'),
  );

/** One wheel with its spokes, centred on its axle, to be turned about x. */
export const bikeWheel = () =>
  merge(
    paint(new TorusGeometry(BIKE.radius - 0.007, 0.009, 4, 12).rotateY(Math.PI / 2), '#2B2B2B'),
    paint(new BoxGeometry(0.003, 2 * BIKE.radius - 0.012, 0.003), '#B0B0B0'),
    paint(new BoxGeometry(0.003, 0.003, 2 * BIKE.radius - 0.012), '#B0B0B0'),
  );

// Finds (SPEC section 14a): small props on a tile, each with a gold marker floating above.

/** The gold marker over a find; drawn on its own so it can glow at night. */
export const findMarker = () =>
  paint(new OctahedronGeometry(0.13).rotateY(Math.PI / 4).translate(0, 0.86, 0), P.light);

const pebble = (r: number, x: number, y: number, z: number, color: string) =>
  paint(new DodecahedronGeometry(r).translate(x, y + r * 0.8, z), color);

export const findModels = {
  ruins: () =>
    merge(
      box(0.09, 0.34, 0.09, -0.13, 0, -0.06, P.stone[0], P.rock),
      box(0.09, 0.2, 0.09, 0.11, 0, -0.12, P.stone[0], P.rock),
      box(0.3, 0.07, 0.09, 0.02, 0, 0.14, P.stone[1], P.rock),
    ),
  berries: () =>
    merge(
      paint(new SphereGeometry(0.14, 8, 6).translate(0, 0.12, 0), P.treeHighlight, P.pine),
      ...[
        [0.09, 0.2, 0.07],
        [-0.07, 0.17, 0.1],
        [0.02, 0.24, -0.08],
        [0.12, 0.1, -0.04],
        [-0.11, 0.09, -0.06],
      ].map(([x, y, z]) => paint(new SphereGeometry(0.03, 6, 4).translate(x!, y!, z!), '#D8394B')),
    ),
  driftwood: () =>
    merge(
      paint(
        new CylinderGeometry(0.035, 0.045, 0.46, 6).rotateZ(Math.PI / 2).translate(0, 0.04, 0.02),
        '#C9B89C',
        '#A8957A',
      ),
      paint(
        new CylinderGeometry(0.03, 0.035, 0.3, 6)
          .rotateZ(Math.PI / 2)
          .rotateY(0.9)
          .translate(0.02, 0.1, -0.06),
        '#C9B89C',
        '#A8957A',
      ),
    ),
  cairn: () =>
    merge(
      pebble(0.1, 0, 0, 0, P.stone[0]),
      pebble(0.075, 0.01, 0.15, 0, P.rock),
      pebble(0.05, 0, 0.27, 0.01, P.stone[0]),
    ),
  // Five tall grey stones in a ring around a flat, mossy one.
  stones: () =>
    merge(
      ...[0, 1, 2, 3, 4].map((i) => {
        const a = (i / 5) * Math.PI * 2;
        return box(
          0.1,
          0.32 + (i % 2) * 0.1,
          0.07,
          Math.cos(a) * 0.28,
          0,
          Math.sin(a) * 0.28,
          P.rock,
          P.stone[0],
        );
      }),
      box(0.2, 0.04, 0.14, 0, 0, 0, P.stone[1], P.tree),
    ),
  // A small round pool, bright, with a few stones at its rim: it stays once searched.
  spring: () =>
    merge(
      paint(
        new CylinderGeometry(0.2, 0.22, 0.03, 12).translate(0.05, 0.015, 0.05),
        P.water,
        P.stone[1],
      ),
      paint(
        new CylinderGeometry(0.08, 0.08, 0.032, 10).translate(0.0, 0.017, 0.0),
        P.waterHighlight,
      ),
      pebble(0.06, -0.16, 0, -0.1, P.stone[0]),
      pebble(0.05, 0.22, 0, -0.08, P.rock),
      pebble(0.045, -0.12, 0, 0.2, P.stone[0]),
    ),
  // Squared grey stones with a pale streak: stone worth cutting.
  seam: () =>
    merge(
      box(0.16, 0.12, 0.14, -0.08, 0, -0.04, P.rockShade, P.rock),
      box(0.12, 0.18, 0.12, 0.1, 0, -0.1, P.rockShade, P.rock),
      box(0.13, 0.03, 0.15, -0.08, 0.12, -0.04, '#E6EBF0'),
      box(0.13, 0.03, 0.13, 0.1, 0.18, -0.1, '#E6EBF0'),
      box(0.1, 0.07, 0.1, 0.04, 0, 0.16, P.rockShade, P.rock),
    ),
  // A small rowing boat pulled up on the sand.
  cove: () =>
    merge(
      box(0.36, 0.08, 0.16, 0, 0, 0, P.trunk, P.plank),
      box(0.06, 0.06, 0.12, -0.2, 0.02, 0, P.trunk, P.plank),
      box(0.3, 0.02, 0.02, 0.02, 0.1, 0.1, P.plank),
    ),
  // Out on the shallows (run 1, the seas), standing on the water's surface.
  // A broken hull heeled over, its ribs bare at one end and a mast leaning out of it.
  wreck: () =>
    merge(
      box(0.5, 0.1, 0.2, 0.04, -0.04, 0, P.trunk, P.plank).rotateZ(0.12).rotateX(0.25),
      // A bare rib past the broken end, a thin post each side; few triangles, as the budget is
      // tight (tests/e2e/smoke.spec.ts).
      ...[-1, 1].map((side) =>
        box(0.02, 0.2, 0.02, -0.26, -0.04, side * 0.09, P.trunk)
          .rotateX(side * 0.3)
          .rotateX(0.25),
      ),
      box(0.03, 0.5, 0.03, 0.08, 0.02, 0, P.trunk).rotateZ(-0.45),
    ),
  // Pale coral humps just over the water, with white foam where the waves break on them.
  reef: () =>
    merge(
      ...[
        [0, 0, 0.13],
        [0.17, 0.08, 0.09],
      ].map(([x, z, r]) =>
        paint(
          new OctahedronGeometry(r).scale(1, 0.45, 1).translate(x!, 0.01, z!),
          '#F2C9B8',
          '#E0A894',
        ),
      ),
      paint(new RingGeometry(0.24, 0.3, 6).rotateX(-Math.PI / 2).translate(0, 0.02, 0), P.snow),
    ),

  // Sights (REWORK R3): places to see, with nothing to take.

  // One tree three times the size of the others.
  tree: () =>
    merge(
      paint(new CylinderGeometry(0.07, 0.11, 0.6, 8).translate(0, 0.3, 0), P.trunk),
      paint(new SphereGeometry(0.36, 10, 8).translate(0, 0.86, 0), P.treeHighlight, P.tree),
      paint(new SphereGeometry(0.26, 10, 8).translate(0.22, 0.7, 0.1), P.treeHighlight, P.tree),
      paint(new SphereGeometry(0.24, 10, 8).translate(-0.2, 0.72, -0.08), P.treeHighlight, P.tree),
    ),
  // Water off a rock face into a pool, with mist.
  falls: () =>
    merge(
      box(0.36, 0.5, 0.14, 0, 0, -0.2, P.rockShade, P.rock),
      box(0.12, 0.46, 0.03, 0, 0.02, -0.12, P.waterHighlight),
      paint(new CylinderGeometry(0.22, 0.22, 0.03, 12).translate(0, 0.015, 0.06), P.water),
      paint(new SphereGeometry(0.06, 6, 4).translate(-0.06, 0.08, -0.04), P.snow),
      paint(new SphereGeometry(0.05, 6, 4).translate(0.07, 0.1, -0.02), P.snow),
    ),
  // A few deer grazing.
  meadow: () =>
    merge(
      ...[
        [-0.15, -0.05, 0.3],
        [0.12, 0.1, -0.5],
        [0.05, -0.2, 1.2],
      ].flatMap(([x, z, turn]) => [
        box(0.15, 0.06, 0.05, x!, 0.07, z!, P.deer).rotateY(turn!),
        box(0.04, 0.07, 0.04, x! + 0.07, 0.11, z!, P.deer).rotateY(turn!),
        box(0.12, 0.07, 0.03, x!, 0, z!, P.trunk).rotateY(turn!),
      ]),
    ),
  // Two herons standing in the shallows.
  herons: () =>
    merge(
      ...[
        [-0.1, 0.05],
        [0.12, -0.1],
      ].flatMap(([x, z]) => [
        box(0.012, 0.14, 0.012, x!, 0, z!, P.trunk),
        box(0.05, 0.05, 0.13, x!, 0.14, z!, P.heron),
        box(0.015, 0.1, 0.015, x!, 0.17, z! + 0.06, P.heron),
        box(0.02, 0.02, 0.06, x!, 0.26, z! + 0.08, P.produce),
      ]),
    ),
  // Stone piers of a broken bridge.
  bridge: () =>
    merge(
      box(0.12, 0.34, 0.14, -0.24, -0.2, 0, P.stone[1], P.stone[0]),
      box(0.12, 0.3, 0.14, 0.24, -0.2, 0, P.stone[1], P.stone[0]),
      box(0.22, 0.04, 0.14, -0.17, 0.14, 0, P.stone[1], P.stone[0]),
    ),
  // A flat rock with a view.
  lookout: () =>
    merge(
      box(0.44, 0.3, 0.38, 0, 0, 0, P.rockShade, P.rock),
      box(0.3, 0.1, 0.26, 0.04, 0.3, -0.02, P.rockShade, P.rock),
      pebble(0.05, -0.15, 0.3, 0.1, P.stone[0]),
    ),
  // A steaming pool among the rocks.
  hotspring: () =>
    merge(
      paint(
        new CylinderGeometry(0.22, 0.24, 0.04, 12).translate(0, 0.02, 0),
        P.spring,
        P.rockShade,
      ),
      paint(new SphereGeometry(0.07, 6, 4).translate(-0.05, 0.14, 0), P.snow),
      paint(new SphereGeometry(0.055, 6, 4).translate(0.06, 0.24, 0.03), P.snow),
      paint(new SphereGeometry(0.04, 6, 4).translate(0, 0.34, -0.02), P.snow),
      pebble(0.06, 0.22, 0, 0.1, P.rock),
      pebble(0.05, -0.2, 0, -0.12, P.rockShade),
    ),
  // A dark arch in a mound of rock: a cave mouth to go in at (run 3, caves).
  cave: () =>
    merge(
      paint(
        new DodecahedronGeometry(0.3).scale(1, 0.75, 0.8).translate(0, 0.2, -0.05),
        P.rock,
        P.rockShade,
      ),
      paint(
        new CylinderGeometry(0.12, 0.12, 0.06, 12, 1, false, Math.PI / 2, Math.PI)
          .rotateX(Math.PI / 2)
          .scale(1, 1.4, 1)
          .translate(0, 0.01, 0.17),
        P.cave,
      ),
    ),
  // A cave mouth with a working mine below: a timber headframe over the arch, its wheel on top
  // (run 3, cycle 3). Not a find: drawn in the sights' merged mesh.
  headframe: () =>
    merge(
      findModels.cave(),
      ...[-1, 1].map((sx) =>
        paint(
          new BoxGeometry(0.03, 0.62, 0.03)
            .translate(0, 0.31, 0)
            .rotateZ(sx * 0.22)
            .translate(sx * 0.2, 0, 0.2),
          P.trunk,
        ),
      ),
      paint(
        new BoxGeometry(0.03, 0.66, 0.03).translate(0, 0.33, 0).rotateX(0.5).translate(0, 0, -0.12),
        P.trunk,
      ),
      box(0.3, 0.03, 0.04, 0, 0.58, 0.2, P.plank, P.trunk),
      paint(
        new CylinderGeometry(0.09, 0.09, 0.025, 14).rotateZ(Math.PI / 2).translate(0, 0.66, 0.2),
        SLATE,
      ),
      box(0.008, 0.36, 0.008, 0, 0.24, 0.29, '#3A302A'),
    ),
} as const;
