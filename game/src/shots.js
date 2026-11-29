// TumbleWorks — deterministic screenshot scenes behind ?shot=<name>&seed=<n>.
// Each scene builds a real challenge setup with the same tools the player
// uses, runs the simulation forward a fixed number of steps, and freezes:
// the frame is exactly what a short game looks like, and the same seed
// always gives the same frame. No autopilot edits the world mid-flight.
import { GROUND_Y, STEP } from './config.js';
import { makeRng } from './random.js';
import {
  buildBeam, loadChallenge, placeBomb, stepWorld,
} from './world.js';

function buildTowerRig(world) {
  // A wide tower on the steel feet: steel base rows, wood above,
  // cross-braced, built beam by beam. Cell 40 keeps every joint on the
  // 20px snap grid, so the rig is exact.
  const xs = [560, 600, 640, 680];
  const base = GROUND_Y;
  const cell = 40;
  for (let row = 0; row < 5; row += 1) {
    const type = row < 2 ? 'steel' : 'wood';
    const y0 = base - row * cell;
    const y1 = base - (row + 1) * cell;
    for (let c = 0; c < xs.length; c += 1) {
      buildBeam(world, xs[c], y0, xs[c], y1, type);
    }
    for (let c = 0; c < xs.length - 1; c += 1) {
      buildBeam(world, xs[c], y1, xs[c + 1], y1, type);
    }
    for (let c = 0; c < xs.length - 1; c += 1) {
      if (row % 2 === 0) buildBeam(world, xs[c], y0, xs[c + 1], y1, type);
      else buildBeam(world, xs[c + 1], y0, xs[c], y1, type);
    }
  }
  // A steel cap and a ball on top, so the collapse has weight.
  buildBeam(world, xs[0], base - 5 * cell, xs[3], base - 5 * cell, 'steel');
}

function buildBridgeRig(world) {
  // An under-slung truss: the steel deck is the ball's rolling surface,
  // and the wood truss hangs BELOW it in the gap. A truss above the deck
  // would stand in the ball's lane (every rod is a 3px capsule the ball
  // collides with), so the deck stays clear on top.
  const y = GROUND_Y;
  for (let x = 520; x < 760; x += 40) {
    buildBeam(world, x, y, x + 40, y, 'steel');
    buildBeam(world, x, y + 40, x + 40, y + 40, 'wood');
    buildBeam(world, x, y, x, y + 40, 'wood');
    buildBeam(world, x + 40, y, x + 40, y + 40, 'wood');
    buildBeam(world, x, y, x + 40, y + 40, 'wood');
  }
  buildBeam(world, 560, y + 40, 640, y, 'wood');
  buildBeam(world, 700, y + 40, 640, y, 'wood');
  // The deck ends snap onto the pinned bank anchors, so the span is
  // bolted to the banks and the ball rolls straight onto it.
}

/**
 * Stage a screenshot scene on `world` and run it forward. Returns the
 * number of steps run. After this, main.js renders one frame and freezes.
 */
export function stageShot(name, world, seed) {
  world.rng = makeRng(seed || 7);
  let steps = 0;
  if (name === 'cart') {
    loadChallenge(world, 'cart');
    world.mode = 'play';
    // At ~175 steps the cart is airborne just past the ramp lip.
    steps = 175;
  } else if (name === 'bridge') {
    loadChallenge(world, 'bridge');
    buildBridgeRig(world);
    world.mode = 'play';
    // Ball is mid-span, the deck holding under it.
    steps = 70;
  } else if (name === 'castle') {
    loadChallenge(world, 'castle');
    // Bombs at the castles' outer feet: the blast takes one side out and
    // the keeps topple, instead of vaporising where they stand.
    placeBomb(world, 764, GROUND_Y - 24);
    placeBomb(world, 1292, GROUND_Y - 24);
    world.mode = 'play';
    steps = 108;
  } else {
    // Cover: the tower, mid-collapse in a gust of wind. The rig is sound,
    // so the scene pre-snaps three rods at the lower-left corner: the
    // collapse is already under way when the frame freezes.
    loadChallenge(world, 'tower');
    buildTowerRig(world);
    for (let i = 0; i < world.phys.rods.length; i += 1) {
      const rod = world.phys.rods[i];
      const mx = (rod.a.x + rod.b.x) / 2;
      const my = (rod.a.y + rod.b.y) / 2;
      if (mx > 550 && mx < 610 && my > 605 && my < 655) rod.broken = true;
    }
    world.phys.wind = 100;
    world.mode = 'play';
    steps = 90;
  }
  for (let i = 0; i < steps; i += 1) stepWorld(world, STEP);
  return steps;
}

export const SHOT_NAMES = ['cover', 'cart', 'bridge', 'castle'];
