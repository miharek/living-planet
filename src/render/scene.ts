import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Group,
  CanvasTexture,
  AmbientLight,
  Color,
  CylinderGeometry,
  DirectionalLight,
  BackSide,
  DoubleSide,
  Fog,
  HemisphereLight,
  IcosahedronGeometry,
  InstancedMesh,
  type Material,
  Matrix4,
  Quaternion,
  Mesh,
  GreaterDepth,
  MeshBasicMaterial,
  MeshLambertMaterial,
  NotEqualStencilFunc,
  Object3D,
  OctahedronGeometry,
  PCFSoftShadowMap,
  PlaneGeometry,
  PointLight,
  Points,
  PointsMaterial,
  ReplaceStencilOp,
  Scene,
  Vector2,
  Vector3,
  WebGLRenderer,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CUT, NIGHT, SCOUT, SIGHTS, VEHICLES, VIEW, type VehicleId } from '../balance';
import { BUILDINGS, workersOf } from '../sim/buildings';
import { hash2 } from '../sim/hash';
import { cellsOf, quarterOf, roomAt, roomOf, rooms, walled, type Room } from '../sim/rooms';
import { veinKind } from '../sim/ore';
import type { SeamId } from '../sim/caves';
import { noResources, RESOURCES, type Placed, type Resource } from '../sim/state';
import type { Season } from '../sim/time';
import { key, type Terrain, type Tile } from '../sim/world';
import { W } from '../sim/planet';
import { bend, bendAll, bendAt } from './bend';
import { BEND, createCamera, START_YAW, viewDir } from './camera';
import { createGlobe } from './globe';
import { attachInput } from './input';
import type { Crossing } from '../sim/cross';
import { createLand, WATER_LEVEL, type Land } from './land';
import {
  creatures,
  growth,
  habitats,
  LIFE,
  pose,
  weather,
  worn,
  type Habitat,
  type Person,
} from './life';
import { glowAt, lightDirection, lightingAt } from './lighting';
import * as models from './models';
import { PALETTE as P, SEASON_COLORS } from './palette';
import { pick } from './pick';
import { createSkins, dress, dressGround } from './skins';
import { buildTerrain, type TerrainCache } from './terrain';

/** A raised landmark stands this much taller per level, up to five levels' worth. */
/** A raised landmark grows a little taller each level; an upgraded building grows more. */
const tall = (b: Placed) =>
  1 + (BUILDINGS[b.type].unique ? 0.12 : 0.3) * Math.min((b.level ?? 1) - 1, 5);
/** A tree or rock this near the character can be pointed at, in cells. */
const PROP_REACH = 14;
/** How tall each stands at size 1, and its half width as a share of that; `tip` is that at the top. */
const PROP_SHAPE = {
  round: { tall: 0.75, wide: 0.34, tip: 0.24 },
  pine: { tall: 0.75, wide: 0.32, tip: 0.06 },
  peak: { tall: 0.9, wide: 0.5, tip: 0.08 },
  stones: { tall: 0.24, wide: 1.4, tip: 0.8 },
};
/** A kind standing this many times or fewer is drawn in the merged mesh, not instanced. */
const FEW = 4;
const wide = (b: Placed) => (BUILDINGS[b.type].unique ? 1 : 1 + 0.08 * ((b.level ?? 1) - 1));

/** A night light's pool on the ground is this many cells across, before warmth widens it. */
const POOL = 1.5;
/** Where a building's light sits at night, from its centre: x, height, z. */
const LIGHTS: Partial<Record<Placed['type'], [number, number, number]>> = {
  furnace: [0, 0.08, 0.2],
  hut: [0.12, 0.13, 0.22],
  'stilt-house': [0.1, 0.32, 0.2],
  'stone-house': [0.13, 0.13, 0.24],
  camp: [0.18, 0.05, -0.22],
  lantern: [0.1, 0.35, 0],
  lighthouse: [0, 1.285, 0],
  'long-hall': [0.28, 0.19, 0.24],
  tower: [0.08, 0.6, 0.22],
  school: [0.2, 0.46, -0.1],
  // The kiln's fire mouth glows at night; a brick house's front window (docs/LOOP.md, cycle 1).
  kiln: [-0.04, 0.06, 0.22],
  'brick-house': [0.14, 0.22, 0.22],
  campfire: [0, 0.12, 0],
};

/** The most drills whose bit is drawn turning. */
const DRILLS_DRAWN = 40;
/** How a vein's boulder is stained (step 4, machines). */
const VEIN_TINT = { copper: new Color('#E0905A'), iron: new Color('#B0664E') };

/** Where each worker stands, from the building's centre; anything else uses WORK_SPOT. */
const WORK_SPOTS: Partial<Record<Placed['type'], [number, number, number][]>> = {
  farm: [[0.12, 0.1, 0.16]],
  dock: [[0, 0.04, 0.12]],
  harbour: [
    [-0.12, 0.05, -0.12],
    [0.24, 0.05, -0.2],
  ],
};
const WORK_SPOT: [number, number, number] = [0.34, 0, 0.32];
/** Buildings turn by a seeded quarter turn and up to this much more either way, in radians. */
const TURN_WOBBLE = 0.08;
/** Moving water draws at most this many frames a second. */
const FPS = 30;
/** The selection ring: where it fades in, is brightest and fades out, from a cell's centre. */
const RING_RADII = [0.31, 0.4, 0.47] as const;
const RING_SEGMENTS = 32;
/** Mist this far from a frontier cell's centre still selects it. */
const MIST_REACH = 1;
/** Shadows and weather reach this far around the character, in cells. */
const NEAR_RADIUS = 12;
/** Trees and rocks past this cast no shadow: it would fall outside the shadows' reach. */
const CAST_RADIUS = NEAR_RADIUS + 3;
/** Haze begins and is whole at these distances from the character, in cells. */
export const FOG_NEAR = 16;
export const FOG_FAR = 28;
/** Trees and rocks stand this far from the character when the land is drawn, in cells. */
const PROPS_RADIUS = 21;

/** Tufts of grass stand this far out, this many to a cell. */
const TUFTS_RADIUS = 12;
const TUFTS = 16;
const DRY = new Color('#B9A45A');

export type Find = {
  x: number;
  y: number;
  kind: keyof typeof models.findModels;
  /** No marker: searched, or a sight, which has nothing to search. */
  searched?: boolean;
  /** A sight glimpsed through the mist, drawn faint. */
  faint?: boolean;
};

/** A scout under way: the cells of the way there, and when they set out, in game seconds. */
export type Walker = { path: [number, number][]; left: number };

/** A white disc fading out to its edge, for glows and mist. */
let radial: CanvasTexture | null = null;
function radialTexture(): CanvasTexture {
  if (radial) return radial;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.35, 'rgba(255,255,255,0.45)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  return (radial = new CanvasTexture(c));
}

/** Marks the pixels a material draws as land, for the mist to leave alone. */
function solid<M extends Material>(material: M): M {
  material.stencilWrite = true;
  material.stencilRef = 1;
  material.stencilZPass = ReplaceStencilOp;
  return material;
}

/**
 * Water that moves: ripples drift over the surface and stripes run down the falls. `time` is
 * the shader's clock, in seconds.
 */
function waterMaterial(time: { value: number }): MeshLambertMaterial {
  const m = solid(new MeshLambertMaterial({ vertexColors: true }));
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = time;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vSpot;\nvarying float vUp;')
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvSpot = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvUp = normal.y;',
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uTime;
        varying vec3 vSpot;
        varying float vUp;
        /** The slope of a few crossing waves, each bent by the ones before. */
        vec2 waves(vec2 p) {
          vec2 slope = vec2(0.0);
          vec2 way = vec2(0.8, 0.6);
          float size = 7.0, high = 0.13;
          for (int i = 0; i < 5; i++) {
            slope += way * cos(dot(p, way) * size + uTime * (1.1 + 0.25 * float(i))) * high;
            p += slope * 0.35;
            way = mat2(0.36, 0.93, -0.93, 0.36) * way;
            size *= 1.55;
            high *= 0.86;
          }
          return slope;
        }`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        float band = fract(vSpot.y * 3.0 + uTime * 0.9);
        float fall = smoothstep(0.3, 0.5, band) * (1.0 - smoothstep(0.5, 0.7, band));
        diffuseColor.rgb += 0.12 * fall * (1.0 - step(0.5, vUp));`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
        if (vUp > 0.5) {
          // Far waves are finer than a pixel: they calm, or they would sparkle.
          float calm = 1.0 / (1.0 + 0.006 * dot(vViewPosition, vViewPosition));
          vec2 lean = waves(vSpot.xz) * calm;
          normal = normalize(normal - (viewMatrix * vec4(lean.x, 0.0, lean.y, 0.0)).xyz);
        }`,
      )
      .replace(
        '#include <opaque_fragment>',
        `vec3 seen = normalize(vViewPosition);
        float glance = pow(1.0 - max(dot(normal, seen), 0.0), 4.0);
        outgoingLight = mix(outgoingLight, hemisphereLights[0].skyColor * 0.26, 0.6 * glance);
        #if NUM_DIR_LIGHTS > 0
          vec3 halfway = normalize(directionalLights[0].direction + seen);
          outgoingLight += directionalLights[0].color * 0.35 * pow(max(dot(normal, halfway), 0.0), 90.0);
        #endif
        #include <opaque_fragment>`,
      );
  };
  return m;
}

/** Fades a ball out toward its rim, so smoke has no outline. */
function softened(m: MeshLambertMaterial): MeshLambertMaterial {
  m.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `float middle = max(dot(normal, normalize(vViewPosition)), 0.0);
      diffuseColor.a *= middle * middle;
      #include <opaque_fragment>`,
    );
  };
  return m;
}

/** A soft ring lying on the ground: white, fading out to both sides. */
function ringGeometry(): BufferGeometry {
  const n = RING_SEGMENTS * RING_RADII.length;
  const geo = new BufferGeometry();
  geo.setAttribute('position', new BufferAttribute(new Float32Array(n * 3), 3));
  const colors = new Float32Array(n * 4).fill(1);
  for (let i = 0; i < RING_SEGMENTS; i++) {
    colors[i * 3 * 4 + 3] = 0;
    colors[(i * 3 + 2) * 4 + 3] = 0;
  }
  geo.setAttribute('color', new BufferAttribute(colors, 4));
  const index: number[] = [];
  for (let i = 0; i < RING_SEGMENTS; i++) {
    const j = (i + 1) % RING_SEGMENTS;
    for (let k = 0; k < RING_RADII.length - 1; k++) {
      const [a, b] = [i * 3 + k, j * 3 + k];
      index.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  geo.setIndex(index);
  return geo;
}

/** A tree still standing: where, how big and turned, and its colour. */
interface Standing {
  x: number;
  y: number;
  z: number;
  s: number;
  turn: number;
  pine: boolean;
  color: Color;
}

/** A tree or a rock as the mouse or a finger finds it: its foot, its size, its cell, how it lies. */
interface Prop {
  x: number;
  y: number;
  z: number;
  s: number;
  shape: keyof typeof PROP_SHAPE;
  cell: { x: number; y: number };
  matrix: Matrix4;
  /** A tree: which of its cell's trees it is, those already down before it, and how it falls. */
  tree?: { i: number; gone: number[]; falls: Standing };
}

interface Batch {
  geometry: BufferGeometry;
  material: Material;
  matrices: Matrix4[];
  colors: Color[];
  castShadow: boolean;
}

/** A plan drawn in the world: its building, rising as `progress` goes from 0 to 1. */
export type PlanView = Placed & { progress: number };

/** Where a building keeps its pile of each resource, from its centre (REWORK R2). */
const PILE_SPOT: [number, number, number] = [-0.34, 0, 0.3];
const STORE_SPOTS: [Resource, [number, number, number]][] = [
  ['wood', [-0.34, 0, 0.3]],
  ['stone', [0.34, 0, 0.3]],
  ['supplies', [-0.34, 0, -0.3]],
];
/** The pieces in a pile of each size, from empty to full. */
const PILE_PIECES = [0, 1, 3, 5, 6];

/** The piles a building keeps: what it stores, or else the first thing it makes. */
function pilesOf(type: Placed['type']): [Resource, [number, number, number]][] {
  const def = BUILDINGS[type];
  // A machine's hopper is not drawn: two more piles would pass the drawing budget (step 4).
  if (def.machine) return [];
  const stores = Object.keys(def.storage) as Resource[];
  if (stores.length > 1) return STORE_SPOTS.filter(([res]) => stores.includes(res));
  const res = stores[0] ?? (Object.keys(def.produces)[0] as Resource | undefined);
  return res ? [[res, PILE_SPOT]] : [];
}

export interface WorldView {
  /**
   * Redraws the land: `tiles` are the cells drawn around the character, `known` the ones the
   * town has explored and may build on, `frontier` the cells scouts may be sent to, `spent`
   * the cells gathered by hand that have not grown back, drawn as stumps and small rocks.
   */
  setLand(
    tiles: Tile[],
    frontier: [number, number][],
    season: Season,
    known: Set<string>,
    spent?: Set<string>,
    /** Pieces already down in each cell cut part of the way. */
    cut?: Map<string, number>,
  ): void;
  /** Where the character stands and faces; the drawing glides there. */
  setMe(me: { x: number; y: number; facing: number }): void;
  /** Swings the character's arm once, with the tool it holds, if any. */
  swing(tool: 'axe' | 'pick' | null): void;
  /** A blow lands on the cell: it shakes and sheds chips; `fells` brings its next piece down. */
  strike(x: number, y: number, kind: string, fells: boolean): void;
  /** What lies on the ground to be picked up, on the character's level. */
  setDrops(drops: { x: number; y: number; res: Resource; n: number }[]): void;
  /** What lies over the water to walk on, by cell "x,y" (sim/cross.ts). */
  setCrossings(crossings: Record<string, Crossing>): void;
  /** Whether someone from the town walks behind the character. */
  setMate(on: boolean): void;
  /** Where each vehicle stands, and the one the character rides, or null (P3a, P3b). */
  setVehicles(
    at: Partial<Record<VehicleId, { x: number; y: number }>>,
    riding: VehicleId | null,
  ): void;
  /** Which way the player is asking the character to walk, in game cells, at most 1 long. */
  intent(): { dx: number; dy: number };
  /**
   * Where the map's explored chunks are, for the globe, where home is on the planet, and each
   * landfall across the sea, in planet cells.
   */
  setMap(
    mapped: number[],
    home: { x: number; y: number },
    landfalls?: { x: number; y: number }[],
  ): void;
  /** Zooms by `factor`, more than 1 closer, as a pinch would. */
  zoom(factor: number): void;
  setHour(hour: number): void;
  /**
   * Redraws the buildings, with a grey marker over each idle one, and the plans in their
   * scaffolds. Call when any of them changes.
   */
  /** `guards` are the towers with a guard posted, as "x,y" (run 2, cycle 4). */
  setBuildings(buildings: Placed[], idle: boolean[], plans: PlanView[], guards?: string[]): void;
  /** Draws each resource's piles at the size given, 0 for empty to 4 for full. */
  setStock(sizes: Record<Resource, number>): void;
  setShadows(on: boolean): void;
  /** Draws the finds not yet searched on explored land, and the sights. */
  setFinds(finds: Find[]): void;
  /** Draws the scouts walking, as of game time `time`; they walk on between calls. */
  setWalkers(walkers: Walker[], time: number): void;
  /** Draws the island's people going about their day (REWORK R4). */
  setPeople(people: Person[]): void;
  /** Draws each neighbouring town's hall, homes and people, in its own look (P3c). */
  setTown(towns: TownView[]): void;
  /** The game time now: scouts and people walk on from it between calls. */
  setTime(time: number): void;
  /**
   * Draws the cave the explorer stands in instead of the surface, or the surface again for
   * null (run 3, caves): its open floor, the rock round it, and the mouth's cell.
   */
  setCave(cave: CaveView | null): void;
  /** Highlights a tile, or nothing. */
  /** Lights the tree or rock being cut; false if there is none to light. */
  work(at: { x: number; y: number } | null): boolean;
  select(tile: { x: number; y: number } | null): void;
  /** Where the ground at a tile's centre shows on the canvas, in CSS pixels. */
  /** Where a cell's ground, or a point `lift` above it, shows on screen. */
  screenOf(x: number, y: number, lift?: number): { x: number; y: number };
  /** The trees and rocks drawn, each by its middle on screen, for tests. */
  props(): { id: string; x: number; y: number; shape: string }[];
  /** Walks the character by these places in turn, or no further (none). The stick and keys end it. */
  goTo(path: { x: number; y: number }[]): void;
  /** Whether the character is on the way to a place. */
  going(): boolean;
}

/** A cave as drawn: open cells, rock cells, and the mouth, in game cells (run 3, caves). */
export interface CaveView {
  open: [number, number][];
  /** Each rock cell, with the seam in it, if any (run 3, cycle 2). */
  rock: [number, number, SeamId | null][];
  mouth: { x: number; y: number } | null;
  /** The caves' sights and old workings in view (run 3, cycle 2). */
  sights: { x: number; y: number; id: string }[];
  /** How deep, the ways down in view, and whether the safety lamp lights it (run 3, cycle 4). */
  depth: number;
  downs: { x: number; y: number }[];
  lamp: boolean;
  workings: { x: number; y: number }[];
  /** The mines in view, each turned to face the open floor (run 3, cycle 3). */
  mines: { x: number; y: number; turn: number }[];
}

/** A seam glints in its lump of wall in its ore's colour (run 3, cycle 2). */
const SEAM_COLORS: Record<SeamId, string> = { copper: '#C27A44', iron: '#9A5234', tin: '#8E9BA4' };

/** The cave's light: the explorer's lantern, warm, gone in a few cells, and the dark past it. */
const LANTERN = { color: '#FFB46A', intensity: 3, reach: 7, decay: 1, height: 0.5 };
/** The safety lamp's light is whiter than the lantern's (run 3, cycle 4). */
const LAMP = '#F2F0E6';
/** The floor, the rock and the bed under them, by depth: deeper is cooler (run 3, cycle 4). */
const CAVE_TINTS = [
  { floor: '#B09A80', rock: '#5E4E42', bed: '#2A231E' },
  { floor: '#7C838B', rock: '#48505C', bed: '#1A1E24' },
];
/** The most cells a cave view draws: a disc of balance.ts CAVES.view. */
const CAVE_CELLS = 1024;

/** The neighbouring town as drawn (P3c): its hall and homes, and its people by their doors. */
export interface TownView {
  /** Its look, by its index in balance.ts TOWNS. */
  look: number;
  homes: { x: number; y: number; hall: boolean }[];
  folk: { x: number; y: number }[];
  /** The boundary stones round its own ground (run 2, cycle 1). */
  stones: { x: number; y: number }[];
}

/**
 * Draws the world into `container`. It redraws when something changes and, while `moving` and
 * motion is not reduced, up to FPS times a second for the water. `onTap` gets the revealed or
 * frontier tile that was tapped, or null for empty sky.
 */
export function createScene(
  container: HTMLElement,
  seed: number,
  origin: { x: number; y: number },
  onTap: (tile: { x: number; y: number } | null, prop: { x: number; y: number } | null) => void,
  moving = true,
  /** Gets the index of a person tapped, in the list given to setPeople. */
  onPerson: (index: number) => void = () => undefined,
  /** The nearest-thing button's key, E or Enter on the map, was pressed. */
  onAction: (down: boolean) => void = () => undefined,
  /** What a click there would do, for the word by the mouse, or null. */
  onHover: (
    tile: { x: number; y: number } | null,
    prop: { x: number; y: number } | null,
  ) => string | null = () => null,
): WorldView {
  // The stencil lets the mist draw only where no land was drawn.
  const renderer = new WebGLRenderer({ antialias: true, alpha: true, stencil: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setClearColor(0x000000, 0);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFSoftShadowMap;
  // Shadows are redrawn when something changes, not for each frame of moving water.
  renderer.shadowMap.autoUpdate = false;
  // A phone may take the graphics chip away from a page left in the background, skins and all.
  const redrawSkins = createSkins(renderer);
  renderer.domElement.addEventListener('webglcontextrestored', () => {
    redrawSkins();
    requestRender();
  });
  container.append(renderer.domElement);
  renderer.domElement.setAttribute('role', 'img');
  renderer.domElement.setAttribute(
    'aria-label',
    'Your planet. Walk with W, A, S and D or the arrow keys, drag to turn, and press E for what is near. Tap a tree or a rock to cut it, or the ground to walk there.',
  );
  renderer.domElement.tabIndex = 0;

  const scene = new Scene();
  // Far land fades into haze, measured from the character (render/bend.ts).
  scene.fog = new Fog('#DDE7EE', FOG_NEAR, FOG_FAR);
  const view = createCamera();
  const { camera } = view;
  const globe = createGlobe(seed);
  let globeOpen = false;
  // The character, drawn in the helpers' style and a little larger (docs/PLANET.md section 5).
  const meTarget = { x: 0, y: 0, facing: 0 };
  const meDrawn = { x: 0, y: 0, facing: 0 };
  let meLast = 0;

  const hemi = new HemisphereLight();
  const sun = new DirectionalLight();
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.02;
  scene.add(hemi, sun, sun.target);
  const shadowCam = sun.shadow.camera;
  shadowCam.near = 0.5;
  shadowCam.far = 120;

  const ringMaterial = (opacity: number) =>
    new MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity,
      depthWrite: false,
      side: DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
  const highlight = new Mesh(ringGeometry(), ringMaterial(0.95));
  highlight.visible = false;
  // A fainter ring under the mouse, so a click's tile is known before it is made.
  const hovered = new Mesh(ringGeometry(), ringMaterial(0.45));
  hovered.visible = false;
  scene.add(highlight, hovered);

  const time = { value: 0 };
  const terrainCache: TerrainCache = new Map();
  let land: Land | null = null;
  let tilesNow: Tile[] = [];
  let frontierNow: [number, number][] = [];
  let knownNow = new Set<string>();
  let spentNow = new Set<string>();
  let cutNow = new Map<string, number>();
  let seasonNow: Season = 'summer';
  let frontierSet = new Set<string>();
  let terrainOf = new Map<string, Terrain>();
  let landMeshes: (Mesh | InstancedMesh)[] = [];
  let padKey = '';
  let placed: Placed[] = [];
  let guardsNow = new Set<string>();
  /** Each building's room, and the one the explorer stands in, or -1 (step 5, rooms). */
  let roomsNow: (Room | null)[] = [];
  let insideNow = -1;
  /** The cells under buildings and plans, on land: flattened into pads. A room's second cell
   * is flattened to its first cell's height, so the floor lies level. */
  const padsOf = () =>
    [
      ...placed.flatMap((b) =>
        cellsOf(seed, b).map(([x, y]) => ({ x, y, of: { x: b.x, y: b.y } })),
      ),
      ...plansNow,
      ...townsNow.flatMap((t) => t.homes),
    ].filter((b) => terrainOf.has(key(b.x, b.y)) && terrainOf.get(key(b.x, b.y)) !== 'water');
  let idleNow: boolean[] = [];
  let plansNow: PlanView[] = [];
  let townsNow: TownView[] = [];
  let townMesh: Mesh | null = null;
  let stockNow: Record<Resource, number> = noResources();
  let findsNow: Find[] = [];
  let chosen: { x: number; y: number } | null = null;
  let hoverTile: { x: number; y: number } | null = null;
  const center = new Vector3();
  // Trees sway a little, more at the top, each to its own beat (REWORK R4).
  const swaying = solid(new MeshLambertMaterial({ vertexColors: true }));
  const sway: Material['onBeforeCompile'] = (shader) => {
    shader.uniforms.uTime = time;
    shader.vertexShader =
      'uniform float uTime;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        #ifdef USE_INSTANCING
          vec3 rootAt = instanceMatrix[3].xyz;
        #else
          vec3 rootAt = modelMatrix[3].xyz;
        #endif
        float swayBy = sin(uTime * 1.2 + rootAt.x * 1.7 + rootAt.z * 1.3) * 0.05 * max(position.y, 0.0);
        transformed.x += swayBy;
        transformed.z += swayBy * 0.6;`,
      );
  };
  swaying.onBeforeCompile = sway;
  dress(swaying);
  // The tree or rock under the mouse gets a bright rim: its own shape, a little larger, from inside.
  const rims = {
    sways: solid(new MeshBasicMaterial({ color: '#FFF4C2', side: BackSide })),
    still: solid(new MeshBasicMaterial({ color: '#FFF4C2', side: BackSide })),
  };
  rims.sways.onBeforeCompile = sway;
  const rim = new Mesh<BufferGeometry, Material>(new BufferGeometry(), rims.still);
  rim.matrixAutoUpdate = false;
  rim.frustumCulled = false;
  rim.visible = false;
  scene.add(rim);
  const word = document.createElement('div');
  word.className = 'aim';
  word.hidden = true;
  container.append(word);
  // Soft cloud shadows drift across the ground.
  const clouds = { value: 0 };
  const groundMaterial = solid(new MeshLambertMaterial({ vertexColors: true }));
  groundMaterial.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = time;
    shader.uniforms.uClouds = clouds;
    shader.vertexShader =
      'varying vec2 vCloudAt;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n  vCloudAt = (modelMatrix * vec4(transformed, 1.0)).xz;',
      );
    shader.fragmentShader =
      'uniform float uTime;\nuniform float uClouds;\nvarying vec2 vCloudAt;\n' +
      shader.fragmentShader.replace(
        // Before the fog, or a cloud's shadow would darken the haze.
        '#include <fog_fragment>',
        `
        vec2 cloudAt = vCloudAt * 0.11 + vec2(uTime * 0.018, uTime * 0.011);
        float cloud = sin(cloudAt.x * 1.9 + sin(cloudAt.y * 1.3) * 1.6) *
          sin(cloudAt.y * 1.7 + sin(cloudAt.x * 0.9) * 1.4);
        gl_FragColor.rgb *= 1.0 - uClouds * 0.16 * smoothstep(0.25, 0.7, cloud);
        #include <fog_fragment>`,
      );
  };
  dressGround(groundMaterial);
  const islandRadius = NEAR_RADIUS;
  const meadows = () =>
    findsNow
      .filter((f) => f.kind === 'meadow' && !f.faint)
      .map((f) => [f.x, f.y] as [number, number]);
  let hour = 8;

  /** Height of the ground or water a ring or marker sits on; the mist lies at 0. */
  const groundAt = (x: number, z: number) =>
    land && land.inside(x, z) >= 0.5 ? land.surface(x, z) : 0;
  const screenOf = (x: number, y: number, lift = 0) =>
    view.screenOf(x, y, (below ? 0 : groundAt(x, y)) + lift);

  /** Lays a ring on the ground around a cell's centre. */
  function shapeRing(mesh: Mesh, tile: { x: number; y: number }) {
    const pos = mesh.geometry.getAttribute('position') as BufferAttribute;
    const onLand = !!land?.revealed(tile.x, tile.y);
    for (let i = 0; i < RING_SEGMENTS; i++) {
      const a = (i / RING_SEGMENTS) * Math.PI * 2;
      RING_RADII.forEach((r, k) => {
        const x = tile.x + Math.cos(a) * r;
        const z = tile.y + Math.sin(a) * r;
        pos.setXYZ(i * 3 + k, x, (onLand ? groundAt(x, z) : 0) + 0.02, z);
      });
    }
    pos.needsUpdate = true;
    mesh.geometry.computeBoundingSphere();
  }

  // Drawing: on request, and for moving water while the page shows and motion is allowed.
  let frames = 0;
  let queued = false;
  let dirty = false;
  let lastDraw = 0;
  const reduced = () => document.documentElement.classList.contains('reduce-motion');
  // Reduced motion stills the water, but people and scouts still walk (REWORK R4).
  const flowing = () =>
    !document.hidden && ((moving && (!reduced() || peopleWalking)) || walkersNow.length > 0);
  function frame(t: number) {
    queued = false;
    const gliding = placeMe(t);
    const cutting = placeCuts(t);
    if (gliding) rehover();
    if (walkersNow.length && flowing()) placeWalkers();
    if (peopleNow.length && flowing()) placePeople();
    if (flowing()) placeLife();
    if (dirty || (flowing() && t - lastDraw >= 1000 / FPS - 2)) {
      lastDraw = t;
      // An empty instanced mesh would still cost a draw call.
      for (const child of scene.children)
        if (child instanceof InstancedMesh) child.visible = child.count > 0 && !child.userData.off;
      if (!reduced()) time.value = t / 1000;
      bendAll(scene);
      const drawn = globeOpen ? globe.scene : below ? cave : scene;
      renderer.render(drawn, globeOpen ? globe.camera : camera);
      // North on screen, turned clockwise from up by the view's turn: the compass reads it.
      document.documentElement.style.setProperty('--north', `${view.yaw.toFixed(3)}rad`);
      // Lets end-to-end tests wait for a fresh frame.
      renderer.domElement.dataset.frames = String(++frames);
      if (dirty)
        renderer.domElement.dataset.calls = `${renderer.info.render.calls} ${renderer.info.render.triangles}`;
      dirty = false;
    }
    if (flowing() || gliding || cutting) schedule();
  }
  function schedule() {
    if (queued) return;
    queued = true;
    requestAnimationFrame(frame);
  }
  function requestRender() {
    dirty = true;
    renderer.shadowMap.needsUpdate = true;
    schedule();
  }

  function resize() {
    const w = container.clientWidth;
    const h = container.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h);
    view.resize(w, h);
    globe.resize(w, h);
    requestRender();
  }
  new ResizeObserver(resize).observe(container);
  resize();

  /** The revealed or frontier cell under a pixel, or null. */
  function cellAt(px: number, py: number): { x: number; y: number } | null {
    if (!land) return null;
    const { from, dir } = view.rayAt(px, py);
    // Below, the floor is level: the cell where the ray meets it (end-of-run fix, run 3).
    // The floor bends down with distance as the land does, so the hit is found in a few steps.
    if (below) {
      if (dir.y >= 0) return null;
      let [x, z] = [from.x, from.z];
      for (let i = 0; i < 6; i++) {
        const t =
          (-((x - bendAt.value.x) ** 2 + (z - bendAt.value.y) ** 2) * BEND - from.y) / dir.y;
        [x, z] = [from.x + dir.x * t, from.z + dir.z * t];
      }
      return { x: Math.round(x), y: Math.round(z) };
    }
    const hit = pick(land, from, dir);
    const ok = (x: number, y: number) => land!.revealed(x, y) || frontierSet.has(key(x, y));
    let best: { x: number; y: number } | null = null;
    let near = hit.land ? Infinity : MIST_REACH;
    const [rx, rz] = [Math.round(hit.x), Math.round(hit.z)];
    for (let y = rz - 1; y <= rz + 1; y++)
      for (let x = rx - 1; x <= rx + 1; x++) {
        const d = Math.hypot(x - hit.x, y - hit.z);
        if (d < near && ok(x, y)) [best, near] = [{ x, y }, d];
      }
    return best;
  }

  /**
   * The tree or rock drawn under a point, the frontmost if several are, or null: it stands
   * well above its cell, so the ground behind its crown is not what was meant.
   */
  function propUnder(px: number, py: number): Prop | null {
    if (below) return null;
    let best: Prop | null = null;
    let front = -Infinity;
    const { clientWidth: w, clientHeight: h } = renderer.domElement;
    const { from, dir } = view.rayAt(w / 2, h / 2);
    for (const t of propsNow) {
      // Behind the camera a point still projects onto the screen, mirrored.
      if ((t.x - from.x) * dir.x + (t.y - from.y) * dir.y + (t.z - from.z) * dir.z < 0.5) continue;
      if (Math.hypot(t.x - meTarget.x, t.z - meTarget.y) > PROP_REACH) continue;
      const shape = PROP_SHAPE[t.shape];
      const foot = view.screenOf(t.x, t.z, t.y);
      const top = view.screenOf(t.x, t.z, t.y + shape.tall * t.s);
      const tall = foot.y - top.y;
      const up = (foot.y - py) / tall;
      if (py > foot.y + 4 || up > 1 || foot.y <= front) continue;
      const half = shape.wide + (shape.tip - shape.wide) * Math.max(0, up);
      if (Math.abs(px - foot.x) > tall * half) continue;
      [best, front] = [t, foot.y];
    }
    return best;
  }

  /** The mouse, while it is over the world with no button down. */
  let mouse: { x: number; y: number } | null = null;
  const crowns = {
    round: models.crown(),
    pine: models.pineCrown(),
    peak: models.peak(),
    stones: models.rocks(),
  };
  /** The tree or rock being cut: the next to fall in its cell. */
  let work: { x: number; y: number } | null = null;
  const worked = () => {
    if (!work || below) return null;
    const [x, y] = [work.x, work.y];
    const next = standing.get(key(x, y));
    return (
      propsNow.find(
        (p) => p.cell.x === x && p.cell.y === y && (!p.tree || p.tree.falls === next),
      ) ?? null
    );
  };
  /** Marks what a click would act on: the tree or rock itself, or a ring on open ground. */
  const hoverAt = (at: { x: number; y: number } | null) => {
    mouse = at;
    const tile = at && !globeOpen ? cellAt(at.x, at.y) : null;
    const prop = at && !globeOpen ? propUnder(at.x, at.y) : null;
    const says = tile || prop ? onHover(tile, prop?.cell ?? null) : null;
    // Something with a sheet of its own under the mouse comes first (app.ts, aimed).
    const pointed = prop && (says === 'Chop' || says === 'Break') ? prop : null;
    const lit = pointed ?? worked();
    renderer.domElement.style.cursor = tile || prop ? 'pointer' : '';
    word.hidden = !says;
    if (at && says) {
      if (word.textContent !== says) word.textContent = says;
      word.style.transform = `translate(${at.x + 16}px, ${at.y + 18}px)`;
    }
    const ring = pointed ? null : tile;
    if (lit?.matrix === rimmed && ring?.x === hoverTile?.x && ring?.y === hoverTile?.y) return;
    rimmed = lit?.matrix;
    rim.visible = !!lit;
    if (lit) {
      rim.geometry = crowns[lit.shape];
      rim.material = lit.tree ? rims.sways : rims.still;
      rim.matrix.copy(lit.matrix).scale(new Vector3(1.05, 1.03, 1.05));
    }
    hoverTile = ring;
    hovered.visible = ring !== null;
    if (ring) shapeRing(hovered, ring);
    requestRender();
  };
  let rimmed: Matrix4 | undefined;
  /** The land or the view moved under a mouse that did not. */
  const rehover = () => hoverAt(mouse);

  // Walking: the thumb stick, the keys held, or a place double tapped, in that order.
  let stick = { x: 0, y: 0 };
  const held = new Set<string>();
  let walkTo: { x: number; y: number } | null = null;
  /** Where to after that. */
  let way: { x: number; y: number }[] = [];
  /** A push on screen, up the screen negative, as a direction on the ground. */
  const onGround = (sx: number, sy: number) => {
    const back = viewDir(view.yaw, new Vector3());
    const [fx, fz] = [-back.x, -back.z];
    const f = Math.hypot(fx, fz) || 1;
    // Forward is away from the camera; right is forward turned a quarter clockwise from above.
    return { dx: (fx / f) * -sy + (-fz / f) * sx, dy: (fz / f) * -sy + (fx / f) * sx };
  };
  function intent(): { dx: number; dy: number } {
    if (stick.x || stick.y) return onGround(stick.x, stick.y);
    const k = (keys: string[]) => (keys.some((key) => held.has(key)) ? 1 : 0);
    const sx = k(['d', 'arrowright']) - k(['a', 'arrowleft']);
    const sy = k(['s', 'arrowdown']) - k(['w', 'arrowup']);
    if (sx || sy) {
      const len = Math.hypot(sx, sy);
      return onGround(sx / len, sy / len);
    }
    if (walkTo) {
      const [dx, dy] = [walkTo.x - meTarget.x, walkTo.y - meTarget.y];
      const len = Math.hypot(dx, dy);
      if (len > 0.15) return { dx: dx / len, dy: dy / len };
      walkTo = way.shift() ?? null;
      if (walkTo) return intent();
    }
    return { dx: 0, dy: 0 };
  }
  /** Zooms the view, and past the farthest opens the globe; past the closest of it, closes it. */
  function zoom(factor: number) {
    if (globeOpen) {
      if (!globe.zoom(factor)) globeOpen = false;
    } else if (!view.zoom(factor)) {
      globeOpen = true;
      globe.face(home.x + meTarget.x, home.y + meTarget.y);
      globe.setPlaces(home, { x: home.x + meTarget.x, y: home.y + meTarget.y }, hour);
    }
    renderer.domElement.dataset.globe = String(globeOpen);
    requestRender();
  }

  attachInput(renderer.domElement, {
    stick(x, y) {
      stick = { x, y };
      walkTo = null;
    },
    turn(dx, dy) {
      if (globeOpen) globe.turn(dx, dy);
      else {
        view.turn(dx, dy);
        placeSun();
        faceBulbs();
      }
      requestRender();
    },
    zoom,
    doubleTap(px, py) {
      // The first tap already sent them on their way, or to work: quick clicks on a tree chop it.
      if (globeOpen || !land || walkTo || propUnder(px, py)) return;
      way = [];
      const { from, dir } = view.rayAt(px, py);
      // Below, the floor is level: walk to where the ray meets it.
      if (below && dir.y < 0) {
        const t = -from.y / dir.y;
        walkTo = { x: from.x + dir.x * t, y: from.z + dir.z * t };
        return;
      }
      const hit = pick(land, from, dir);
      if (hit.land) walkTo = { x: hit.x, y: hit.z };
    },
    tap(px, py) {
      if (globeOpen) return;
      // A person tapped on, when the tap is nearer them than the middle of the tile under it.
      const cell = cellAt(px, py);
      const middle = cell ? screenOf(cell.x, cell.y) : null;
      const toMiddle = middle ? Math.hypot(middle.x - px, middle.y - py) : Infinity;
      // Within a person's middle by 16 pixels, or by most of their height when seen up close.
      const near = shown
        .map((s) => ({
          s,
          p: view.screenOf(s.x, s.z, s.y + 0.07),
          tall: Math.abs(view.screenOf(s.x, s.z, s.y + 0.14).y - view.screenOf(s.x, s.z, s.y).y),
        }))
        .map(({ s, p, tall }) => ({
          i: s.i,
          d: Math.hypot(p.x - px, p.y - py),
          r: Math.max(16, tall * 0.6),
        }))
        .filter((c) => c.d <= c.r && c.d < toMiddle)
        .sort((a, b) => a.d - b.d)[0];
      if (near) onPerson(near.i);
      else {
        const prop = propUnder(px, py);
        if (prop?.tree) {
          // The tree clicked is the next to fall in its cell.
          const { i, gone, falls } = prop.tree;
          const k = key(prop.cell.x, prop.cell.y);
          picked.set(k, [...gone, i]);
          standing.set(k, falls);
        }
        onTap(cell, prop?.cell ?? null);
        rehover();
      }
    },
    hover(px, py) {
      hoverAt({ x: px, y: py });
    },
    leave: () => hoverAt(null),
  });
  // W, A, S, D or the arrows walk, E or Enter does the nearest thing, + and - zoom, while
  // nothing else has the focus.
  const canvas = renderer.domElement;
  const mine = (e: KeyboardEvent) =>
    !e.metaKey && !e.ctrlKey && !e.altKey && (e.target === document.body || e.target === canvas);
  const WALK_KEYS = ['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'];
  addEventListener('keydown', (e) => {
    if (!mine(e)) return;
    const k = e.key.toLowerCase();
    if (WALK_KEYS.includes(k)) {
      held.add(k);
      walkTo = null;
      schedule();
    } else if (k === 'e' || (k === 'enter' && e.target === canvas)) {
      // The app strikes at its own pace while the key is held, so its repeats are not blows.
      if (!e.repeat) onAction(true);
    } else if (k === '+' || k === '=' || k === '-') zoom(k === '-' ? 0.8 : 1.25);
    else return;
    e.preventDefault();
  });
  addEventListener('keyup', (e) => {
    const k = e.key.toLowerCase();
    held.delete(k);
    if (k === 'e' || k === 'enter') onAction(false);
  });
  addEventListener('blur', () => {
    held.clear();
    onAction(false);
  });

  /** The turn that points a +z-facing model at a neighbouring water tile, sides first. */
  const towardWater = (x: number, y: number) => {
    const ways = [
      [0, 1],
      [1, 0],
      [0, -1],
      [-1, 0],
      [1, 1],
      [-1, 1],
      [1, -1],
      [-1, -1],
    ];
    const way = ways.find(([dx, dy]) => terrainOf.get(key(x + dx!, y + dy!)) === 'water');
    return way ? Math.atan2(way[0]!, way[1]!) : 0;
  };
  /** A belt lies toward the nearest belt, machine or store beside it, else north to south. */
  const alongBelt = (b: Placed) => {
    const next = placed
      .filter((o) => o !== b && Math.hypot(o.x - b.x, o.y - b.y) <= 1.5)
      .sort((p, q) => Math.hypot(p.x - b.x, p.y - b.y) - Math.hypot(q.x - b.x, q.y - b.y))[0];
    return next ? Math.atan2(next.x - b.x, next.y - b.y) : 0;
  };
  /** A building's turn: docks face the water, the rest a seeded quarter turn and a little. */
  const turnOf = (b: Placed): number =>
    b.type === 'dock' || b.type === 'shipyard'
      ? towardWater(b.x, b.y)
      : b.type === 'belt'
        ? alongBelt(b)
        : quarterOf(seed, b.x, b.y) * (Math.PI / 2) +
          // Rooms stand square, so the walls drawn are the walls walked into (step 5).
          (walled(b.type) ? 0 : (hash2(seed + 102, b.x, b.y) - 0.5) * 2 * TURN_WOBBLE);
  /** Where a building stands: on its pad, or at the old waterline for one on water. */
  const baseOf = (b: Placed) =>
    terrainOf.get(key(b.x, b.y)) === 'water' || !land ? 0 : land.ground(b.x, b.y);
  /** A point at (dx, h, dz) from a building's centre, turned with it. */
  const around = (
    b: { x: number; y: number },
    [dx, h, dz]: readonly [number, number, number],
    turn: number,
  ) => ({
    x: b.x + dx * Math.cos(turn) + dz * Math.sin(turn),
    y: h,
    z: b.y - dx * Math.sin(turn) + dz * Math.cos(turn),
  });

  const buildingMaterial = dress(solid(new MeshLambertMaterial({ vertexColors: true })));
  /** Replaces an instanced mesh with a larger one of the same kind. */
  const grow = (mesh: InstancedMesh, size: number) => {
    scene.remove(mesh);
    mesh.dispose();
    const next = new InstancedMesh(mesh.geometry, mesh.material as Material, size);
    next.count = 0;
    next.frustumCulled = false;
    next.visible = mesh.visible;
    next.castShadow = mesh.castShadow;
    scene.add(next);
    return next;
  };
  const empty = (geometry: BufferGeometry, material: Material) => {
    const mesh = new InstancedMesh(geometry, material, 16);
    mesh.count = 0;
    mesh.frustumCulled = false;
    scene.add(mesh);
    return mesh;
  };
  // Figures cast no shadow: too small to show one, and it would cost a draw call.
  // Find markers glow a little, so they still show at night.
  let marks = empty(
    models.findMarker(),
    new MeshLambertMaterial({ vertexColors: true, emissive: P.light, emissiveIntensity: 0.7 }),
  );
  let markers = empty(
    new OctahedronGeometry(0.07),
    new MeshLambertMaterial({ color: P.idle, emissive: P.idle, emissiveIntensity: 0.25 }),
  );
  // Night lights: a warm pool on the ground and a soft glow at the window or flame.
  const glow = (opacity: number) =>
    new MeshBasicMaterial({
      map: radialTexture(),
      color: P.light,
      transparent: true,
      opacity,
      blending: AdditiveBlending,
      depthWrite: false,
    });
  let pools = empty(new PlaneGeometry(POOL, POOL).rotateX(-Math.PI / 2), glow(0));
  // Pools are firelight: warmer than the windows, so the warmth they mark reads on green grass.
  (pools.material as MeshBasicMaterial).color.set(P.fire);
  let bulbs = empty(new PlaneGeometry(0.42, 0.42), glow(0));
  let lit: { x: number; y: number; z: number; pool: number }[] = [];
  const buildingGeometry = new Map<string, BufferGeometry>();
  /** A building's model by kind: its type, and for a room "wide" and "low" as they apply. */
  const modelOf = (kind: string): BufferGeometry => {
    const [type, ...rest] = kind.split(' ') as [Placed['type'], ...string[]];
    if (rest.includes('guard')) return models.guardedTower();
    if (!walled(type)) return models.buildingModels[type]();
    const room = models.roomModel(type as models.WalledId, rest.includes('wide'));
    return rest.includes('open') ? room.open : room.closed;
  };
  /** Where a building is drawn from: its room's centre, or its cell. */
  const centre = (b: Placed): Placed => {
    const r = roomOf(seed, b);
    return r ? { ...b, x: r.x, y: r.y } : b;
  };
  let buildingMeshes: (InstancedMesh | Mesh)[] = [];
  let findMeshes: Mesh[] = [];
  // A plan is its building drawn faint, rising inside a scaffold of poles.
  const ghostMaterial = dress(
    new MeshLambertMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
    }),
  );
  let ghostMeshes: InstancedMesh[] = [];
  let poles = empty(models.pole(), buildingMaterial);
  poles.castShadow = true;
  // One mesh of pieces for each resource's piles.
  const piles = Object.fromEntries(
    RESOURCES.map((res) => {
      // Small props: a shadow barely shows and would cost a draw call per resource.
      const mesh = empty(models.pieces[res].model(), buildingMaterial);
      mesh.receiveShadow = true;
      return [res, mesh];
    }),
  ) as Record<Resource, InstancedMesh>;
  const findGeometry = new Map<keyof typeof models.findModels, BufferGeometry>();
  // Scouts walking: where each is follows from the game clock, carried on between updates.
  let walkersNow: Walker[] = [];
  let walkClock = { game: 0, real: 0 };
  /** Game time now: the last time given, carried on by the real clock while time runs. */
  const clockNow = () =>
    walkClock.game + (moving ? (performance.now() - walkClock.real) / 1000 : 0);
  // People: where each is follows from the clock; workers stand at their building's spots.
  let peopleNow: Person[] = [];
  let peopleWalking = false;
  let wornNow = new Set<string>();
  let wornKey = '';
  let workSpots = new Map<string, { x: number; y: number; z: number }>();
  let shown: { i: number; x: number; y: number; z: number; facing: number }[] = [];
  /** Loads held over the head, drawn with the animals. */
  let carriedNow: { x: number; y: number; z: number; facing: number }[] = [];
  // Animals, chimney smoke, the crops and the weather (REWORK R4): small things that move.
  let habitat: Habitat | null = null;
  // All the animals and loads in one mesh, rebuilt as they move: one draw call for all.
  const kinds = {
    ...models.animals,
    person: models.helper,
    crop: models.crops,
    load: () => models.pieces.supplies.model().scale(0.45, 0.45, 0.45),
    bit: models.drillBit,
    bike: models.bikeFrame,
    wheel: models.bikeWheel,
    car: models.car,
    van: models.van,
    boat: models.boat,
    raft: models.raft,
    ship: models.ship,
  };
  const shapes = Object.fromEntries(
    Object.entries(kinds).map(([kind, model]) => {
      const g = model();
      const part = (name: string) => g.getAttribute(name).array as Float32Array;
      return [
        kind,
        { pos: part('position'), normal: part('normal'), color: part('color'), skin: part('skin') },
      ];
    }),
  ) as Record<keyof typeof kinds, Record<'pos' | 'normal' | 'color' | 'skin', Float32Array>>;
  // Room for every animal, every person and their load, and the crops of 60 farms.
  const herdRoom =
    (LIFE.animals + 2 * LIFE.most + 60 + DRILLS_DRAWN + 5) *
    Math.max(...Object.values(shapes).map((s) => s.pos.length));
  const herd = new Mesh(
    new BufferGeometry()
      .setAttribute('position', new BufferAttribute(new Float32Array(herdRoom), 3))
      .setAttribute('normal', new BufferAttribute(new Float32Array(herdRoom), 3))
      .setAttribute('color', new BufferAttribute(new Float32Array(herdRoom), 3))
      .setAttribute('skin', new BufferAttribute(new Float32Array(herdRoom), 3)),
    buildingMaterial,
  );
  herd.frustumCulled = false;
  herd.visible = false;
  scene.add(herd);
  let puffs = empty(
    new IcosahedronGeometry(1, 1),
    softened(
      new MeshLambertMaterial({
        color: '#EDEDF0',
        transparent: true,
        opacity: 0.6,
        depthWrite: false,
      }),
    ),
  );
  let chimneys: { x: number; y: number; z: number }[] = [];
  /** Drills whose bit turns, drawn with the animals. */
  let drills: Placed[] = [];
  const DROPS = 500;
  const drops = new Points(
    new BufferGeometry().setAttribute(
      'position',
      new BufferAttribute(new Float32Array(DROPS * 3), 3),
    ),
    new PointsMaterial({
      sizeAttenuation: false,
      transparent: true,
      opacity: 0.75,
      depthWrite: false,
    }),
  );
  drops.frustumCulled = false;
  drops.visible = false;
  scene.add(drops);
  const RIPE = new Color('#D9B44A');
  const WHITE = new Color('#FFFFFF');
  const GREEN = new Color(P.tree);
  function placeLife() {
    const now = clockNow();
    // Animals, by the game clock.
    // Crops grow through the year.
    const g = growth(now);
    const farms = g.height > 0 ? placed.filter((b) => b.type === 'farm').slice(0, 60) : [];
    const out: {
      kind: keyof typeof kinds;
      x: number;
      y: number;
      z: number;
      facing: number;
      stretch?: number;
      tint?: Color;
      /** A turn about the shape's own x axis, before it faces: a wheel rolling. */
      spin?: number;
    }[] = [
      ...(habitat ? creatures(habitat, now) : []).map((c) => ({
        ...c,
        y: groundAt(c.x, c.z) + c.lift,
      })),
      ...shown.map((s) => ({ ...s, kind: 'person' as const })),
      ...carriedNow.map((c) => ({ ...c, kind: 'load' as const, y: c.y + 0.17 })),
      ...farms.map((b) => ({
        kind: 'crop' as const,
        x: b.x,
        y: baseOf(b),
        z: b.y,
        facing: turnOf(b),
        stretch: g.height,
        tint: g.ripe ? RIPE : GREEN,
      })),
      // A drill's bit turns by the drawing clock, so it moves only while the page draws.
      ...drills.map((b, n) => ({
        kind: 'bit' as const,
        x: b.x,
        y: baseOf(b),
        z: b.y,
        facing: time.value * 2.4 + n,
      })),
      ...vehicleShapes(),
    ];
    const [pos, normal, color, skin] = (['position', 'normal', 'color', 'skin'] as const).map(
      (name) => herd.geometry.getAttribute(name) as BufferAttribute,
    ) as [BufferAttribute, BufferAttribute, BufferAttribute, BufferAttribute];
    let v = 0;
    for (const c of out) {
      const shape = shapes[c.kind];
      skin.array.set(shape.skin, v * 3);
      const [cos, sin] = [Math.cos(c.facing), Math.sin(c.facing)];
      const [stretch, tint] = [c.stretch ?? 1, c.tint ?? WHITE];
      const [sc, ss] = [Math.cos(c.spin ?? 0), Math.sin(c.spin ?? 0)];
      for (let i = 0; i < shape.pos.length; i += 3, v++) {
        const [px, qy, qz] = [shape.pos[i]!, shape.pos[i + 1]!, shape.pos[i + 2]!];
        const [nx, my, mz] = [shape.normal[i]!, shape.normal[i + 1]!, shape.normal[i + 2]!];
        const [py, pz] = [qy * sc - qz * ss, qy * ss + qz * sc];
        const [ny, nz] = [my * sc - mz * ss, my * ss + mz * sc];
        // Turned about the up axis, as an Object3D's rotation.y turns it.
        pos.setXYZ(v, c.x + px * cos + pz * sin, c.y + py * stretch, c.z - px * sin + pz * cos);
        normal.setXYZ(v, nx * cos + nz * sin, ny, -nx * sin + nz * cos);
        color.setXYZ(
          v,
          shape.color[i]! * tint.r,
          shape.color[i + 1]! * tint.g,
          shape.color[i + 2]! * tint.b,
        );
      }
    }
    herd.geometry.setDrawRange(0, v);
    pos.needsUpdate = normal.needsUpdate = color.needsUpdate = skin.needsUpdate = true;
    herd.visible = v > 0;
    // Smoke rises from homes, by the drawing clock, so it stills with reduced motion.
    const t = time.value;
    const smoke = chimneys.flatMap((c, n) =>
      [0, 1, 2].map((k) => ({ c, ph: (t / 4 + k / 3 + n * 0.37) % 1 })),
    );
    if (smoke.length > puffs.instanceMatrix.count) puffs = grow(puffs, smoke.length * 2);
    smoke.forEach(({ c, ph }, k) => {
      dummy.position.set(c.x + 0.12 * ph, c.y + 0.42 * ph, c.z + 0.05 * ph);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.setScalar(0.03 + 0.05 * ph);
      dummy.updateMatrix();
      puffs.setMatrixAt(k, dummy.matrix);
    });
    dummy.scale.setScalar(1);
    puffs.count = smoke.length;
    puffs.visible = smoke.length > 0;
    puffs.instanceMatrix.needsUpdate = true;
    // Rain in spring, snow in winter, falling over the island; none with reduced motion.
    const sky = reduced() ? null : weather(seed, now);
    drops.visible = !!sky && !!land;
    if (!sky || !land) return;
    const material = drops.material as PointsMaterial;
    material.color.set(sky === 'rain' ? '#C9D7E8' : '#FFFFFF');
    material.size = sky === 'rain' ? 1.6 : 3;
    const fall = sky === 'rain' ? 5 : 0.5;
    const fallen = drops.geometry.getAttribute('position') as BufferAttribute;
    for (let i = 0; i < DROPS; i++) {
      const [a, b, c] = [hash2(seed, i, 1), hash2(seed, i, 2), hash2(seed, i, 3)];
      const drift = sky === 'snow' ? 0.2 * Math.sin(t * 0.8 + i) : 0;
      fallen.setXYZ(
        i,
        center.x + (a - 0.5) * 2 * islandRadius + drift,
        4 - ((c * 4 + t * fall) % 4),
        center.z + (b - 0.5) * 2 * islandRadius,
      );
    }
    fallen.needsUpdate = true;
  }
  /** The buildings, for placePeople, whose own list of who shows shadows the name. */
  const buildingsNow = () => placed;
  function placePeople() {
    const now = clockNow();
    const carried: { x: number; y: number; z: number; facing: number }[] = [];
    const placed: ((typeof shown)[number] & { facing: number })[] = [];
    let walking = false;
    // Who is home in the open room, counted so each stands in their own place (step 5).
    const homes = buildingsNow();
    const homeIndex = new Map(homes.map((b, n) => [key(b.x, b.y), n]));
    const count = new Map<number, number>();
    peopleNow.forEach((p, i) => {
      const q = pose(p, now);
      // Drawn behind the explorer instead.
      if (q.doing === 'with you') return;
      if (q.doing === 'asleep' || q.doing === 'home') {
        // Only the room the explorer stands in shows its people; the rest are under a roof.
        const n = homeIndex.get(key(p.home[0], p.home[1]));
        const r = n === insideNow ? roomsNow[n] : null;
        if (!r || n === undefined) return;
        const k = count.get(n) ?? 0;
        count.set(n, k + 1);
        const u = -r.long + 0.14 + ((k * 0.21) % (2 * r.long - 0.28));
        const v = k % 2 ? -0.08 : 0.04;
        const x = r.x + u * r.along[0] + v * r.front[0];
        const z = r.y + u * r.along[1] + v * r.front[1];
        const facing = Math.atan2(r.front[0], r.front[1]) + (k % 2 ? 0 : Math.PI);
        placed.push({ i, x, y: baseOf(homes[n]!) + 0.012, z, facing });
        return;
      }
      if (q.doing === 'working') {
        const spot = workSpots.get(`${p.job},${p.slot}`);
        if (spot) placed.push({ i, ...spot, facing: 0 });
        return;
      }
      if (q.doing !== 'idle') walking = true;
      const at = { i, x: q.x, y: groundAt(q.x, q.z), z: q.z, facing: q.facing };
      placed.push(at);
      if (q.carrying) carried.push(at);
    });
    // A load held over the head: a small crate of what they make, drawn with the animals.
    carriedNow = carried;
    shown = placed;
    peopleWalking = walking;
  }
  let scouts = empty(models.helper(), buildingMaterial);
  scouts.castShadow = true;
  function placeWalkers() {
    const now = clockNow();
    if (walkersNow.length > scouts.instanceMatrix.count)
      scouts = grow(scouts, walkersNow.length * 2);
    walkersNow.forEach((w, i) => {
      const last = w.path.length - 1;
      const d = Math.max(0, (now - w.left) * SCOUT.speed);
      // Out along the way, then back along it.
      const at = Math.max(0, Math.min(last, d <= last ? d : 2 * last - d));
      const k = Math.min(last, Math.floor(at));
      const [ax, az] = w.path[k]!;
      const [bx, bz] = w.path[Math.min(last, k + 1)]!;
      const x = ax + (bx - ax) * (at - k);
      const z = az + (bz - az) * (at - k);
      dummy.position.set(x, groundAt(x, z), z);
      dummy.rotation.set(0, Math.atan2(bx - ax, bz - az) + (d > last ? Math.PI : 0), 0);
      // Twice a helper's size, so a scout out in the open is easy to follow.
      dummy.scale.setScalar(2);
      dummy.updateMatrix();
      scouts.setMatrixAt(i, dummy.matrix);
    });
    dummy.scale.setScalar(1);
    scouts.count = walkersNow.length;
    scouts.instanceMatrix.needsUpdate = true;
  }
  const dummy = new Object3D();
  const up = new Vector3(0, 1, 0);
  // The explorer, with legs and arms that swing as it walks (docs/PLANET.md section 5).
  const character = new Group();
  const parts = models.explorer();
  const body = new Mesh(parts.body, buildingMaterial);
  body.castShadow = true;
  character.add(body);
  const limbs = new InstancedMesh(parts.limb, buildingMaterial, 4);
  limbs.castShadow = true;
  limbs.frustumCulled = false;
  character.add(limbs);
  // Left leg, right leg, left arm, right arm: joint, width and length, colour, outward tilt.
  const LIMBS = [
    { x: -0.016, y: 0.078, w: 0.024, len: 0.074, color: parts.legColor, tilt: 0 },
    { x: 0.016, y: 0.078, w: 0.024, len: 0.074, color: parts.legColor, tilt: 0 },
    { x: -0.045, y: 0.142, w: 0.017, len: 0.062, color: parts.armColor, tilt: -0.12 },
    { x: 0.045, y: 0.142, w: 0.017, len: 0.062, color: parts.armColor, tilt: 0.12 },
  ];
  LIMBS.forEach((l, i) => limbs.setColorAt(i, new Color(l.color)));
  /** Turns the right arm alone, for a blow. */
  function poseArm(turn: number) {
    const l = LIMBS[3]!;
    dummy.position.set(l.x, l.y, 0);
    dummy.rotation.set(turn, 0, l.tilt);
    dummy.scale.set(l.w, l.len, l.w);
    dummy.updateMatrix();
    limbs.setMatrixAt(3, dummy.matrix);
    dummy.scale.setScalar(1);
    limbs.instanceMatrix.needsUpdate = true;
  }
  /** Poses the limbs: `swing` swings the legs one way and the arms the other. */
  function poseLimbs(swing: number) {
    LIMBS.forEach((l, i) => {
      const leg = i < 2;
      const sign = i % 2 ? -1 : 1;
      dummy.position.set(l.x, l.y, 0);
      dummy.rotation.set(swing * sign * (leg ? 1 : -0.8), 0, l.tilt);
      dummy.scale.set(l.w, l.len, l.w);
      dummy.updateMatrix();
      limbs.setMatrixAt(i, dummy.matrix);
    });
    dummy.scale.setScalar(1);
    limbs.instanceMatrix.needsUpdate = true;
  }
  poseLimbs(0);
  const tools = {
    axe: new Mesh(models.tool('axe'), buildingMaterial),
    pick: new Mesh(models.tool('pick'), buildingMaterial),
  };
  for (const m of Object.values(tools)) {
    m.visible = false;
    m.position.set(LIMBS[3]!.x, LIMBS[3]!.y, 0);
    m.renderOrder = 2;
    character.add(m);
  }

  // Cutting by hand: the arm's swing, the shaking tree, the falling one, chips and what lies
  // about. All of it runs on the page's clock and only while something moves.
  const SWING_MS = 360;
  const FALL_MS = 750;
  const HOLD_MS = 900;
  let swungAt = -Infinity;
  let holding: 'axe' | 'pick' | null = null;
  const shakes: { mesh: InstancedMesh; i: number; at: Matrix4; t: number; way: number }[] = [];
  const falls: { mesh: Mesh; t: number; axis: Vector3; turn: Quaternion }[] = [];
  let chips: { x: number; y: number; z: number; v: Vector3; t: number; color: Color }[] = [];
  let lying: { x: number; y: number; res: Resource; n: number }[] = [];
  const BIT_COLOR: Partial<Record<Resource, string>> = {
    wood: '#9A6A3F',
    stone: '#A9A69C',
    ore: '#B0623A',
    tin: '#C9D2D8',
  };
  const BITS = 480;
  /** Trunks and stones over the water near the character (sim/cross.ts). */
  let over: Record<string, Crossing> = {};
  /** How high the character stands: on the ground, or on what lies over the water. */
  const footing = (x: number, y: number) =>
    groundAt(x, y) + (key(Math.round(x), Math.round(y)) in over ? 0.05 : 0);
  const bits = new InstancedMesh(models.bit(), buildingMaterial, BITS);
  bits.count = 0;
  bits.frustumCulled = false;
  scene.add(bits);
  /** The turn of the striking arm at `t`: up over the shoulder, then down hard; null at rest. */
  function armAt(t: number): number | null {
    const e = (t - swungAt) / SWING_MS;
    if (e < 0 || e > 1) return null;
    return e < 0.45
      ? -0.9 - 1.8 * Math.sin((e / 0.45) * (Math.PI / 2))
      : -2.7 + 2.1 * Math.min(1, (e - 0.45) / 0.2);
  }
  /** Moves what cutting set going; true while any of it still moves. */
  function placeCuts(t: number): boolean {
    const arm = armAt(t);
    if (arm !== null) poseArm(arm);
    for (const [kind, m] of Object.entries(tools)) {
      m.visible = kind === holding && t - swungAt < HOLD_MS;
      m.rotation.set(arm ?? -0.6, 0, LIMBS[3]!.tilt);
    }
    if (arm === null && t - swungAt < HOLD_MS && holding) poseArm(-0.6);
    for (let n = shakes.length - 1; n >= 0; n--) {
      const s = shakes[n]!;
      const e = (t - s.t) / 320;
      dummy.position.set(0, 0, 0);
      const lean = e < 1 ? 0.09 * Math.sin(e * 16) * (1 - e) : 0;
      dummy.rotation.set(Math.cos(s.way) * lean, 0, -Math.sin(s.way) * lean);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      const place = new Vector3().setFromMatrixPosition(s.at);
      const m = dummy.matrix
        .clone()
        .multiply(s.at.clone().setPosition(0, 0, 0))
        .setPosition(place);
      s.mesh.setMatrixAt(s.i, e < 1 ? m : s.at);
      s.mesh.instanceMatrix.needsUpdate = true;
      if (e >= 1) shakes.splice(n, 1);
    }
    for (let n = falls.length - 1; n >= 0; n--) {
      const f = falls[n]!;
      const e = Math.max(0, (t - f.t) / FALL_MS);
      // Slowly at first, then all at once, as a tree goes.
      const turned = new Quaternion().setFromAxisAngle(f.axis, Math.min(1, e * e) * 1.5);
      f.mesh.quaternion.copy(turned.multiply(f.turn));
      if (e < 1.25) continue;
      scene.remove(f.mesh);
      falls.splice(n, 1);
    }
    chips = chips.filter((c) => t - c.t < 520);
    placeBits(t);
    const busy = t - swungAt < HOLD_MS || shakes.length + falls.length + chips.length > 0;
    if (busy) dirty = true;
    return busy;
  }
  const BARK = new Color('#7D5533');
  const PEBBLE = new Color('#A9A69C');
  function placeBits(t: number) {
    let n = 0;
    const put = (
      x: number,
      y: number,
      z: number,
      turn: number,
      long: number,
      thick: number,
      color: Color,
      flat = false,
    ) => {
      if (n >= BITS) return;
      dummy.position.set(x, y, z);
      dummy.rotation.set(0, turn, flat ? Math.PI / 2 : 0);
      dummy.scale.set(long, thick, thick);
      dummy.updateMatrix();
      bits.setMatrixAt(n, dummy.matrix);
      bits.setColorAt(n++, color);
    };
    for (const d of lying) {
      const color = new Color(BIT_COLOR[d.res] ?? '#ffffff');
      const turn = hash2(seed, Math.round(d.x * 50), Math.round(d.y * 50)) * 6.28;
      const y = below ? 0 : groundAt(d.x, d.y);
      if (d.res === 'wood') put(d.x, y + 0.024, d.y, turn, 0.17, 0.048, color);
      else put(d.x, y + 0.026, d.y, turn, 0.07, 0.06, color);
    }
    for (const [k, kind] of Object.entries(over)) {
      const [x, y] = k.split(',').map(Number) as [number, number];
      if (Math.hypot(x - meTarget.x, y - meTarget.y) > VIEW.radius) continue;
      const top = groundAt(x, y);
      if (kind !== 'stones') {
        // Each cell's length overlaps the next, and at the ends the bank.
        put(x, top - 0.01, y, kind === 'log-x' ? 0 : Math.PI / 2, 1.35, 0.13, BARK);
        continue;
      }
      for (let i = 0; i < 5; i++) {
        const [a, b] = [hash2(seed + i, x, y), hash2(seed + 9 + i, x, y)];
        const at = i ? (i * Math.PI) / 2 + a : 0;
        const r = i ? 0.33 : 0;
        const wide = 0.22 + 0.1 * a;
        put(x + r * Math.cos(at), top, y + r * Math.sin(at), b * 6, 0.09, wide, PEBBLE, true);
      }
    }
    for (const c of chips) {
      const e = (t - c.t) / 1000;
      if (e < 0) continue;
      put(
        c.x + c.v.x * e,
        c.y + c.v.y * e - 2.2 * e * e,
        c.z + c.v.z * e,
        e * 14,
        0.022,
        0.01,
        c.color,
      );
    }
    bits.count = n;
    bits.instanceMatrix.needsUpdate = true;
    if (bits.instanceColor) bits.instanceColor.needsUpdate = true;
  }
  let stride = 0;
  // Behind a roof or a tree the character still shows, flat and cool, so they are never lost. It
  // is drawn after the world and before the character, only where something stands in front.
  const ghost = new Mesh(
    parts.body,
    new MeshBasicMaterial({
      color: '#A9B8CF',
      vertexColors: true,
      depthFunc: GreaterDepth,
      depthWrite: false,
    }),
  );
  ghost.renderOrder = 1;
  body.renderOrder = limbs.renderOrder = 2;
  character.add(ghost);
  // Whoever walks along follows a few steps behind, drawn a little under the character's size.
  const mate = new Mesh(models.helper('#7A5C8E'), buildingMaterial);
  mate.scale.setScalar(1.3);
  mate.visible = false;
  const mateAt = new Vector2(NaN, NaN);
  // The next tree to fall in each cell of the drawn forest, and what a falling one is made of.
  let standing = new Map<string, Standing>();
  /** Every tree and rock drawn, with its cell, for the mouse and taps. */
  let propsNow: Prop[] = [];
  /**
   * The trees picked in each cell, in order: the one clicked is the one that falls.
   * shortcut: not saved, so after a reload other stumps of the same patch may show; save it
   * when that is noticed.
   */
  const picked = new Map<string, number[]>();
  const fallen = { round: models.crown(), pine: models.pineCrown() };
  const tints = new Map<string, MeshLambertMaterial>();
  const tinted = (color: Color) => {
    const id = color.getHexString();
    let m = tints.get(id);
    if (!m)
      tints.set(id, (m = dress(solid(new MeshLambertMaterial({ vertexColors: true, color })))));
    return m;
  };
  function placeMate(h: number, step: number) {
    mate.visible = !!mate.userData.on && character.visible;
    if (!mate.visible) return;
    // On a bike or in a boat they sit right behind.
    const gap = wheels.riding ? 0.13 : 0.42;
    let [x, y] = [mateAt.x - meDrawn.x, mateAt.y - meDrawn.y];
    if (wheels.riding || !(Math.hypot(x, y) < 3))
      [x, y] = [-Math.sin(meDrawn.facing) * gap, -Math.cos(meDrawn.facing) * gap];
    const pull = Math.min(1, gap / (Math.hypot(x, y) || 1));
    mateAt.set(meDrawn.x + x * pull, meDrawn.y + y * pull);
    const ground = wheels.riding ? h : land && !below ? footing(mateAt.x, mateAt.y) : 0;
    mate.position.set(mateAt.x, ground + step + (wheels.riding === 'bike' ? SADDLE : 0), mateAt.y);
    mate.rotation.set(0, Math.atan2(-x, -y), 0);
  }
  scene.add(character, mate);
  // The cave below (run 3, caves): a scene of its own, drawn instead of the surface while the
  // explorer is below. No roof, and the rock cut low, as a room's walls are; the explorer's
  // lantern is its only warm light, with daylight falling in at the mouth.
  const cave = new Scene();
  cave.background = new Color('#07070A');
  // No fog below: it thickened with the camera's distance, so a wide view went black. The
  // lantern's falloff and the view's rim are the dark (end-of-run fix, run 3).
  const lantern = new PointLight(LANTERN.color, LANTERN.intensity, LANTERN.reach, LANTERN.decay);
  const daylight = new PointLight('#BFD4F0', 1.6, 3, 1.2);
  const caveMaterial = dress(new MeshLambertMaterial({ vertexColors: true }));
  // Bent as the land is, so the dark is measured from the explorer, not the camera.
  bend(caveMaterial);
  // Floor stones overlap into one rounded floor; the rock is round lumps (screen rule 1).
  const caveFloor = new InstancedMesh(
    models.caveStone(new CylinderGeometry(0.7, 0.72, 0.02, 14).translate(0, -0.01, 0)),
    caveMaterial,
    CAVE_CELLS,
  );
  const caveRock = new InstancedMesh(
    models.caveStone(new IcosahedronGeometry(0.5, 1)),
    caveMaterial,
    CAVE_CELLS,
  );
  // The sights and the old workings' props, merged into one mesh as the view moves (run 3).
  const thingsMaterial = dress(new MeshLambertMaterial({ vertexColors: true }));
  bend(thingsMaterial);
  const caveThings = new Mesh(new BufferGeometry(), thingsMaterial);
  const [sightModel, propsModel, mineModel, crystalModel, shaftModel] = [
    models.caveSight(),
    models.timberProps(),
    models.buildingModels.mine(),
    models.crystalHall(),
    models.shaft(),
  ];
  caveFloor.frustumCulled = caveRock.frustumCulled = caveThings.frustumCulled = false;
  cave.add(new AmbientLight('#8A7A6A', 1.1), lantern, daylight, caveFloor, caveRock, caveThings);
  let below = false;
  // Vehicles (P3a, P3b), drawn with the animals so they cost no draw of their own: under the
  // character while ridden, the bike's wheels turning with the ground, or standing where left.
  const wheels = {
    at: {} as Partial<Record<VehicleId, { x: number; y: number }>>,
    facing: {} as Partial<Record<VehicleId, number>>,
    riding: null as VehicleId | null,
    turn: 0,
  };
  /** The saddle lifts the rider this much. */
  const SADDLE = 0.03;
  /** Each vehicle's shapes as the animals' mesh draws them: the bike a frame and two wheels. */
  type Shape = {
    kind: 'bike' | 'wheel' | 'car' | 'van' | 'boat' | 'ship' | 'raft';
    x: number;
    y: number;
    z: number;
    facing: number;
    spin?: number;
  };
  function vehicleShapes(): Shape[] {
    if (!land) return [];
    return (Object.keys(wheels.at) as VehicleId[]).flatMap((id): Shape[] => {
      const ridden = wheels.riding === id;
      const at = ridden ? { x: meDrawn.x, y: meDrawn.y } : wheels.at[id]!;
      const facing = ridden ? meDrawn.facing : (wheels.facing[id] ?? 0);
      const y = groundAt(at.x, at.y);
      if (id !== 'bike') return [{ kind: id, x: at.x, y, z: at.y, facing }];
      const { radius, axle } = models.BIKE;
      return [
        { kind: 'bike' as const, x: at.x, y, z: at.y, facing },
        ...[-1, 1].map((side) => ({
          kind: 'wheel' as const,
          x: at.x + side * axle * Math.sin(facing),
          y: y + radius,
          z: at.y + side * axle * Math.cos(facing),
          facing,
          spin: wheels.turn + side,
        })),
      ];
    });
  }

  function placeSun() {
    lightDirection(hourAt(), sun.position)
      .applyAxisAngle(up, view.yaw - START_YAW)
      .multiplyScalar(40)
      .add(center);
    sun.target.position.copy(center);
  }

  /** Turns each window's glow to face the camera. */
  function faceBulbs() {
    lit.forEach((p, i) => {
      dummy.position.set(p.x, p.y, p.z);
      dummy.rotation.copy(camera.rotation);
      dummy.updateMatrix();
      bulbs.setMatrixAt(i, dummy.matrix);
    });
    bulbs.instanceMatrix.needsUpdate = true;
  }

  /** The hour drawn where the character stands: the sun follows longitude (docs/PLANET.md 4). */
  const hourAt = () => (((hour + (meTarget.x / W) * 24) % 24) + 24) % 24;
  let home = { x: 0, y: 0 };
  /** Glides the drawn character toward its place; true while it is still on the way. */
  function placeMe(t: number): boolean {
    const dt = Math.min(0.1, (t - (meLast || t)) / 1000);
    meLast = t;
    let [dx, dy] = [meTarget.x - meDrawn.x, meTarget.y - meDrawn.y];
    // Across the seam the place jumps a whole world; the drawing jumps with it.
    const jumped = Math.hypot(dx, dy) > 6;
    if (jumped) [meDrawn.x, meDrawn.y, dx, dy] = [meTarget.x, meTarget.y, 0, 0];
    const k = Math.min(1, dt * 12);
    meDrawn.x += dx * k;
    meDrawn.y += dy * k;
    const turnBy = Math.atan2(
      Math.sin(meTarget.facing - meDrawn.facing),
      Math.cos(meTarget.facing - meDrawn.facing),
    );
    meDrawn.facing += turnBy * k;
    const h = land && !below ? footing(meDrawn.x, meDrawn.y) : 0;
    lantern.position.set(meDrawn.x, h + LANTERN.height, meDrawn.y);
    const moving = Math.hypot(dx, dy) > 0.002;
    // Legs and arms swing while walking and settle when standing; a little bob with each step.
    // On the bike the legs pedal, the arms hold the bars and the wheels turn with the ground.
    const walking = moving && !reduced();
    stride = walking ? stride + dt * 11 : stride * (1 - k);
    const cycling = wheels.riding === 'bike';
    const swing = walking ? Math.sin(stride) * (cycling ? 0.45 : 0.7) : 0;
    poseLimbs(swing);
    const bob = walking && !wheels.riding ? Math.abs(Math.cos(stride)) * 0.008 : 0;
    character.position.set(meDrawn.x, h + bob + (cycling ? SADDLE : 0), meDrawn.y);
    // In a car or a van the explorer sits inside, out of sight; in a boat or a ship they show.
    character.visible = !wheels.riding || cycling || !!VEHICLES[wheels.riding].on;
    character.rotation.set(0, meDrawn.facing, 0);
    placeMate(h, walking && !wheels.riding ? Math.abs(Math.sin(stride)) * 0.008 : 0);
    // A jump carries the ridden vehicle along too.
    if (wheels.riding && (moving || jumped)) {
      if (walking) wheels.turn += (Math.hypot(dx, dy) * k) / models.BIKE.radius;
      if (!flowing()) placeLife();
    }
    view.follow(meDrawn.x, h, meDrawn.y);
    bendAt.value.set(meDrawn.x, meDrawn.y);
    // Shadows and weather follow the character, refreshed each cell walked.
    if (Math.hypot(center.x - meDrawn.x, center.z - meDrawn.y) > 1) {
      center.set(meDrawn.x, 0, meDrawn.y);
      placeSun();
      renderer.shadowMap.needsUpdate = true;
    }
    if (moving) dirty = true;
    return moving || Math.abs(turnBy) > 0.01;
  }

  function buildLand() {
    for (const mesh of landMeshes) {
      scene.remove(mesh);
      mesh.geometry.dispose();
      if (mesh instanceof InstancedMesh) mesh.dispose();
    }
    terrainOf = new Map(tilesNow.map((t) => [key(t.x, t.y), t.terrain]));
    frontierSet = new Set(frontierNow.map(([x, y]) => key(x, y)));
    const pads = padsOf();
    padKey = pads
      .map((b) => key(b.x, b.y))
      .sort()
      .join(' ');
    land = createLand({
      seed,
      origin,
      tiles: tilesNow,
      pads,
      season: seasonNow,
      worn: wornNow,
      roads: new Set(placed.filter((b) => BUILDINGS[b.type].laid).map((b) => key(b.x, b.y))),
      known: knownNow,
    });
    const meshes = buildTerrain(land, seasonNow, terrainCache);
    const ground = new Mesh(meshes.ground, groundMaterial);
    ground.receiveShadow = true;
    const walls = new Mesh(meshes.walls, solid(new MeshLambertMaterial({ vertexColors: true })));
    const water = new Mesh(meshes.water, waterMaterial(time));
    water.receiveShadow = true;
    // Trees and rocks stand only inside the haze: past it they would cost triangles unseen.
    // Round the drawn window's centre, so the same trees stand until the window moves on.
    const snap = (v: number) => Math.round(v / VIEW.step) * VIEW.step;
    const [mx, my] = [snap(meTarget.x), snap(meTarget.y)];
    const near = tilesNow.filter((t) => Math.hypot(t.x - mx, t.y - my) <= PROPS_RADIUS);
    const built = new Set(padKey.split(' '));
    const around = { x: mx, y: my };
    const props = layout(
      seed,
      land,
      near,
      frontierNow,
      seasonNow,
      swaying,
      spentNow,
      cutNow,
      built,
      around,
      picked,
    );
    standing = props.standing;
    propsNow = props.props;
    rehover();
    shakes.length = 0;
    landMeshes = [ground, walls, water, ...props.batches.map((b) => instanced(b, around))];
    scene.add(...landMeshes);

    habitat = habitats(seed, tilesNow, meadows());
    shadowCam.left = shadowCam.bottom = -NEAR_RADIUS;
    shadowCam.right = shadowCam.top = NEAR_RADIUS;
    shadowCam.updateProjectionMatrix();
    placeSun();
    placeBuildings();
    placeFinds();
    placeTown();
    if (chosen) shapeRing(highlight, chosen);
    if (hoverTile) shapeRing(hovered, hoverTile);
  }

  /**
   * The neighbouring towns (P3c, run 1 cycle 4), in one merged mesh: each in its own look, its
   * homes facing its middle, and its people by their doors. Only what the drawn land holds.
   */
  function placeTown() {
    if (townMesh) {
      scene.remove(townMesh);
      townMesh.geometry.dispose();
      townMesh = null;
    }
    if (!land) return;
    const shown = (x: number, z: number) => land!.inside(x, z) >= 0.5;
    const parts = townsNow.flatMap((town) => {
      const hall = town.homes.find((h) => h.hall) ?? town.homes[0];
      const look = models.TOWN_LOOKS[town.look]!;
      const modelOf = (isHall: boolean) => {
        const id = `town ${town.look} ${isHall ? 'hall' : 'home'}`;
        let geometry = buildingGeometry.get(id);
        if (!geometry) buildingGeometry.set(id, (geometry = isHall ? look.hall() : look.home()));
        return geometry;
      };
      let person = townsfolkOf.get(town.look);
      if (!person) townsfolkOf.set(town.look, (person = models.helper(look.shirt)));
      return [
        ...town.homes
          .filter((h) => shown(h.x, h.y))
          .map((h) => {
            const turn = h.hall || !hall ? 0 : Math.atan2(hall.x - h.x, hall.y - h.y);
            return modelOf(h.hall).clone().rotateY(turn).translate(h.x, groundAt(h.x, h.y), h.y);
          }),
        ...town.folk
          .filter((f) => shown(f.x, f.y))
          .map((f) => person.clone().translate(f.x, groundAt(f.x, f.y), f.y)),
        // Merged in with the town, so the stones cost no draw call of their own.
        ...town.stones
          .filter((p) => shown(p.x, p.y))
          .map((p, i) =>
            stone
              .clone()
              .rotateY(i * 2.4)
              .translate(p.x, groundAt(p.x, p.y), p.y),
          ),
      ];
    });
    if (!parts.length) return;
    townMesh = new Mesh(mergeGeometries(parts)!, buildingMaterial);
    parts.forEach((g) => g.dispose());
    townMesh.castShadow = townMesh.receiveShadow = true;
    scene.add(townMesh);
  }
  const townsfolkOf = new Map<number, BufferGeometry>();
  const stone = models.boundaryStone();

  const oneMesh = new Set<string>([...Object.keys(SIGHTS), 'wreck', 'reef', 'headframe']);
  function placeFinds() {
    for (const mesh of findMeshes) {
      scene.remove(mesh);
      if (mesh instanceof InstancedMesh) mesh.dispose();
      else mesh.geometry.dispose();
    }
    const spots: [number, number, number][] = [];
    const geometryOf = (type: keyof typeof models.findModels) => {
      let geometry = findGeometry.get(type);
      if (!geometry) findGeometry.set(type, (geometry = models.findModels[type]()));
      return geometry;
    };
    // Sights are many kinds, each seldom: one merged mesh each for the clear and the faint
    // keeps them to two draw calls. A glimpse in the mist stands a little raised, to show.
    // Wrecks and reefs ride in the same mesh: they show only out at sea, so cost no draw call.
    const sights = findsNow.filter((f) => oneMesh.has(f.kind));
    for (const f of sights) if (!f.searched) spots.push([f.x, groundAt(f.x, f.y), f.y]);
    const merged = [false, true].flatMap((faint) => {
      const parts = sights
        .filter((f) => !!f.faint === faint)
        .map((f) =>
          geometryOf(f.kind)
            .clone()
            .translate(f.x, faint ? 0.25 : groundAt(f.x, f.y), f.y),
        );
      if (!parts.length) return [];
      const mesh = new Mesh(mergeGeometries(parts), faint ? ghostMaterial : buildingMaterial);
      mesh.receiveShadow = true;
      return [mesh];
    });
    const byKind = new Map<string, Find[]>();
    for (const f of findsNow) {
      if (oneMesh.has(f.kind)) continue;
      byKind.set(f.kind, [...(byKind.get(f.kind) ?? []), f]);
    }
    findMeshes = [...byKind].map(([kind, list]) => {
      const type = kind as keyof typeof models.findModels;
      const mesh = new InstancedMesh(geometryOf(type), buildingMaterial, list.length);
      // Trees and peaks fill a tile's middle, so a find there sits at the front corner.
      const aside = type === 'berries' || type === 'cairn' ? 0.26 : 0;
      list.forEach((f, i) => {
        const [x, z] = [f.x + aside, f.y + aside];
        const y = groundAt(x, z);
        // A searched site stays drawn, without the marker that asks to be searched.
        if (!f.searched) spots.push([x, y, z]);
        dummy.position.set(x, y, z);
        dummy.rotation.set(0, 0, 0);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
      });
      // Small props: a shadow barely shows and would cost a draw call per kind.
      mesh.receiveShadow = true;
      return mesh;
    });
    findMeshes.push(...merged);
    if (findMeshes.length) scene.add(...findMeshes);
    if (spots.length > marks.instanceMatrix.count) marks = grow(marks, spots.length * 2);
    spots.forEach(([x, y, z], i) => {
      dummy.position.set(x, y, z);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      marks.setMatrixAt(i, dummy.matrix);
    });
    marks.count = spots.length;
    marks.instanceMatrix.needsUpdate = true;
  }

  function placeBuildings() {
    for (const mesh of buildingMeshes) {
      scene.remove(mesh);
      if (mesh instanceof InstancedMesh) mesh.dispose();
      else mesh.geometry.dispose();
    }
    const marked = placed.filter((_, i) => idleNow[i]);
    if (marked.length > markers.instanceMatrix.count) markers = grow(markers, marked.length * 2);
    marked.forEach((b, i) => {
      dummy.position.set(b.x, baseOf(b) + 0.78, b.y);
      dummy.rotation.set(0, Math.PI / 4, 0);
      dummy.updateMatrix();
      markers.setMatrixAt(i, dummy.matrix);
    });
    markers.count = marked.length;
    markers.instanceMatrix.needsUpdate = true;
    // Where each worker stands at the building they staff, on the ground there.
    workSpots = new Map(
      placed.flatMap((b, i) => {
        const need = workersOf(b);
        if (!need || idleNow[i]) return [];
        const t = turnOf(b);
        const water = terrainOf.get(key(b.x, b.y)) === 'water';
        const spots = WORK_SPOTS[b.type] ?? [WORK_SPOT];
        return Array.from({ length: need }, (_, slot) => {
          // An upgraded building's extra helpers stand round the corner from the first.
          const [sx, sh, sz] = spots[slot] ?? spots[0]!;
          const a = (slot - spots.length + 1) * (Math.PI / 2);
          const spot: [number, number, number] = spots[slot]
            ? [sx, sh, sz]
            : [sx * Math.cos(a) - sz * Math.sin(a), sh, sx * Math.sin(a) + sz * Math.cos(a)];
          const p = around(b, spot, t);
          return [`${i},${slot}`, { ...p, y: p.y + (water ? 0 : groundAt(p.x, p.z)) }] as const;
        });
      }),
    );
    placePeople();
    chimneys = [
      ...placed
        .filter((b) => BUILDINGS[b.type].homes > 0)
        .slice(0, 10)
        .map((b) => {
          const r = roomOf(seed, b);
          // A room's chimney stands over its hearth, at the back (step 5, rooms).
          if (r)
            return {
              ...around(centre(b), [r.long - 0.12, 0, -r.deep + 0.05], turnOf(b)),
              y: baseOf(b) + models.CHIMNEY + 0.04,
            };
          const p = around(b, [0.14, 0, -0.12], turnOf(b));
          return { ...p, y: baseOf(b) + 0.5 * tall(b) };
        }),
      // Furnaces smoke too (step 4, machines).
      ...placed
        .filter((b) => b.type === 'furnace')
        .slice(0, 10)
        .map((b) => ({ ...around(b, [0.11, 0, -0.1], turnOf(b)), y: baseOf(b) + 0.83 })),
    ];
    drills = placed.filter((b) => b.type === 'drill').slice(0, DRILLS_DRAWN);
    placeLife();
    lit = placed.flatMap((b) => {
      const r = roomOf(seed, b);
      // A room's light is its window, on the side wall (step 5, rooms).
      const l = r ? ([r.long + 0.03, 0.2, 0] as const) : LIGHTS[b.type];
      if (!l) return [];
      const p = around(centre(b), l, turnOf(b));
      // A pool as wide as the warmth the building gives the explorer (step 3, the night).
      const warm = NIGHT.warmBy[b.type];
      const y = baseOf(b) + l[1] * (r ? 1 : tall(b));
      return [{ ...p, y, pool: warm ? (2 * warm) / POOL : 1 }];
    });
    // The neighbouring town's doors are lit too, toward its hall (P3c).
    for (const town of townsNow) {
      const hall = town.homes.find((h) => h.hall);
      for (const h of town.homes) {
        if (!hall || !land?.revealed(h.x, h.y)) continue;
        const turn = h.hall ? 0 : Math.atan2(hall.x - h.x, hall.y - h.y);
        const p = around(h, [0.08, 0, h.hall ? 0.38 : 0.23], turn);
        lit.push({ ...p, y: groundAt(p.x, p.z) + 0.2, pool: 1 });
      }
    }
    if (lit.length > pools.instanceMatrix.count) {
      pools = grow(pools, lit.length * 2);
      bulbs = grow(bulbs, lit.length * 2);
    }
    lit.forEach((p, i) => {
      dummy.rotation.set(0, 0, 0);
      dummy.position.set(p.x, groundAt(p.x, p.z) + 0.012, p.z);
      dummy.scale.setScalar(p.pool);
      dummy.updateMatrix();
      pools.setMatrixAt(i, dummy.matrix);
    });
    dummy.scale.setScalar(1);
    faceBulbs();
    pools.count = bulbs.count = lit.length;
    pools.instanceMatrix.needsUpdate = true;
    const byType = new Map<Placed['type'], Placed[]>();
    for (const b of placed)
      // Roads are drawn into the ground (P3b).
      if (!BUILDINGS[b.type].laid) byType.set(b.type, [...(byType.get(b.type) ?? []), b]);
    // Rooms, and kinds that stand only a few times, go in one merged mesh below (P3b: a garage
    // or a workshop must not cost draws of its own).
    // A watchtower is merged too, so its guard can stand on it (run 2, cycle 4).
    const merged = (b: Placed) =>
      walled(b.type) || !!BUILDINGS[b.type].watch || (byType.get(b.type)?.length ?? 0) <= FEW;
    for (const type of [...byType.keys()]) if (merged(byType.get(type)![0]!)) byType.delete(type);
    buildingMeshes = [...byType].map(([type, list]) => {
      let geometry = buildingGeometry.get(type);
      if (!geometry) buildingGeometry.set(type, (geometry = models.buildingModels[type]()));
      const mesh = new InstancedMesh(geometry, buildingMaterial, list.length);
      list.forEach((b, i) => {
        dummy.position.set(b.x, baseOf(b), b.y);
        dummy.rotation.set(0, turnOf(b), 0);
        dummy.scale.set(wide(b), tall(b), wide(b));
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
      });
      // The helper object is shared, and nothing else is ever stretched.
      dummy.scale.set(1, 1, 1);
      mesh.castShadow = mesh.receiveShadow = true;
      return mesh;
    });
    // Rooms come in several shapes and are few, so all of them are one merged mesh: one draw
    // however many kinds stand. Each is drawn closed, or open for the one the explorer stands
    // in, its roof off and walls cut low so the inside shows (step 5, rooms).
    const roomParts = placed.flatMap((b, i) => {
      if (BUILDINGS[b.type].laid || !merged(b)) return [];
      const kind = walled(b.type)
        ? [b.type, b.wide ? 'wide' : '', i === insideNow ? 'open' : ''].join(' ')
        : guardsNow.has(key(b.x, b.y))
          ? `${b.type} guard`
          : b.type;
      let geometry = buildingGeometry.get(kind);
      if (!geometry) buildingGeometry.set(kind, (geometry = modelOf(kind)));
      const at = centre(b);
      dummy.position.set(at.x, baseOf(b), at.y);
      dummy.rotation.set(0, turnOf(b), 0);
      if (!walled(b.type)) dummy.scale.set(wide(b), tall(b), wide(b));
      dummy.updateMatrix();
      dummy.scale.set(1, 1, 1);
      return [geometry.clone().applyMatrix4(dummy.matrix)];
    });
    if (roomParts.length) {
      const merged = new Mesh(mergeGeometries(roomParts)!, buildingMaterial);
      roomParts.forEach((g) => g.dispose());
      merged.castShadow = merged.receiveShadow = true;
      buildingMeshes.push(merged);
    }
    if (buildingMeshes.length) scene.add(...buildingMeshes);
    // Which room is drawn open, for the tests: -1 for none.
    renderer.domElement.dataset.inside = String(insideNow);
    placePlans();
    placePiles();
  }

  /** Each plan's building, faint and as tall as its progress, inside four poles. */
  function placePlans() {
    for (const mesh of ghostMeshes) {
      scene.remove(mesh);
      mesh.dispose();
    }
    const byType = new Map<Placed['type'], PlanView[]>();
    for (const p of plansNow) byType.set(p.type, [...(byType.get(p.type) ?? []), p]);
    ghostMeshes = [...byType].map(([type, list]) => {
      let geometry = buildingGeometry.get(type);
      if (!geometry) buildingGeometry.set(type, (geometry = models.buildingModels[type]()));
      const mesh = new InstancedMesh(geometry, ghostMaterial, list.length);
      list.forEach((p, i) => {
        dummy.position.set(p.x, baseOf(p), p.y);
        dummy.rotation.set(0, turnOf(p), 0);
        dummy.scale.set(1, Math.max(0.12, p.progress), 1);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
      });
      dummy.scale.set(1, 1, 1);
      return mesh;
    });
    if (ghostMeshes.length) scene.add(...ghostMeshes);
    const corners = plansNow.flatMap((p) =>
      [
        [-0.28, 0, -0.28],
        [0.28, 0, -0.28],
        [-0.28, 0, 0.28],
        [0.28, 0, 0.28],
      ].map((c) => {
        const at = around(p, c as [number, number, number], turnOf(p));
        return { ...at, y: baseOf(p) };
      }),
    );
    if (corners.length > poles.instanceMatrix.count) {
      poles = grow(poles, corners.length * 2);
      poles.castShadow = true;
    }
    corners.forEach((c, i) => {
      dummy.position.set(c.x, c.y, c.z);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      poles.setMatrixAt(i, dummy.matrix);
    });
    poles.count = corners.length;
    poles.instanceMatrix.needsUpdate = true;
  }

  /** Stock where it is kept: a pile at each store and producer, sized by how full it is. */
  function placePiles() {
    const spots = Object.fromEntries(RESOURCES.map((res) => [res, []])) as unknown as Record<
      Resource,
      Matrix4[]
    >;
    for (const b of placed) {
      // Buildings on the water keep nothing on deck.
      if (terrainOf.get(key(b.x, b.y)) === 'water') continue;
      const t = turnOf(b);
      for (const [res, spot] of pilesOf(b.type)) {
        const { across, up } = models.pieces[res];
        const layout: [number, number][] = [
          [0, 0],
          [-across, 0],
          [across, 0],
          [-across / 2, up],
          [across / 2, up],
          [0, up * 2],
        ];
        for (const [dz, dy] of layout.slice(0, PILE_PIECES[stockNow[res]])) {
          const p = around(b, [spot[0], 0, spot[2] + dz], t);
          dummy.position.set(p.x, baseOf(b) + dy, p.z);
          dummy.rotation.set(0, t, 0);
          dummy.updateMatrix();
          spots[res].push(dummy.matrix.clone());
        }
      }
    }
    for (const res of RESOURCES) {
      if (spots[res].length > piles[res].instanceMatrix.count) {
        piles[res] = grow(piles[res], spots[res].length * 2);
        piles[res].castShadow = piles[res].receiveShadow = true;
      }
      spots[res].forEach((m, i) => piles[res].setMatrixAt(i, m));
      piles[res].count = spots[res].length;
      piles[res].instanceMatrix.needsUpdate = true;
    }
  }

  return {
    screenOf,
    props: () =>
      propsNow.map((p) => ({
        id: `${p.x.toFixed(3)},${p.z.toFixed(3)}`,
        shape: p.shape,
        ...view.screenOf(p.x, p.z, p.y + PROP_SHAPE[p.shape].tall * p.s * 0.5),
      })),
    intent,
    goTo(path) {
      [walkTo = null, ...way] = path;
    },
    going: () => walkTo !== null,
    zoom,
    setMe(me) {
      Object.assign(meTarget, me);
      if (!meLast) Object.assign(meDrawn, me);
      // Stepping through a door takes the roof off, and stepping out puts it back (step 5).
      const inside = roomAt(roomsNow, me.x, me.y);
      if (inside !== insideNow) {
        insideNow = inside;
        if (land) {
          placeBuildings();
          renderer.shadowMap.needsUpdate = true;
        }
      }
      schedule();
    },
    swing(tool) {
      if (reduced()) return;
      swungAt = performance.now();
      holding = tool;
      schedule();
    },
    strike(x, y, kind, fells) {
      if (reduced() || below) return;
      const t = performance.now();
      const way = Math.atan2(x - meDrawn.x, y - meDrawn.y);
      const next = standing.get(key(x, y));
      const [sx, sz] = next ? [next.x, next.z] : [x, y];
      const h = groundAt(sx, sz);
      const color = new Color(
        kind === 'forest' ? '#D9B27C' : kind === 'rock' ? '#C9C5B8' : '#C0764A',
      );
      for (let i = 0; i < (fells ? 14 : 7); i++) {
        const a = way + Math.PI + (Math.random() - 0.5) * 2.2;
        const out = 0.25 + Math.random() * 0.45;
        const v = new Vector3(Math.sin(a) * out, 0.35 + Math.random() * 0.5, Math.cos(a) * out);
        chips.push({ x: sx, y: h + 0.09, z: sz, v, t, color });
      }
      if (next && fells) {
        const mesh = new Mesh(next.pine ? fallen.pine : fallen.round, tinted(next.color));
        mesh.position.set(next.x, next.y, next.z);
        mesh.scale.setScalar(next.s);
        // Over and away from the one who cut it.
        const axis = new Vector3(Math.cos(way), 0, -Math.sin(way));
        falls.push({ mesh, t, axis, turn: new Quaternion().setFromAxisAngle(up, next.turn) });
        scene.add(mesh);
      } else if (next)
        for (const mesh of landMeshes)
          if (mesh instanceof InstancedMesh)
            for (let i = 0; i < mesh.count; i++) {
              const e = mesh.instanceMatrix.array;
              if (
                Math.abs(e[i * 16 + 12]! - next.x) > 1e-4 ||
                Math.abs(e[i * 16 + 14]! - next.z) > 1e-4
              )
                continue;
              if (shakes.some((s) => s.mesh === mesh && s.i === i)) continue;
              const at = new Matrix4();
              mesh.getMatrixAt(i, at);
              shakes.push({ mesh, i, at, t, way });
            }
      schedule();
    },
    setDrops(drops) {
      lying = drops;
      placeBits(performance.now());
      requestRender();
    },
    setCrossings(crossings) {
      over = crossings;
      placeBits(performance.now());
      requestRender();
    },
    setMate(on) {
      mate.userData.on = on;
      // They start behind the character, wherever that is.
      mateAt.set(NaN, NaN);
      requestRender();
    },
    setTown(towns) {
      townsNow = towns;
      if (!land) return;
      const pads = padsOf().map((b) => key(b.x, b.y));
      if (pads.sort().join(' ') !== padKey) buildLand();
      else {
        placeBuildings();
        placeTown();
      }
      requestRender();
    },
    setVehicles(at, riding) {
      // One left behind keeps the way it faced when it was got off.
      for (const id of Object.keys(at) as VehicleId[])
        if (id === wheels.riding || wheels.facing[id] === undefined)
          wheels.facing[id] = meTarget.facing;
      wheels.at = at;
      wheels.riding = riding;
      placeLife();
      requestRender();
    },
    setCave(view) {
      below = view !== null;
      (below ? cave : scene).add(character, mate, bits);
      if (view) {
        const floorColor = new Color();
        const tint = CAVE_TINTS[Math.min(view.depth, CAVE_TINTS.length) - 1]!;
        const downs = new Set(view.downs.map((d) => `${d.x},${d.y}`));
        lantern.color.set(view.lamp ? LAMP : LANTERN.color);
        // The first stone is the dark bed under the whole view, so no gap shows the void.
        const mid = view.open[0] ?? view.rock[0] ?? [0, 0];
        dummy.position.set(mid[0], -0.02, mid[1]);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(40, 1, 40);
        dummy.updateMatrix();
        caveFloor.setMatrixAt(0, dummy.matrix);
        caveFloor.setColorAt(0, floorColor.set(tint.bed));
        const floor = view.open.slice(0, CAVE_CELLS - 1);
        floor.forEach(([x, y], n) => {
          const i = n + 1;
          const h = hash2(seed + 211, x, y);
          // A hair apart in height, so overlapping stones never flicker.
          dummy.position.set(x, h * 0.004, y);
          dummy.rotation.set(0, h * Math.PI, 0);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          caveFloor.setMatrixAt(i, dummy.matrix);
          const mouth = view.mouth && view.mouth.x === x && view.mouth.y === y;
          // A way down is a dark hole in the floor (run 3, cycle 4).
          const color = mouth ? '#E2DACA' : downs.has(`${x},${y}`) ? '#0B0A09' : tint.floor;
          caveFloor.setColorAt(i, floorColor.set(color).offsetHSL(0, 0, h * 0.05));
        });
        caveFloor.count = floor.length + 1;
        view.rock.slice(0, CAVE_CELLS).forEach(([x, y, seam], i) => {
          const h = hash2(seed + 223, x, y);
          const k = hash2(seed + 227, y, x);
          dummy.position.set(x + (h - 0.5) * 0.3, 0.02, y + (k - 0.5) * 0.3);
          dummy.rotation.set(h * 3, k * 6, 0);
          // Cut low, so the floor shows over it from the camera (step 5's rooms, roof off).
          dummy.scale.set(0.9 + h * 0.25, 0.6 + k * 0.4, 0.9 + k * 0.25);
          dummy.updateMatrix();
          caveRock.setMatrixAt(i, dummy.matrix);
          caveRock.setColorAt(
            i,
            floorColor.set(seam ? SEAM_COLORS[seam] : tint.rock).offsetHSL(0, 0, (h - 0.5) * 0.08),
          );
        });
        const things = [
          ...view.sights.map((t) =>
            (t.id === 'crystal-hall' ? crystalModel : sightModel).clone().translate(t.x, 0, t.y),
          ),
          ...view.downs.map((d) => shaftModel.clone().translate(d.x, 0, d.y)),
          ...view.workings.map((t) =>
            propsModel
              .clone()
              .rotateY(hash2(seed + 229, t.x, t.y) * Math.PI)
              .translate(t.x, 0, t.y),
          ),
          ...view.mines.map((m) => mineModel.clone().rotateY(m.turn).translate(m.x, 0, m.y)),
        ];
        caveThings.geometry.dispose();
        caveThings.geometry = (things.length && mergeGeometries(things)) || new BufferGeometry();
        caveThings.visible = things.length > 0;
        caveRock.count = Math.min(view.rock.length, CAVE_CELLS);
        for (const m of [caveFloor, caveRock]) {
          m.instanceMatrix.needsUpdate = true;
          if (m.instanceColor) m.instanceColor.needsUpdate = true;
        }
        daylight.visible = view.mouth !== null;
        if (view.mouth) daylight.position.set(view.mouth.x, 1.2, view.mouth.y);
      }
      renderer.domElement.dataset.below = String(below);
      requestRender();
    },
    setMap(mapped, at, landfalls = []) {
      home = at;
      globe.setMapped(mapped);
      globe.setLandfalls(landfalls);
      if (globeOpen) {
        globe.setPlaces(home, { x: home.x + meTarget.x, y: home.y + meTarget.y }, hour);
        requestRender();
      }
    },
    setLand(tiles, frontier, season, known, spent = new Set(), cut = new Map()) {
      spentNow = spent;
      cutNow = cut;
      tilesNow = tiles;
      frontierNow = frontier;
      seasonNow = season;
      knownNow = known;
      buildLand();
      requestRender();
    },
    setFinds(finds) {
      findsNow = finds;
      if (land) {
        placeFinds();
        habitat = habitats(seed, tilesNow, meadows());
      }
      requestRender();
    },
    setWalkers(walkers, time) {
      walkersNow = walkers;
      walkClock = { game: time, real: performance.now() };
      placeWalkers();
      requestRender();
      if (walkers.length && flowing()) schedule();
    },
    setPeople(list) {
      peopleNow = list;
      const steps = worn(list);
      const next = [...steps].sort().join(' ');
      if (next !== wornKey) {
        // The ground wears where people walk: drawn into the land's colour.
        wornKey = next;
        wornNow = steps;
        if (land) buildLand();
      } else placePeople();
      requestRender();
      if (flowing()) schedule();
    },
    setTime(t) {
      walkClock = { game: t, real: performance.now() };
      if (!peopleNow.length || flowing()) return;
      // Not drawing every frame: draw when someone shows, goes in or sets out.
      const before = shown.map((s) => `${s.i} ${s.x} ${s.z}`).join();
      placePeople();
      placeLife();
      if (shown.map((s) => `${s.i} ${s.x} ${s.z}`).join() !== before) requestRender();
      if (flowing()) schedule();
    },
    setShadows(on) {
      sun.castShadow = on;
      requestRender();
    },
    setBuildings(buildings, idle, plans, guards = []) {
      placed = buildings;
      guardsNow = new Set(guards);
      idleNow = idle;
      plansNow = plans;
      roomsNow = rooms(seed, buildings);
      insideNow = roomAt(roomsNow, meTarget.x, meTarget.y);
      if (!land) return;
      // Building or planning on new ground flattens a pad there, so the land is drawn again.
      const pads = padsOf().map((b) => key(b.x, b.y));
      if (pads.sort().join(' ') !== padKey) buildLand();
      else placeBuildings();
      requestRender();
    },
    setStock(sizes) {
      stockNow = sizes;
      if (land) placePiles();
      requestRender();
    },
    setHour(h) {
      hour = h;
      const local = hourAt();
      // Cloud shadows drift over the land by day; none with reduced motion.
      clouds.value = !reduced() && local >= 7 && local < 18.5 ? 1 : 0;
      const l = lightingAt(local);
      sun.color.copy(l.sun);
      sun.intensity = l.sunIntensity;
      placeSun();
      hemi.color.copy(l.hemiSky);
      hemi.groundColor.copy(l.hemiGround);
      hemi.intensity = l.hemiIntensity;
      (scene.fog as Fog).color.copy(l.skyBottom);
      const g = glowAt(local);
      (pools.material as MeshBasicMaterial).opacity = 0.45 * g;
      (bulbs.material as MeshBasicMaterial).opacity = 0.95 * g;
      pools.userData.off = bulbs.userData.off = !(g > 0);
      container.style.background = `linear-gradient(#${l.skyTop.getHexString()}, #${l.skyBottom.getHexString()})`;
      if (globeOpen) globe.setPlaces(home, { x: home.x + meTarget.x, y: home.y + meTarget.y }, h);
      requestRender();
    },
    work(at) {
      work = at;
      rehover();
      // A place with no tree or rock of its own, as water, gets the ring.
      return !!worked();
    },
    select(tile) {
      chosen = tile;
      highlight.visible = tile !== null;
      if (tile) shapeRing(highlight, tile);
      requestRender();
    },
  };
}

function instanced(
  { geometry, material, matrices, colors, castShadow }: Batch,
  around: { x: number; y: number },
): InstancedMesh {
  const all = matrices.length;
  const mesh = new InstancedMesh(geometry, material, all);
  const far = matrices.map((m) => Math.hypot(m.elements[12] - around.x, m.elements[14] - around.y));
  // Nearest first, so the shadows can draw only the near ones.
  const order = far.map((_, i) => i).sort((a, b) => far[a]! - far[b]!);
  order.forEach((from, i) => {
    mesh.setMatrixAt(i, matrices[from]!);
    mesh.setColorAt(i, colors[from]!);
  });
  const casting = far.filter((d) => d <= CAST_RADIUS).length;
  mesh.onBeforeShadow = () => void (mesh.count = casting);
  mesh.onAfterShadow = () => void (mesh.count = all);
  mesh.castShadow = castShadow;
  mesh.receiveShadow = true;
  return mesh;
}

/** The props on the land, as instance batches: trees, rocks, glints, roots and the mist. */
function layout(
  seed: number,
  land: Land,
  tiles: Tile[],
  frontier: [number, number][],
  season: Season,
  swaying: MeshLambertMaterial,
  spent: Set<string>,
  /** Pieces already down in each cell cut part of the way. */
  cut: Map<string, number>,
  /** Cells with a building or plan: rock there is cleared of peaks and boulders. */
  built: Set<string>,
  /** The middle of the drawn land: grass stands up only near it. */
  around: { x: number; y: number },
  /** The trees to go down first in a cell, by which of its trees they are. */
  picked: Map<string, number[]>,
) {
  const C = SEASON_COLORS[season];
  const smooth = dress(solid(new MeshLambertMaterial({ vertexColors: true })));
  const faceted = dress(solid(new MeshLambertMaterial({ vertexColors: true, flatShading: true })));
  const batch = (geometry: BufferGeometry, material = smooth, castShadow = false): Batch => ({
    geometry,
    material,
    matrices: [],
    colors: [],
    castShadow,
  });
  // Both sides, so a stump's open top shows its inside rather than the ground through it.
  const stumps = batch(
    models.stump(),
    dress(solid(new MeshLambertMaterial({ vertexColors: true, side: DoubleSide }))),
    true,
  );
  const round = batch(models.crown(), swaying, true);
  const pines = batch(models.pineCrown(), swaying, true);
  const peaks = batch(models.peak(), faceted, true);
  const stones = batch(models.rocks(), faceted, true);
  const tufts = batch(models.tuft(), swaying);
  const roots = batch(models.root());
  // A soft bank of mist over the frontier, lit like the land so it dims at night. It draws
  // only where no land was drawn, so mist in front of the island never veils its cliffs.
  const mist = batch(
    new PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
    new MeshLambertMaterial({
      map: radialTexture(),
      color: '#FFFFFF',
      emissive: '#DDE7EE',
      emissiveIntensity: 0.35,
      transparent: true,
      opacity: 0.95,
      depthWrite: false,
      stencilWrite: true,
      stencilRef: 1,
      stencilFunc: NotEqualStencilFunc,
    }),
  );

  const dummy = new Object3D();
  const put = (
    b: Batch,
    x: number,
    y: number,
    z: number,
    rot = 0,
    s = 1,
    sy = s,
    lean = 0,
    way = 0,
  ) => {
    dummy.position.set(x, y, z);
    dummy.rotation.set(lean * Math.cos(way), rot, lean * Math.sin(way));
    dummy.scale.set(s, sy, s);
    dummy.updateMatrix();
    b.matrices.push(dummy.matrix.clone());
  };

  for (const [x, y] of frontier) {
    const r = (n: number) => hash2(seed + 300 + n, x, y);
    // A broad low puff and a smaller one above it, so the bank has some depth.
    put(
      mist,
      x + (r(0) - 0.5) * 0.5,
      0.01 + 0.03 * r(1),
      y + (r(2) - 0.5) * 0.5,
      r(3) * 6.28,
      2.2 + 0.6 * r(4),
      1,
    );
    put(
      mist,
      x + (r(5) - 0.5) * 0.6,
      0.12 + 0.06 * r(6),
      y + (r(7) - 0.5) * 0.6,
      r(8) * 6.28,
      1.3 + 0.5 * r(9),
      1,
    );
  }
  const standing = new Map<string, Standing>();
  const props: Prop[] = [];
  const open = new Set(tiles.map((t) => `${t.x},${t.y}`));
  const center = new Vector3();
  const plain = new Color(1, 1, 1);

  for (const { x, y, terrain: kind } of tiles) {
    const r = (n: number) => hash2(seed + n, x, y);
    center.x += x / tiles.length;
    center.z += y / tiles.length;
    const h = land.ground(x, y);
    const used = spent.has(`${x},${y}`);
    // A broken rock sits low until it grows back.
    const down = cut.get(`${x},${y}`) ?? 0;
    const size = used ? 0.45 : 1 - 0.17 * down;

    const edge = [
      [0, 1],
      [1, 0],
      [0, -1],
      [-1, 0],
    ].some(([dx, dy]) => !open.has(`${x + dx!},${y + dy!}`));
    if (edge) put(roots, x, -0.96, y, r(1) * 6.28, 1, 0.35 + 0.75 * r(1));

    if (kind === 'forest') {
      // Three or four trees, one to a quarter of the cell, jittered so some lean past its edge.
      const skip = r(2) < 0.45 ? -1 : Math.floor(r(3) * 4);
      const trees = [
        [-1, -1],
        [1, -1],
        [-1, 1],
        [1, 1],
      ].flatMap(([qx, qz], i) => {
        if (i === skip) return [];
        const tx = x + qx! * 0.22 + (r(4 + i) - 0.5) * 0.36;
        const tz = y + qz! * 0.22 + (r(8 + i) - 0.5) * 0.36;
        const gy = land.ground(tx, tz);
        if (land.inside(tx, tz) < 0.56 || gy < WATER_LEVEL + 0.03) return [];
        return [{ i, tx, tz, gy }];
      });
      // The cell's trees go down in turn, shared over the pieces it holds.
      const gone = used ? trees.length : Math.floor((down * trees.length) / CUT.forest.pieces);
      const first = picked.get(`${x},${y}`) ?? [];
      const rank = (i: number) => (first.includes(i) ? first.indexOf(i) : 9 + i);
      trees.sort((a, b) => rank(a.i) - rank(b.i));
      trees.forEach(({ i, tx, tz, gy }, n) => {
        const s = 0.8 + 0.35 * r(12 + i);
        const pine = r(16 + i) < 0.45;
        const lean = r(20 + i) < 0.25 ? 0.14 : 0.03;
        const way = r(24 + i) * 6.28;
        const turn = r(28 + i) * 6.28;
        // A chopped tree is a stump until it grows back: a short trunk, no crown.
        if (n < gone) return put(stumps, tx, gy - 0.02, tz, turn, s * 1.2, s * 0.35);
        put(pine ? pines : round, tx, gy - 0.02, tz, turn, s, s, lean, way);
        const hue = pine ? C.pine : C.crowns[Math.floor(r(32 + i) * C.crowns.length)]!;
        const color = new Color(hue).multiplyScalar(0.94 + 0.12 * r(36 + i));
        (pine ? pines : round).colors.push(color);
        const falls = { x: tx, y: gy - 0.02, z: tz, s, turn, pine, color };
        props.push({
          ...{ x: tx, y: gy, z: tz, s, shape: pine ? 'pine' : 'round', cell: { x, y } },
          matrix: (pine ? pines : round).matrices.at(-1)!,
          tree: { i, gone: trees.slice(0, gone).map((t) => t.i), falls },
        });
        if (n === gone) standing.set(`${x},${y}`, falls);
      });
    } else if (kind === 'rock' && !built.has(`${x},${y}`)) {
      // A vein shows as a boulder stained copper or rust (step 4, machines).
      const vein = veinKind(seed, x, y);
      if (vein) {
        while (stones.colors.length < stones.matrices.length) stones.colors.push(plain);
        put(stones, x - 0.18, land.ground(x, y) - 0.02, y + 0.16, r(7) * 6.28, 0.75 * size);
        stones.colors.push(VEIN_TINT[vein]);
      }
      // Peaks crown the summits of the rock in sight, even where hidden rock beyond rises
      // higher; lower rock gets a few boulders or stays bare.
      const summit = [
        [0, 1],
        [1, 0],
        [0, -1],
        [-1, 0],
      ].every(
        ([dx, dy]) =>
          !open.has(`${x + dx!},${y + dy!}`) || land.ground(x + dx!, y + dy!) <= h + 0.01,
      );
      const rock = (shape: 'peak' | 'stones', tx: number, ty: number, tz: number, s: number) => {
        const b = shape === 'peak' ? peaks : stones;
        put(b, tx, ty, tz, r(3) * 6.28, s);
        if (used) return;
        props.push({
          ...{ x: tx, y: ty, z: tz, s, shape, cell: { x, y } },
          matrix: b.matrices.at(-1)!,
        });
      };
      if (summit) rock('peak', x, h - 0.04, y, (0.62 + 0.15 * r(4)) * size);
      else if (r(2) < 0.5)
        rock(
          'stones',
          x + (r(5) - 0.5) * 0.3,
          land.ground(x, y) - 0.02,
          y + (r(6) - 0.5) * 0.3,
          (0.8 + 0.3 * r(4)) * size,
        );
    }
    // Tufts of grass near the explorer, thinning out before the rim so none pops in.
    const far = Math.hypot(x - around.x, y - around.y);
    if ((kind === 'grass' || kind === 'forest') && far < TUFTS_RADIUS && !built.has(`${x},${y}`))
      for (let i = 0; i < TUFTS; i++) {
        const [tx, tz] = [x + r(40 + i) - 0.5, y + r(60 + i) - 0.5];
        if (r(80 + i) < far / TUFTS_RADIUS - 0.35) continue;
        const [rock, bare, road] = land.madeOf(tx, tz);
        if (rock + bare + road > 0.3) continue;
        const s = 0.7 + 0.8 * r(100 + i);
        put(tufts, tx, land.ground(tx, tz) - 0.004, tz, r(120 + i) * 6.28, s);
        const dry = r(140 + i);
        tufts.colors.push(land.color(tx, tz, new Color()).lerp(DRY, dry < 0.3 ? 0.45 : 0.05));
      }
  }

  const all = [mist, roots, stumps, round, pines, peaks, stones, tufts];
  // Every batch gets instance colours so all share one material setup; props stay as painted.
  for (const b of all) while (b.colors.length < b.matrices.length) b.colors.push(plain);
  const radius = Math.max(...tiles.map((t) => Math.hypot(t.x - center.x, t.y - center.z))) + 1.5;
  return { batches: all.filter((b) => b.matrices.length > 0), center, radius, standing, props };
}
