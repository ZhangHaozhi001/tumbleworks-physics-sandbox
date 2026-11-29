// TumbleWorks — the world: build tools, challenge scenes, goals and scoring.
// It owns one physics engine plus the game-level state around it
// (which challenge is loaded, what the player built, what counts as a win).
import {
  BALL_RADIUS, BOMB_FUSE, CHALLENGE_LIST, GRID, GROUND_Y, SNAP_RADIUS,
  VIEW, WHEEL_RADIUS,
} from './config.js';
import { makeRng } from './random.js';
import {
  createPhysics, makeBomb, makeCircle, makePoint, makeRod, stepPhysics,
} from './physics.js';

export function createWorld(seed) {
  const world = {
    rng: makeRng(seed || 12345),
    phys: null,
    challengeId: 'free',
    challenge: CHALLENGE_LIST[0],
    mode: 'build', // 'build' (paused, placing parts) or 'play' (simulating)
    score: 0,
    best: 0,
    won: false,
    winText: '',
    elapsed: 0,
    towerMark: 0,
    cartMark: 0,
    ballHome: null,
    bombsLeft: 3,
    placedBombs: 0,
    message: '',
    messageAt: 0,
  };
  world.phys = createPhysics(world.rng);
  world.phys.gravity = 1500;
  return world;
}

function snap(v) {
  return Math.round(v / GRID) * GRID;
}

/** Nearest build point within SNAP_RADIUS, else null. */
export function nearestPoint(world, x, y) {
  let best = null;
  let bestD = SNAP_RADIUS;
  for (let i = 0; i < world.phys.points.length; i += 1) {
    const p = world.phys.points[i];
    const d = Math.hypot(p.x - x, p.y - y);
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  return best;
}

function addPoint(world, x, y, kind) {
  const existing = nearestPoint(world, x, y);
  if (existing !== null) return existing;
  const p = makePoint(snap(x), snap(y), kind, false);
  world.phys.points.push(p);
  return world.phys.points.length - 1;
}

/** Build a beam between two spots (drag). Returns true when a rod was added. */
export function buildBeam(world, x1, y1, x2, y2, type) {
  if (Math.hypot(x2 - x1, y2 - y1) < 24) return false;
  const a = addPoint(world, x1, y1, type);
  const b = addPoint(world, x2, y2, type);
  if (a === b) return false;
  for (let i = 0; i < world.phys.rods.length; i += 1) {
    const r = world.phys.rods[i];
    if (!r.broken && ((r.a === a && r.b === b) || (r.a === b && r.b === a))) return false;
  }
  world.phys.rods.push(makeRod(world.phys.points[a], world.phys.points[b], type));
  return true;
}

export function placeWheel(world, x, y) {
  // A wheel is a rolling joint: a point with a 22px collision radius and a
  // motor, so it can be tied to a chassis with rods and still roll.
  const p = makePoint(snap(x), snap(y), 'wheel', false);
  world.phys.points.push(p);
  return true;
}

export function placeBall(world, x, y) {
  world.phys.circles.push(makeCircle(snap(x), snap(y), BALL_RADIUS, 'ball', 0));
  return true;
}

export function placeBomb(world, x, y) {
  if (world.challengeId === 'castle' && world.placedBombs >= 3) {
    world.message = 'Out of bombs — reset to try again.';
    world.messageAt = world.elapsed;
    return false;
  }
  world.phys.bombs.push(makeBomb(snap(x), snap(y), BOMB_FUSE));
  world.placedBombs += 1;
  return true;
}

/** Erase parts near (x, y): circles, bombs, and rods with a joint nearby. */
export function eraseAt(world, x, y, radius) {
  const phys = world.phys;
  let removed = 0;
  for (let i = phys.circles.length - 1; i >= 0; i -= 1) {
    const c = phys.circles[i];
    if (Math.hypot(c.x - x, c.y - y) < radius + c.r) {
      phys.circles.splice(i, 1);
      removed += 1;
    }
  }
  for (let i = phys.bombs.length - 1; i >= 0; i -= 1) {
    const b = phys.bombs[i];
    if (Math.hypot(b.x - x, b.y - y) < radius + 14) {
      phys.bombs.splice(i, 1);
      removed += 1;
    }
  }
  const doomed = new Set();
  for (let i = 0; i < phys.points.length; i += 1) {
    const p = phys.points[i];
    if (Math.hypot(p.x - x, p.y - y) < radius) doomed.add(p);
  }
  if (doomed.size > 0) {
    for (let i = phys.rods.length - 1; i >= 0; i -= 1) {
      const r = phys.rods[i];
      if (doomed.has(r.a) || doomed.has(r.b)) {
        phys.rods.splice(i, 1);
        removed += 1;
      }
    }
    // Drop joints nothing holds any more (but keep pinned anchors).
    for (let i = phys.points.length - 1; i >= 0; i -= 1) {
      const p = phys.points[i];
      if (p.pinned || !doomed.has(p)) continue;
      let held = false;
      for (let j = 0; j < phys.rods.length; j += 1) {
        if (phys.rods[j].a === p || phys.rods[j].b === p) { held = true; break; }
      }
      if (!held) phys.points.splice(i, 1);
    }
  }
  return removed;
}

// --- Challenge scenes -------------------------------------------------------

function setGround(world, segments) {
  world.phys.ground = segments;
}

function flatGround() {
  return [{ x1: 0, y1: GROUND_Y, x2: VIEW.width, y2: GROUND_Y, kind: 'ground' }];
}

/** A little ramp on the right side, for carts to launch off. */
function rampGround() {
  return [
    { x1: 0, y1: GROUND_Y, x2: 980, y2: GROUND_Y, kind: 'ground' },
    { x1: 980, y1: GROUND_Y, x2: 1180, y2: 560, kind: 'steel' },
    { x1: 1180, y1: 560, x2: VIEW.width, y2: 560, kind: 'steel' },
  ];
}

function gapGround() {
  return [
    { x1: 0, y1: GROUND_Y, x2: 520, y2: GROUND_Y, kind: 'ground' },
    { x1: 760, y1: GROUND_Y, x2: VIEW.width, y2: GROUND_Y, kind: 'ground' },
  ];
}

/** Build a beam grid: columns of stacked rectangles, `rows` high. */
function buildGrid(world, x0, y0, cols, rows, cell, type) {
  const idx = [];
  for (let r = 0; r <= rows; r += 1) {
    idx.push([]);
    for (let c = 0; c <= cols; c += 1) {
      const p = makePoint(x0 + c * cell, y0 - r * cell, type, false);
      world.phys.points.push(p);
      idx[r].push(world.phys.points.length - 1);
    }
  }
  for (let r = 0; r <= rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      world.phys.rods.push(makeRod(world.phys.points[idx[r][c]], world.phys.points[idx[r][c + 1]], type));
    }
  }
  for (let c = 0; c <= cols; c += 1) {
    for (let r = 0; r < rows; r += 1) {
      world.phys.rods.push(makeRod(world.phys.points[idx[r][c]], world.phys.points[idx[r + 1][c]], type));
    }
  }
  // Cross-braces on every other cell so the grid reads as a built structure.
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      if ((r + c) % 2 === 0) {
        world.phys.rods.push(makeRod(world.phys.points[idx[r][c]], world.phys.points[idx[r + 1][c + 1]], type));
      }
    }
  }
  return idx;
}

function buildCart(world, x, y) {
  // A low, wide cart: two rows of chassis with the wheel hubs bolted on
  // below, so the centre of mass stays low and it drives instead of tipping.
  const top = [];
  const bot = [];
  for (let i = 0; i < 3; i += 1) {
    const p = makePoint(x + i * 46, y + 10, 'wood', false);
    world.phys.points.push(p);
    top.push(world.phys.points.length - 1);
    const q = makePoint(x + i * 46, y + 34, 'wood', false);
    world.phys.points.push(q);
    bot.push(world.phys.points.length - 1);
  }
  for (let i = 0; i < 2; i += 1) {
    world.phys.rods.push(makeRod(world.phys.points[top[i]], world.phys.points[top[i + 1]], 'steel'));
    world.phys.rods.push(makeRod(world.phys.points[bot[i]], world.phys.points[bot[i + 1]], 'steel'));
    world.phys.rods.push(makeRod(world.phys.points[top[i]], world.phys.points[bot[i]], 'steel'));
    world.phys.rods.push(makeRod(world.phys.points[top[i]], world.phys.points[bot[i + 1]], 'steel'));
  }
  world.phys.rods.push(makeRod(world.phys.points[top[2]], world.phys.points[bot[2]], 'steel'));
  // Wheels are hub joints bolted to the chassis: each hub is a rolling
  // point, rodded to the chassis corners, so the cart holds together.
  // The mounts are steel — a wood mount snaps the first time the cart
  // lands a jump.
  const hub1 = makePoint(x + 6, y + 74, 'wheel', false);
  const hub2 = makePoint(x + 86, y + 74, 'wheel', false);
  world.phys.points.push(hub1, hub2);
  world.phys.rods.push(makeRod(world.phys.points[bot[0]], hub1, 'steel'));
  world.phys.rods.push(makeRod(world.phys.points[top[0]], hub1, 'steel'));
  world.phys.rods.push(makeRod(world.phys.points[bot[2]], hub2, 'steel'));
  world.phys.rods.push(makeRod(world.phys.points[top[2]], hub2, 'steel'));
  void top;
  void bot;
}

/** Load a challenge scene fresh: clears the world, sets ground and presets. */
export function loadChallenge(world, id) {
  const def = CHALLENGE_LIST.find((c) => c.id === id) || CHALLENGE_LIST[0];
  world.challengeId = def.id;
  world.challenge = def;
  world.phys = createPhysics(world.rng);
  world.phys.gravity = 1500;
  world.mode = 'build';
  world.score = 0;
  world.best = 0;
  world.won = false;
  world.winText = '';
  world.elapsed = 0;
  world.towerMark = 0;
  world.cartMark = 0;
  world.ballHome = null;
  world.bombsLeft = 3;
  world.placedBombs = 0;
  world.message = '';
  world.kicked = false;
  if (id === 'bridge') {
    setGround(world, gapGround());
    world.phys.circles.push(makeCircle(180, GROUND_Y - BALL_RADIUS, BALL_RADIUS, 'ball', 0));
    world.ballHome = world.phys.circles[0];
    // Bolted anchors on each bank: the bridge ties off to these pinned
    // joints. (Posts standing in the ball's lane would block it.)
    world.phys.points.push(makePoint(520, GROUND_Y, 'steel', true));
    world.phys.points.push(makePoint(760, GROUND_Y, 'steel', true));
  } else if (id === 'tower') {
    setGround(world, flatGround());
    // A starter platform of four steel feet to build on.
    const y = GROUND_Y;
    for (let i = 0; i < 4; i += 1) {
      const p = makePoint(560 + i * 40, y, 'steel', i === 0 || i === 3);
      world.phys.points.push(p);
      if (i > 0) world.phys.rods.push(makeRod(world.phys.points[world.phys.points.length - 2], p, 'steel'));
    }
  } else if (id === 'castle') {
    setGround(world, flatGround());
    // Two keeps of wood and steel, standing on the right, big enough that
    // one bomb takes a side out and the rest topples instead of dissolving.
    buildGrid(world, 800, GROUND_Y, 5, 6, 44, 'wood');
    buildGrid(world, 1080, GROUND_Y, 4, 7, 44, 'steel');
    world.message = 'You have 3 bombs. Plant them, press Play.';
    world.messageAt = 0;
  } else if (id === 'cart') {
    setGround(world, rampGround());
    buildCart(world, 180, GROUND_Y - 106);
  } else {
    setGround(world, rampGround());
    // Free play starts with a small demo rig so the first frame is alive.
    buildGrid(world, 180, GROUND_Y, 2, 2, 46, 'wood');
    world.phys.circles.push(makeCircle(700, GROUND_Y - BALL_RADIUS, BALL_RADIUS, 'ball', 0));
  }
}

export function resetWorld(world) {
  loadChallenge(world, world.challengeId);
}

/** Advance the world one fixed step while playing; checks challenge goals. */
export function stepWorld(world, dt) {
  if (world.mode !== 'play') return;
  world.elapsed += dt;
  stepPhysics(world.phys, dt);
  const phys = world.phys;
  // The bridge ball is fired from a launcher when play starts, so the
  // challenge is really about whether the bridge holds under it.
  if (world.challengeId === 'bridge' && !world.kicked && world.ballHome) {
    world.kicked = true;
    const b = world.ballHome;
    b.ox = b.x - 420 * dt;
  }
  // The cart gets a starting shove too: a standing start on motor torque
  // alone tips it over, a rolling start drives it down the runway.
  if (world.challengeId === 'cart' && !world.kicked) {
    world.kicked = true;
    for (let i = 0; i < phys.points.length; i += 1) {
      const p = phys.points[i];
      if (p.kind === 'wheel') p.ox = p.x - 200 * dt;
    }
  }
  if (world.challengeId === 'bridge' && world.ballHome && !world.won) {
    const b = world.ballHome;
    if (b.x > 800 && b.y > GROUND_Y - 80) {
      world.won = true;
      world.winText = 'Bridge crossed! +500';
      world.score += 500;
    }
  } else if (world.challengeId === 'tower') {
    let top = GROUND_Y;
    for (let i = 0; i < phys.points.length; i += 1) {
      const p = phys.points[i];
      if (!p.pinned) top = Math.min(top, p.y);
    }
    const height = Math.max(0, Math.round((GROUND_Y - top) / 10) * 10);
    world.towerMark = Math.max(world.towerMark, height);
    world.score = world.towerMark;
    if (world.elapsed > 6 && !world.won && world.towerMark >= 150) {
      world.won = true;
      world.winText = `Tower held at ${world.towerMark}cm!`;
    }
  } else if (world.challengeId === 'castle' && !world.won) {
    let total = 0;
    let down = 0;
    for (let i = 0; i < phys.points.length; i += 1) {
      const p = phys.points[i];
      if (p.pinned) continue;
      total += 1;
      if (p.y > GROUND_Y - 110) down += 1;
    }
    if (total > 0 && down / total >= 0.7 && world.elapsed > 2) {
      world.won = true;
      world.winText = 'Castle toppled! +500';
      world.score += 500;
    }
  } else if (world.challengeId === 'cart') {
    let far = 0;
    for (let i = 0; i < phys.circles.length; i += 1) {
      far = Math.max(far, phys.circles[i].x);
    }
    for (let i = 0; i < phys.points.length; i += 1) {
      const p = phys.points[i];
      if (p.kind === 'wheel') far = Math.max(far, p.x);
    }
    world.cartMark = Math.max(world.cartMark, Math.round(far));
    world.score = Math.max(0, world.cartMark - 180);
    if (!world.won && far > 1150) {
      world.won = true;
      world.winText = 'Full flight! The cart cleared the ramp.';
    }
  }
  if (world.score > world.best) world.best = world.score;
}
