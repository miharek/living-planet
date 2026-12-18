import { EXPLORE, INSIGHT_NUMBERS as N, RESEARCH as R } from '../balance';
import { BUILDINGS, type BuildingId } from './buildings';
import { findAt, FIND_NAMES, type FindId } from './finds';
import type { Placed, Resource, State } from './state';
import { nights } from './time';
import { disc, key, revealed, terrain, type Terrain } from './world';

/** When an insight fires. Each kind is checked by `met` below. */
type Condition =
  | { standing: BuildingId; count: number }
  | { produced: Resource; total: number }
  | { nights: number }
  | { explorations: number }
  | { finds: number }
  | { buildings: number }
  | { searched: FindId }
  // A study: learned when this much knowledge has gone into it, chosen after `after`.
  | { study: number; after: string[] };

/** What an insight changes. Each kind is applied by a function below. */
export type Effect =
  | { unlock: BuildingId | BuildingId[] }
  | { boost: BuildingId; near: Terrain; radius: number; factor: number }
  | { boost: BuildingId; beside: BuildingId; radius: number; factor: number }
  | { exploreRadius: number };

export interface Insight {
  /** Written into saves; never changes meaning. */
  id: string;
  name: string;
  when: Condition;
  effect: Effect;
  toast: string;
  hint: string;
  /** For a study: what it does, said before it is chosen. */
  does?: string;
}

/** Insights replace a tech tree (SPEC section 15). Each fires once, when its condition is met. */
export const INSIGHTS: Insight[] = [
  {
    id: 'stilts',
    name: 'Stilts',
    when: { standing: 'dock', count: N.stilts.docks },
    effect: { unlock: 'stilt-house' },
    toast: 'Your people learned to build on water.',
    hint: 'Your people keep looking at the water.',
  },
  {
    id: 'saw-blades',
    name: 'Saw blades',
    when: { produced: 'wood', total: N.sawBlades.wood },
    effect: { unlock: 'sawmill' },
    toast: 'A better way to cut wood has been found.',
    hint: 'The woodcutters are tired of their axes.',
  },
  {
    id: 'masonry',
    name: 'Masonry',
    when: { produced: 'stone', total: N.masonry.stone },
    effect: { unlock: 'stone-house' },
    toast: 'Your people learned to shape stone.',
    hint: 'Loose stones are piling up.',
  },
  {
    id: 'letters',
    name: 'Letters',
    when: { buildings: N.letters.buildings },
    effect: { unlock: 'school' },
    toast: 'Your people want their children to learn to read.',
    hint: 'Children are drawing letters in the sand.',
  },
  {
    id: 'irrigation',
    name: 'Irrigation',
    when: { standing: 'farm', count: N.irrigation.farms },
    effect: {
      boost: 'farm',
      near: 'water',
      radius: N.irrigation.radius,
      factor: N.irrigation.factor,
    },
    toast: 'Channels now carry water to the fields.',
    hint: 'The farmers are digging little channels.',
  },
  {
    id: 'lanterns',
    name: 'Lanterns',
    when: { nights: N.lanterns.nights },
    effect: { unlock: 'lantern' },
    toast: 'Someone has made a light that lasts the night.',
    hint: 'The nights are very dark.',
  },
  {
    id: 'map-making',
    name: 'Map making',
    when: { explorations: N.mapMaking.explorations },
    effect: { exploreRadius: N.mapMaking.radius },
    toast: 'Your explorers started drawing maps.',
    hint: 'Someone is scratching lines in the sand.',
  },
  {
    id: 'preserving',
    name: 'Preserving',
    when: { nights: N.preserving.nights },
    effect: { unlock: 'smokehouse' },
    toast: 'Your people learned to smoke and dry food for the cold months.',
    hint: 'Your people worry about the cold months.',
  },
  {
    id: 'old-stories',
    name: 'Old stories',
    when: { finds: N.oldStories.finds },
    effect: { exploreRadius: N.oldStories.radius },
    toast: 'The old finds tell of lands farther out. Explorers now see more.',
    hint: 'The old things your people found keep them talking at night.',
  },
  {
    id: 'granaries',
    name: 'Granaries',
    when: { produced: 'food', total: N.granaries.food },
    effect: { unlock: 'granary' },
    toast: 'Your people learned to keep grain dry and safe.',
    hint: 'There is more food than there are baskets.',
  },
  {
    id: 'shipwrights',
    name: 'Shipwrights',
    when: { explorations: N.shipwrights.explorations },
    effect: { unlock: 'harbour' },
    toast: 'Your people learned to build boats that go farther out.',
    hint: 'The explorers want to cross the water.',
  },
  {
    id: 'great-works',
    name: 'Great works',
    when: { buildings: N.greatWorks.buildings },
    effect: { unlock: ['lighthouse', 'long-hall', 'tower'] },
    toast: 'Your people want to build something that will last.',
    hint: 'Your people sketch tall shapes in the dirt.',
  },
  {
    id: 'fish-racks',
    name: 'Fish racks',
    when: { nights: N.fishRacks.nights },
    effect: {
      boost: 'smokehouse',
      beside: 'dock',
      radius: N.fishRacks.radius,
      factor: N.fishRacks.factor,
    },
    toast: 'After a winter of smoked fish, your people dry the catch where it lands.',
    hint: 'The smokehouse fires smell of the sea.',
  },
  {
    id: 'timber-yards',
    name: 'Timber yards',
    when: { buildings: N.timberYards.buildings },
    effect: {
      boost: 'sawmill',
      beside: 'woodcutter',
      radius: N.timberYards.radius,
      factor: N.timberYards.factor,
    },
    toast: 'Logs now go straight from the axe to the saw.',
    hint: 'Logs pile up between the woodcutters and the sawmills.',
  },
  {
    id: 'star-paths',
    name: 'Star paths',
    when: { searched: 'stones' },
    effect: { exploreRadius: N.starPaths.radius },
    toast: 'The standing stones line up with the stars. Your explorers can find their way farther.',
    hint: 'Travellers tell of rings of tall stones, far out past the edge of the map.',
  },
  {
    id: 'stonecutters',
    name: 'Stonecutters',
    when: { produced: 'stone', total: N.stonecutters.stone },
    effect: { unlock: 'mason' },
    toast: 'Your quarry workers learned to cut stone in clean blocks.',
    hint: 'So much stone has passed through your hands.',
  },
  {
    id: 'grafting',
    name: 'Grafting',
    when: { produced: 'food', total: N.grafting.food },
    effect: { unlock: 'orchard' },
    toast: 'Your people learned to graft fruit trees at the forest edge.',
    hint: 'The wild apples by the forest are small but sweet.',
  },
  // Fire and craft (docs/LOOP.md, cycle 1): two ways to bricks, one for each lean that
  // meets clay, and pottery for the rest.
  {
    id: 'clay',
    name: 'Clay',
    when: { standing: 'dock', count: N.clay.docks },
    effect: { unlock: ['kiln', 'brick-house'] },
    toast: "Your people found clay at the water's edge, and fire makes it hard.",
    hint: 'The fishers come home with grey mud to their knees.',
  },
  {
    id: 'kilns',
    name: 'Kilns',
    when: { standing: 'mason', count: N.kilns.masons },
    effect: { unlock: ['kiln', 'brick-house'] },
    toast: "The clay around the masons' fires has baked as hard as stone.",
    hint: 'The ground by the forge is baked hard.',
  },
  // Studies (docs/EVOLVE.md, E2): learned by knowledge from schools, in the order the player
  // chooses. Some open buildings sooner than waiting for them; some reward where things stand.
  {
    id: 'apprentices',
    name: 'Apprentices',
    when: { study: R.apprentices.cost, after: [] },
    effect: {
      boost: 'school',
      beside: 'hut',
      radius: R.apprentices.radius,
      factor: R.apprentices.factor,
    },
    hint: 'Children learn best from the neighbours they grow up beside.',
    does: 'A school beside a hut teaches half again as much.',
    toast: 'Children now learn the trades next door.',
  },
  {
    id: 'crop-rotation',
    name: 'Crop rotation',
    when: { study: R.cropRotation.cost, after: [] },
    effect: {
      boost: 'farm',
      beside: 'farm',
      radius: R.cropRotation.radius,
      factor: R.cropRotation.factor,
    },
    hint: 'A field that rests a year in turn gives more the next.',
    does: 'A farm beside another farm makes a quarter more.',
    toast: 'The fields now rest in turn.',
  },
  {
    id: 'cartography',
    name: 'Cartography',
    when: { study: R.cartography.cost, after: [] },
    effect: { exploreRadius: R.cartography.radius },
    hint: 'A map drawn once saves a hundred wrong turns.',
    does: 'Scouts see three places around them, not two.',
    toast: 'Your scouts now carry maps.',
  },
  {
    id: 'carpentry',
    name: 'Carpentry',
    when: { study: R.carpentry.cost, after: [] },
    effect: { unlock: 'sawmill' },
    hint: 'Saws and planes, not only axes.',
    does: 'Your people can build a sawmill.',
    toast: 'Your people learned carpentry.',
  },
  {
    id: 'stonework',
    name: 'Stonework',
    when: { study: R.stonework.cost, after: [] },
    effect: { unlock: ['stone-house', 'mason'] },
    hint: 'Stone cut square stays where it is put.',
    does: "Your people can build stone houses and a mason's yard.",
    toast: 'Your people learned to work stone.',
  },
  {
    id: 'seafaring',
    name: 'Seafaring',
    when: { study: R.seafaring.cost, after: ['cartography'] },
    effect: { unlock: ['harbour', 'stilt-house'] },
    hint: 'With a map, the far shore is somewhere to go.',
    does: 'Your people can build a harbour and houses on stilts.',
    toast: 'Your people learned to sail.',
  },
  {
    id: 'husbandry',
    name: 'Husbandry',
    when: { study: R.husbandry.cost, after: ['crop-rotation'] },
    effect: { unlock: ['orchard', 'granary', 'smokehouse'] },
    hint: 'Plant, keep and store, and no winter is hungry.',
    does: 'Your people can build orchards, granaries and smokehouses.',
    toast: 'Your people learned to keep and store food.',
  },
  {
    id: 'forestry',
    name: 'Forestry',
    when: { study: R.forestry.cost, after: ['carpentry'] },
    effect: {
      boost: 'woodcutter',
      beside: 'sawmill',
      radius: R.forestry.radius,
      factor: R.forestry.factor,
    },
    hint: 'Cut where the saw is near, and plant where you cut.',
    does: 'A woodcutter near a sawmill makes a quarter more.',
    toast: 'Your woodcutters now work with the sawmill.',
  },
  {
    id: 'engineering',
    name: 'Engineering',
    when: { study: R.engineering.cost, after: ['carpentry', 'stonework'] },
    effect: { unlock: ['lighthouse', 'long-hall', 'tower'] },
    hint: 'Wood and stone together raise what neither can alone.',
    does: 'Your people can build the great works: a lighthouse, a long hall, a stone tower.',
    toast: 'Your people learned to raise great works.',
  },
  {
    id: 'pottery',
    name: 'Pottery',
    when: { study: R.pottery.cost, after: [] },
    effect: { unlock: ['kiln', 'brick-house'] },
    hint: 'Shape wet clay, put it in the fire, and it keeps its shape for ever.',
    does: 'Your people can build a kiln for bricks, and brick houses.',
    toast: 'Your people learned to fire clay.',
  },
];

function met(state: State, when: Condition, id: string): boolean {
  if ('study' in when) return (state.progress[id] ?? 0) >= when.study;
  if ('standing' in when)
    return state.buildings.filter((b) => b.type === when.standing).length >= when.count;
  if ('produced' in when) return state.produced[when.produced] >= when.total;
  if ('nights' in when) return nights(state) >= when.nights;
  if ('finds' in when) return state.found.length >= when.finds;
  // Only buildings that house, work or store count, so cheap lanterns are no shortcut.
  if ('buildings' in when)
    return (
      state.buildings.filter((b) => {
        const def = BUILDINGS[b.type];
        return def.homes || def.workers || Object.keys(def.storage).length;
      }).length >= when.buildings
    );
  if ('searched' in when)
    return state.found.some((t) => {
      if (t.includes(':')) return false;
      const [x, y] = t.split(',').map(Number) as [number, number];
      return findAt(state, x, y) === when.searched;
    });
  return state.explored >= when.explorations;
}

/** Adds every insight whose condition has become true, once, in table order. */
export function discover(state: State): State {
  const found = INSIGHTS.filter((i) => !state.insights.includes(i.id) && met(state, i.when, i.id));
  if (!found.length) return state;
  const insights = [...state.insights, ...found.map((i) => i.id)];
  // A study that is learned is no longer studied; the next is the player's choice.
  const studying = state.studying && insights.includes(state.studying) ? null : state.studying;
  return { ...state, insights, studying };
}

const effects = (state: State) =>
  INSIGHTS.filter((i) => state.insights.includes(i.id)).map((i) => i.effect);

/** The insights that unlock a building: any one of them is enough. */
const unlocking = (building: BuildingId) =>
  INSIGHTS.filter((i) => 'unlock' in i.effect && [i.effect.unlock].flat().includes(building));

/** Whether a building may be built: locked only while no insight that unlocks it is known. */
export function unlocked(state: State, building: BuildingId): boolean {
  const by = unlocking(building);
  return by.length === 0 || by.some((i) => state.insights.includes(i.id));
}

/** How far exploring reveals. */
export function exploreRadius(state: State): number {
  return effects(state).reduce(
    (r, e) => ('exploreRadius' in e ? Math.max(r, e.exploreRadius) : r),
    EXPLORE.radius,
  );
}

/**
 * The production factor discovered insights give a building where it stands. `land` is asked
 * for only when a boost applies, since rebuilding the explored set is not free.
 */
export function boost(state: State, building: Placed, land = () => revealed(state)): number {
  return placeBoosts(state, building, land).reduce((f, e) => f * e.factor, 1);
}

type Boost = Extract<Effect, { boost: BuildingId }>;

/** The discovered boosts that apply to a building where it stands, so the sheet can name them. */
export function placeBoosts(state: State, building: Placed, land = () => revealed(state)): Boost[] {
  const out: Boost[] = [];
  for (const e of effects(state)) {
    if (!('boost' in e) || e.boost !== building.type) continue;
    const around = disc(building.x, building.y, e.radius);
    let near: boolean;
    if ('beside' in e) {
      const spots = new Set(around.map(([x, y]) => key(x, y)));
      // A building is never beside itself: a farm needs another farm for crop rotation.
      near = state.buildings.some(
        (b) =>
          b.type === e.beside &&
          spots.has(key(b.x, b.y)) &&
          (b.x !== building.x || b.y !== building.y),
      );
    } else {
      const known = land();
      near = around.some(([x, y]) => known.has(key(x, y)) && terrain(state, x, y) === e.near);
    }
    if (near) out.push(e);
  }
  return out;
}

/** The first insight not yet found, for the world panel's hint. */
export const nextHint = (state: State) =>
  INSIGHTS.find((i) => !('study' in i.when) && !state.insights.includes(i.id));

/** How a locked building is learned, and how far along that is; null once it can be built. */
export function learnedWhen(state: State, building: BuildingId): string | null {
  if (unlocked(state, building)) return null;
  const by = unlocking(building);
  // shortcut: names the first insight and the study, not every way; list them all once a
  // building has three insights that unlock it.
  const auto = by.find((i) => !('study' in i.when));
  const study = by.find((i) => 'study' in i.when);
  const school = study && `study ${study.name.toLowerCase()} at a school.`;
  if (!auto) return `Learned when you ${school}`;
  return whenText(state, auto.when) + (school ? ` Or ${school}` : '');
}

/** An insight's condition said plainly, with how far along it is. */
function whenText(state: State, w: Condition): string {
  const far = (n: number) => ` ${Math.floor(n)} so far.`;
  if ('standing' in w)
    return (
      `Learned when ${w.count} ${BUILDINGS[w.standing].name.toLowerCase()}s stand.` +
      far(state.buildings.filter((b) => b.type === w.standing).length)
    );
  if ('produced' in w)
    return `Learned after ${w.total} ${w.produced} made.` + far(state.produced[w.produced]);
  if ('nights' in w) return `Learned after ${w.nights} nights.` + far(nights(state));
  if ('finds' in w) return `Learned after ${w.finds} finds searched.` + far(state.found.length);
  if ('buildings' in w) return `Learned when ${w.buildings} buildings stand.`;
  if ('searched' in w)
    return `Learned by looking closer at ${FIND_NAMES[w.searched].toLowerCase()}.`;
  if ('study' in w) return `Learned by study.`;
  return `Learned after ${w.explorations} trips by scouts.` + far(state.explored);
}
