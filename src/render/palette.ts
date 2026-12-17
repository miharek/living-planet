/** Colours from SPEC section 18. Art constants live here; game numbers live in balance.ts. */
export const PALETTE = {
  grass: ['#A4D77E', '#95CD70', '#B4E08E'],
  grassLip: '#7DBB5B',
  sand: '#EBDDA8',
  water: '#58BFE0',
  waterHighlight: '#C4F0FA',
  soil: ['#A0714B', '#7A5236'],
  stone: ['#8C93A3', '#6F7686'],
  tree: '#3FA35F',
  treeHighlight: '#66C47E',
  pine: '#2C8A5A',
  trunk: '#7A5236',
  plank: '#C99A5B',
  walls: '#F6E8CC',
  wallShade: '#DBC49E',
  roofs: ['#E4684A', '#EDBB52', '#4F97CB'],
  /** The long hall's roof, in a colour no other building has. */
  hallRoof: '#5A8C72',
  light: '#FFD66B',
  /** Firelight on the ground around a campfire or a lit home. */
  fire: '#FF9445',
  basket: '#C8A165',
  produce: '#E0A040',
  crate: '#B98C55',
  idle: '#9AA3AE',
  shirt: '#3E6E9E',
  frontier: '#8FB0C8',
  skin: '#F0C9A0',
  rock: '#B9C1CC',
  rockShade: '#939CAB',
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
    grass: ['#A8DC7A', '#99D26E', '#BCE68F'],
    grassLip: '#80BF5C',
    sand: PALETTE.sand,
    water: PALETTE.water,
    crowns: ['#74CC82', '#F2B5C8', '#7FD28A', '#F7CFDA'],
    pine: '#33946A',
  },
  summer: {
    grass: PALETTE.grass,
    grassLip: PALETTE.grassLip,
    sand: PALETTE.sand,
    water: PALETTE.water,
    crowns: ['#66C47E', '#5CBB74', '#72CB87'],
    pine: PALETTE.pine,
  },
  autumn: {
    grass: ['#BFC779', '#B1BD6C', '#CBD089'],
    grassLip: '#A3A85A',
    sand: PALETTE.sand,
    water: PALETTE.water,
    crowns: ['#EB9A48', '#DA6A3F', '#EFC44E', '#C9553B'],
    pine: '#2E7F56',
  },
  winter: {
    grass: ['#EEF3F6', '#E5EDF2', '#F7FAFB'],
    grassLip: '#C6D3DC',
    sand: '#E7E3D3',
    water: '#79B6D3',
    crowns: ['#F7FAFC', '#FFFFFF', '#EAF1F6'],
    pine: '#3B7A62',
  },
} as const;
