import { placeAt, type FindId, type SightId } from './finds';
import { hash2 } from './hash';
import { AROUND, natural, type Land, type Terrain } from './world';

/**
 * Names and words for people and places (REWORK R3), fixed by the seed and the place, so the
 * same world always tells the same story.
 */

const PEOPLE = [
  'Mira',
  'Tomas',
  'Ada',
  'Ivo',
  'Lena',
  'Bram',
  'Nell',
  'Oskar',
  'Rue',
  'Tess',
  'Jory',
  'Wynn',
  'Hana',
  'Pip',
  'Cass',
  'Ilse',
  'Fenn',
  'Mae',
  'Rowan',
  'Sol',
  'Kit',
  'Edda',
  'Lio',
  'Greta',
];

const WORDS = [
  'Heron',
  'Moss',
  'Willow',
  'Fern',
  'Amber',
  'Thistle',
  'Lark',
  'Elder',
  'Hazel',
  'Otter',
  'Wren',
  'Bramble',
  'Clover',
  'Raven',
  'Fox',
  'Badger',
  'Sorrel',
  'Linden',
  'Aspen',
  'Finch',
  'Hare',
  'Owl',
  'Bracken',
  'Juniper',
];

/** What each kind of place is called, and the sentences that tell of it. */
const PLACES: Record<FindId | SightId, { nouns: string[]; lines: string[] }> = {
  ruins: {
    nouns: ['Walls', 'Ruins', 'Hearth'],
    lines: [
      'Low walls in the grass, where someone lived long ago.',
      'The stones of an old house, its door still facing the morning sun.',
      'Tumbled walls, older than any story your people know.',
    ],
  },
  berries: {
    nouns: ['Thicket', 'Brambles'],
    lines: [
      'Bushes heavy with dark berries, loud with birds.',
      'A tangle of berry canes, deep in the {around}.',
    ],
  },
  driftwood: {
    nouns: ['Wrack', 'Driftline'],
    lines: [
      'Grey wood washed up by the water and bleached by the sun.',
      'Old logs the water brought here, piled along the {around}.',
    ],
  },
  cairn: {
    nouns: ['Cairn', 'Marker'],
    lines: [
      'A pile of stones someone stacked with care, to mark a way.',
      'A cairn on the bare rock. Someone came this way before.',
    ],
  },
  stones: {
    nouns: ['Stones', 'Ring'],
    lines: [
      'Seven stones in a ring, older than the {around} around them.',
      'Tall stones standing in a circle. Nobody knows who raised them.',
    ],
  },
  spring: {
    nouns: ['Spring', 'Well'],
    lines: [
      'Clear water rising cold out of the ground. The grass is greenest here.',
      'A spring that never freezes, with soft ground all around it.',
    ],
  },
  seam: {
    nouns: ['Seam', 'Ledge'],
    lines: [
      'A seam of fine grey stone, close to the surface and easy to cut.',
      'Clean stone breaking out of the ground in long straight ledges.',
    ],
  },
  cove: {
    nouns: ['Cove', 'Landing'],
    lines: [
      'A sheltered cove where the water lies still and fish gather.',
      'A quiet bay, out of the wind, with a soft beach.',
    ],
  },
  wreck: {
    nouns: ['Wreck', 'Hulk'],
    lines: [
      'The ribs of an old ship stand out of the shallows, green with weed.',
      'A broken hull lies on its side in clear water, its mast still leaning up.',
    ],
  },
  reef: {
    nouns: ['Reef', 'Shoal'],
    lines: [
      'Pale rock and shell just under the water, where the waves break white.',
      'A reef bright with small fish, where boats once ran aground.',
    ],
  },
  tree: {
    nouns: ['Oak', 'Elder Tree', 'Great Tree'],
    lines: [
      'One tree three times the size of the others. The forest grew up around it.',
      'A tree so old its roots lift the ground around it.',
    ],
  },
  falls: {
    nouns: ['Falls', 'Grove'],
    lines: [
      'Water falls off the rock into a cold pool, and the air is full of mist.',
      'A small waterfall in a green grove, loud after rain.',
    ],
  },
  meadow: {
    nouns: ['Meadow', 'Glade'],
    lines: [
      'A meadow ringed by trees, where deer come out to graze.',
      'A quiet glade in the {around}. Deer tracks cross it everywhere.',
    ],
  },
  herons: {
    nouns: ['Shallows', 'Reach'],
    lines: [
      'Herons stand still in the shallows, waiting for fish.',
      'Warm shallow water where herons wade at dawn and dusk.',
    ],
  },
  bridge: {
    nouns: ['Bridge', 'Crossing'],
    lines: [
      'The stone piers of a bridge that once crossed here. Its deck is long gone.',
      'Old stones in the water where people crossed long ago.',
    ],
  },
  lookout: {
    nouns: ['Lookout', 'Crag'],
    lines: [
      'A flat rock high above the land. From the top you can see far.',
      'A crag with a wide view over the {around}.',
    ],
  },
  hotspring: {
    nouns: ['Springs', 'Pools'],
    lines: [
      'Warm water steams in a pool among the rocks, even in winter.',
      'Hot pools in the rock, faintly lit at night by their own mist.',
    ],
  },
  cave: {
    nouns: ['Cave', 'Hollow'],
    lines: [
      'A dark opening in the rock. Cold air breathes out of it. It goes deeper.',
      'A cave mouth, too deep to see the end of. Your scouts did not go in.',
    ],
  },
};

const AROUND_WORD: Record<Terrain, string> = {
  forest: 'forest',
  grass: 'meadows',
  sand: 'shore',
  water: 'water',
  rock: 'hills',
  ice: 'ice',
};

const WHERE: Record<Terrain, string> = {
  forest: 'in the forest',
  grass: 'in the meadows',
  sand: 'on the shore',
  water: 'out on the water',
  rock: 'in the hills',
  ice: 'out on the ice',
};

const PERSON_SALT = 0x4f1bbcdc;
const WORD_SALT = 0x2545f491;
const NOUN_SALT = 0x9e3779b9;
const LINE_SALT = 0x7f4a7c15;

const pick = <T>(list: readonly T[], at: number) => list[Math.floor(at * list.length)]!;

/** The name of the helper who lives at (x, y): the scout of a camp, or of the start cell. */
export const personAt = (seed: number, x: number, y: number) =>
  pick(PEOPLE, hash2(seed ^ PERSON_SALT, x, y));

/** A place's name: "The Heron Stones". */
export function placeName(land: Land, kind: FindId | SightId, x: number, y: number): string {
  const word = pick(WORDS, hash2(land.seed ^ WORD_SALT, x, y));
  return `The ${word} ${pick(PLACES[kind].nouns, hash2(land.seed ^ NOUN_SALT, x, y))}`;
}

/** The one sentence that tells of a place, naming what lies around it. */
export function placeLine(land: Land, kind: FindId | SightId, x: number, y: number): string {
  const line = pick(PLACES[kind].lines, hash2(land.seed ^ LINE_SALT, x, y));
  const count = new Map<Terrain, number>();
  for (const [dx, dy] of AROUND) {
    const t = natural(land, x + dx, y + dy);
    count.set(t, (count.get(t) ?? 0) + 1);
  }
  const most = [...count].sort((a, b) => b[1] - a[1])[0]![0];
  return line.replace('{around}', AROUND_WORD[most]);
}

/** Where a place lies, said plainly: "in the forest". */
export const placeWhere = (land: Land, x: number, y: number) => WHERE[natural(land, x, y)];

/** What a scout came upon, as news: "Mira found the Heron Stones in the forest." */
export function foundLine(land: Land, e: { x: number; y: number; by: string }): string {
  const name = placeName(land, placeAt(land, e.x, e.y)!, e.x, e.y);
  return `${e.by} found ${name.replace(/^The /, 'the ')} ${placeWhere(land, e.x, e.y)}.`;
}

const TOWN_ENDS = ['wick', 'ford', 'by', 'stead', 'holm', 'ton', 'mere', 'dale'];
const TOWN_NAME_SALT = 0x165667b1;

/** A town of another people, named from a word and an ending: "Hazelwick" (P3c). */
export function townName(seed: number, x: number, y: number): string {
  const word = pick(WORDS, hash2(seed ^ TOWN_NAME_SALT, x, y));
  return word + pick(TOWN_ENDS, hash2(seed ^ TOWN_NAME_SALT, y, x));
}

const TREES = ['Alder', 'Ash', 'Birch', 'Oak', 'Rowan', 'Yew', 'Elm', 'Beech', 'Holly', 'Pine'];
const WOOD_SALT = 0x4e3a91c7;

/** A town's own ground, named for its trees: "the Alder Wood" (run 2, cycle 1). */
export const woodName = (seed: number, x: number, y: number) =>
  `the ${pick(TREES, hash2(seed ^ WOOD_SALT, x, y))} Wood`;

/** `n` different names for the people of a place, fixed by the seed and the place. */
export function namesAt(seed: number, x: number, y: number, n: number): string[] {
  const first = Math.floor(hash2(seed ^ PERSON_SALT, x, y) * PEOPLE.length);
  const step = 1 + Math.floor(hash2(seed ^ WORD_SALT, y, x) * 4);
  // A step of 1 to 4 over 24 names gives at least 6 before one comes round again.
  return Array.from({ length: n }, (_, i) => PEOPLE[(first + i * step) % PEOPLE.length]!);
}

const LAND_WORDS = ['Heron', 'Amber', 'Linden', 'Otter', 'Sorrel', 'Juniper', 'Raven', 'Aspen'];
const LAND_NOUNS = ['Coast', 'Shore', 'Reach', 'Land'];
const LAND_LINES = [
  'A shore nobody from home has walked. The birds here are not the ones you know.',
  'Long beaches and strange trees: the first step on land across the sea.',
  'Green cliffs and rivers running down to a sea you had never seen.',
];
const LAND_SALT = 0x3c6ef372;

/** A land across the sea, its name and sentence fixed by the seed and the landmass (run 1). */
export function landName(seed: number, mass: number): { name: string; line: string } {
  const at = (salt: number) => hash2(seed ^ LAND_SALT, mass, salt);
  return {
    name: `The ${pick(LAND_WORDS, at(1))} ${pick(LAND_NOUNS, at(2))}`,
    line: pick(LAND_LINES, at(3)),
  };
}
