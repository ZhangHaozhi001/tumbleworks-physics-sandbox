// TumbleWorks — shared constants: field size, physics tuning, tools, challenges.
// Every number here is the single place the rest of the game reads it from,
// so a balance tweak is one edit, never a hunt through the engine.
export const VIEW = { width: 1280, height: 720 };
export const GROUND_Y = 660;
export const STEP = 1 / 60;
export const GRAVITY_NORMAL = 1500;
export const GRAVITY_LOW = 550;
export const WIND_ACCEL = 110;
export const GRID = 20;
export const SNAP_RADIUS = 16;
export const ERASE_RADIUS = 26;

// A rod snaps when stretched past its break strain. Wood gives first;
// steel holds more than twice as long, but weighs more per joint.
export const BREAK_STRAIN = { wood: 0.2, steel: 0.42 };
export const ROD_WIDTH = { wood: 9, steel: 7 };
export const POINT_MASS = { wood: 1, steel: 1.8 };
export const WHEEL_RADIUS = 22;
export const BALL_RADIUS = 16;
export const BOMB_RADIUS = 110;
export const BOMB_FUSE = 1.6;

export const PALETTE = {
  skyTop: '#1a2c4e',
  skyBottom: '#101a30',
  grid: 'rgba(120, 160, 220, 0.10)',
  gridBold: 'rgba(120, 160, 220, 0.18)',
  ground: '#7a4e24',
  groundTop: '#a06a32',
  groundLine: '#5d3a1a',
  steelGround: '#5b6672',
  wood: '#b07a3e',
  woodDark: '#7d5427',
  woodLight: '#d29a55',
  steel: '#9aa5b1',
  steelDark: '#5f6b78',
  steelLight: '#c8d2dc',
  joint: '#e8d9b0',
  wheelTire: '#22242a',
  wheelHub: '#d8b25a',
  ball: '#e4572e',
  ballHi: '#ff8a5c',
  bomb: '#1c1e24',
  fuse: '#ffb347',
  dust: '#cbb98a',
  spark: '#ffd23f',
  text: '#f2ead8',
  textDim: '#b9c4d6',
  accent: '#ffb347',
  danger: '#ff5a4e',
  good: '#7ddc7d',
};

// Toolbar tools, in the order the toolbar shows them. `key` is the keyboard shortcut.
export const TOOL_LIST = [
  { id: 'wood', key: '1', label: 'Wood beam', hint: 'Drag to build a wooden beam' },
  { id: 'steel', key: '2', label: 'Steel beam', hint: 'Drag to build a strong steel beam' },
  { id: 'wheel', key: '3', label: 'Wheel', hint: 'Click to place a powered wheel' },
  { id: 'ball', key: '4', label: 'Ball', hint: 'Click to drop a heavy ball' },
  { id: 'bomb', key: '5', label: 'Bomb', hint: 'Click to plant a bomb (blows 1.6s after Play)' },
  { id: 'erase', key: '6', label: 'Eraser', hint: 'Drag to remove parts' },
];

// Challenges, in the order the challenge picker shows them.
export const CHALLENGE_LIST = [
  {
    id: 'free', name: 'Free Play',
    goal: 'Build anything, then press Play.',
    tip: 'Drag beams, drop wheels and balls, plant a bomb.',
  },
  {
    id: 'bridge', name: 'Bridge the Gap',
    goal: 'Bridge the gap to the green zone.',
    tip: 'The ball rolls on top — hang the truss underneath the deck.',
  },
  {
    id: 'tower', name: 'Tower High',
    goal: 'Build the tallest tower you can.',
    tip: 'Wide base, cross-bracing, steel at the bottom.',
  },
  {
    id: 'castle', name: 'Topple the Castle',
    goal: 'Knock 70% of the castle down.',
    tip: 'Bombs break beams nearby. Aim at the base.',
  },
  {
    id: 'cart', name: 'Launch the Cart',
    goal: 'Drive the cart off the ramp.',
    tip: 'Powered wheels drive right. Give it a runway.',
  },
];
