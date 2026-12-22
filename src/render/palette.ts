/** Colours from SPEC section 18. Art constants live here; game numbers live in balance.ts. */
export const PALETTE = {
  grass: ['#8C9A4C', '#7E8E44', '#A3A65A'],
  grassLip: '#75803C',
  sand: '#D2BC8A',
  water: '#3E86A6',
  waterHighlight: '#A9CFD6',
  soil: ['#84603F', '#644630'],
  stone: ['#98938A', '#78736B'],
  tree: '#5F7A36',
  treeHighlight: '#7E9646',
  pine: '#3F6440',
  trunk: '#6E4B31',
  plank: '#AD8252',
  walls: '#E9D8B4',
  wallShade: '#DCC79E',
  roofs: ['#A25A3E', '#C9A052', '#5F7488'],
  /** The long hall's roof, in a colour no other building has. */
  hallRoof: '#5E7358',
  light: '#FFD66B',
  /** Firelight on the ground around a campfire or a lit home. */
  fire: '#FF9445',
  basket: '#B08B54',
  produce: '#E0A040',
  crate: '#A67C4A',
  idle: '#9AA3AE',
  shirt: '#3F618A',
  frontier: '#8FB0C8',
  skin: '#F0C9A0',
  rock: '#B0AA9E',
  rockShade: '#8D877C',
  snow: '#FFFFFF',
  deer: '#B07A4A',
  heron: '#D9DEE4',
  spring: '#8FD8E3',
  cave: '#2B2F38',
} as const;

/**
 * What changes with the season (SPEC section 18): ground, lips, round tree crowns (one picked
 * per tree) and pines. Summer is the base palette.
 */
export const SEASON_COLORS = {
  spring: {
    grass: ['#93A74E', '#839A46', '#A9B45E'],
    grassLip: '#7A8C40',
    sand: PALETTE.sand,
    water: PALETTE.water,
    crowns: ['#7F9C48', '#E3A9B4', '#8CA652', '#EBC4C8'],
    pine: '#456E46',
  },
  summer: {
    grass: PALETTE.grass,
    grassLip: PALETTE.grassLip,
    sand: PALETTE.sand,
    water: PALETTE.water,
    crowns: ['#728446', '#63773D', '#84914E'],
    pine: PALETTE.pine,
  },
  autumn: {
    grass: ['#A89A52', '#998C48', '#B8A762'],
    grassLip: '#8E7F42',
    sand: PALETTE.sand,
    water: PALETTE.water,
    crowns: ['#D08A3C', '#BC5E34', '#D6AC44', '#A84C32'],
    pine: '#41623E',
  },
  winter: {
    grass: ['#EEF3F6', '#E5EDF2', '#F7FAFB'],
    grassLip: '#C6D3DC',
    sand: '#E7E3D3',
    water: '#5F93AC',
    crowns: ['#D9DFDF', '#E4E8E6', '#CBD4D6'],
    pine: '#48685A',
  },
} as const;
