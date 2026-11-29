// TumbleWorks — the verlet physics engine. Pure simulation, no drawing:
// points and rods (breakable beams), rolling circles (balls and powered
// wheels), timed bombs, dust and debris particles, and ground segments.
// One fixed step is step(dt); call it at 60 Hz and the world is stable.
import {
  BREAK_STRAIN, GROUND_Y, POINT_MASS, STEP, VIEW,
} from './config.js';

const DAMPING = 0.999;
// Twelve relaxation passes: a long span (the bridge deck) only holds its
// shape when the solver has time to propagate the load to the supports.
// The worlds here are tiny (tens of rods), so the cost is negligible.
const ITERATIONS = 12;
const RESTITUTION = 0.25;

export function makePoint(x, y, kind, pinned) {
  return {
    x, y, ox: x, oy: y,
    invMass: pinned ? 0 : 1 / (POINT_MASS[kind] || 1),
    kind, pinned: !!pinned, broken: false,
    // Collision radius: joints are small dots; a wheel hub rolls like a ball.
    radius: kind === 'wheel' ? 22 : 3,
    motor: kind === 'wheel' ? 1 : 0,
    spin: 0, grounded: false,
  };
}

export function makeRod(a, b, type) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  return {
    a, b, type, broken: false,
    rest: Math.hypot(dx, dy),
    strain: 0,
  };
}

export function makeCircle(x, y, r, kind, motor) {
  return {
    x, y, ox: x, oy: y, r, kind,
    motor: motor || 0, spin: 0, grounded: false,
  };
}

export function makeBomb(x, y, fuse) {
  return { x, y, t: fuse, fuse, gone: false };
}

export function makeParticle(x, y, vx, vy, life, color, size, grav) {
  return {
    x, y, vx, vy, life, maxLife: life, color, size, grav: grav !== false,
  };
}

export function createPhysics(rng) {
  return {
    rng,
    points: [],
    rods: [],
    circles: [],
    bombs: [],
    particles: [],
    flashes: [],
    // Ground is a list of {x1, y1, x2, y2, kind} segments. 'ground' is dirt,
    // 'steel' is a metal plate (the ramp). The floor is always there.
    ground: [{ x1: 0, y1: GROUND_Y, x2: VIEW.width, y2: GROUND_Y, kind: 'ground' }],
    gravity: 1500,
    wind: 0,
    time: 0,
    events: [],
  };
}

/** Closest point on segment (x1,y1)-(x2,y2) to (x,y); returns {x, y, d}. */
function closestOnSegment(x, y, s) {
  const dx = s.x2 - s.x1;
  const dy = s.y2 - s.y1;
  const len2 = dx * dx + dy * dy;
  let t = len2 === 0 ? 0 : ((x - s.x1) * dx + (y - s.y1) * dy) / len2;
  t = Math.max(0, Math.min(1, t));
  const cx = s.x1 + dx * t;
  const cy = s.y1 + dy * t;
  return { x: cx, y: cy, d: Math.hypot(x - cx, y - cy), t };
}

function pushPointOutOfGround(p, phys) {
  for (let i = 0; i < phys.ground.length; i += 1) {
    const s = phys.ground[i];
    const c = closestOnSegment(p.x, p.y, s);
    if (c.d <= 0.0001) {
      p.y = Math.min(p.y, s.y1) - p.radius;
      continue;
    }
    // Unit normal to the segment's top side (up, away from the ground).
    const len = Math.hypot(s.x2 - s.x1, s.y2 - s.y1) || 1;
    const ux = (s.y2 - s.y1) / len;
    const uy = -(s.x2 - s.x1) / len;
    // Signed distance above the surface along that normal.
    const above = (p.x - c.x) * ux + (p.y - c.y) * uy;
    // How far the contact point is from the segment's ends: a joint
    // hanging over the gap is nearest a bank edge, not under the ground.
    const endD = Math.min(
      Math.hypot(c.x - s.x1, c.y - s.y1),
      Math.hypot(c.x - s.x2, c.y - s.y2),
    );
    // Resting contact, or sunk through the surface: a joint that gets
    // shoved more than its radius under the ground line must be put back
    // on top, or it falls through the world and drags the structure down.
    // The underside rescue only counts well inside the segment, so a deck
    // joint hanging over the gap (contact at a bank edge) is not yanked
    // sideways onto the bank.
    if (c.d < p.radius || (above < 0 && endD > p.radius + 2)) {
      p.x = c.x + ux * p.radius;
      p.y = c.y + uy * p.radius;
      if (uy < -0.5) p.grounded = true;
    }
  }
  if (p.x < p.radius) p.x = p.radius;
  if (p.x > VIEW.width - p.radius) p.x = VIEW.width - p.radius;
  if (p.y > VIEW.height - p.radius) p.y = VIEW.height - p.radius;
}

function collideCircleGround(c, phys, dt) {
  c.grounded = false;
  for (let i = 0; i < phys.ground.length; i += 1) {
    const s = phys.ground[i];
    const close = closestOnSegment(c.x, c.y, s);
    // Unit normal to the segment's top side.
    const len = Math.hypot(s.x2 - s.x1, s.y2 - s.y1) || 1;
    const ux = (s.y2 - s.y1) / len;
    const uy = -(s.x2 - s.x1) / len;
    const above = (c.x - close.x) * ux + (c.y - close.y) * uy;
    // How far the contact point is from the segment's ends: a ball rolling
    // past a bank edge is nearest the edge, not under the ground.
    const endD = Math.min(
      Math.hypot(close.x - s.x1, close.y - s.y1),
      Math.hypot(close.x - s.x2, close.y - s.y2),
    );
    // Resting contact, or sunk through the surface well inside the segment:
    // put the ball back on top instead of letting it fall through the world.
    if (close.d >= c.r && !(above < 0 && endD > c.r + 2)) continue;
    const nx = close.d > 0.0001 ? (c.x - close.x) / close.d : 0;
    const ny = close.d > 0.0001 ? (c.y - close.y) / close.d : -1;
    // If the ball is on the underside, the contact normal is the top side.
    const px = above < 0 ? ux : nx;
    const py = above < 0 ? uy : ny;
    c.x = close.x + px * c.r;
    c.y = close.y + py * c.r;
    // Bounce the velocity along the normal, scrub a little sideways speed.
    // Only the normal component bounces; the tangential (rolling) part
    // keeps 99.8% so a ball does not grind to a halt on flat ground.
    const vx = (c.x - c.ox) / dt;
    const vy = (c.y - c.oy) / dt;
    const vn = vx * px + vy * py;
    if (vn < 0) {
      const tx = vx - vn * px;
      const ty = vy - vn * py;
      const rx = tx * 0.998 - RESTITUTION * vn * px;
      const ry = ty * 0.998 - RESTITUTION * vn * py;
      c.ox = c.x - rx * dt;
      c.oy = c.y - ry * dt;
      if (Math.abs(vn) > 120) {
        phys.events.push({ type: 'thud', x: c.x, y: c.y, power: Math.min(1, Math.abs(vn) / 600) });
      }
    }
    if (py < -0.5) c.grounded = true;
  }
  if (c.x < c.r) { c.x = c.r; c.ox = c.x - (c.x - c.ox) * -0.4; }
  if (c.x > VIEW.width - c.r) { c.x = VIEW.width - c.r; c.ox = c.x - (c.x - c.ox) * -0.4; }
  if (c.y > VIEW.height - c.r) { c.y = VIEW.height - c.r; c.oy = c.y - (c.y - c.oy) * -0.4; }
}

function collideCircleRod(c, phys) {
  for (let i = 0; i < phys.rods.length; i += 1) {
    const rod = phys.rods[i];
    if (rod.broken) continue;
    const a = rod.a;
    const b = rod.b;
    if (!a || !b) continue;
    const close = closestOnSegment(c.x, c.y, { x1: a.x, y1: a.y, x2: b.x, y2: b.y });
    const minD = c.r + 3;
    if (close.d >= minD || close.d < 0.0001) continue;
    const nx = (c.x - close.x) / close.d;
    const ny = (c.y - close.y) / close.d;
    const push = minD - close.d;
    c.x += nx * push * 0.8;
    c.y += ny * push * 0.8;
    // Shove the rod's ends a little the other way, split by their mass.
    const w = 0.2 * push;
    const total = a.invMass + b.invMass;
    if (total > 0) {
      a.x -= nx * w * (a.invMass / total);
      a.y -= ny * w * (a.invMass / total);
      b.x -= nx * w * (b.invMass / total);
      b.y -= ny * w * (b.invMass / total);
    }
  }
}

function collideCircles(phys, dt) {
  const cs = phys.circles;
  for (let i = 0; i < cs.length; i += 1) {
    for (let j = i + 1; j < cs.length; j += 1) {
      const a = cs[i];
      const b = cs[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      const min = a.r + b.r;
      if (d >= min || d < 0.0001) continue;
      const nx = dx / d;
      const ny = dy / d;
      const push = (min - d) / 2;
      a.x -= nx * push;
      a.y -= ny * push;
      b.x += nx * push;
      b.y += ny * push;
      void dt;
    }
  }
}

function explodeBomb(phys, bomb, radius) {
  const rng = phys.rng;
  phys.flashes.push({ x: bomb.x, y: bomb.y, r: 10, life: 1 });
  for (let i = 0; i < 42; i += 1) {
    const angle = rng.range(0, Math.PI * 2);
    const speed = rng.range(80, 520);
    phys.particles.push(makeParticle(
      bomb.x, bomb.y,
      Math.cos(angle) * speed, Math.sin(angle) * speed - 120,
      rng.range(0.35, 0.9),
      rng.pick(['#ffb347', '#ff5a4e', '#ffd23f', '#8a8a8a']),
      rng.range(2, 5), true,
    ));
  }
  for (let i = 0; i < phys.points.length; i += 1) {
    const p = phys.points[i];
    if (p.pinned || p.invMass === 0) continue;
    const dx = p.x - bomb.x;
    const dy = p.y - bomb.y;
    const d = Math.hypot(dx, dy);
    if (d > radius || d < 1) continue;
    const force = (1 - d / radius) * 16;
    p.ox -= (dx / d) * force;
    p.oy -= (dy / d) * force;
  }
  for (let i = 0; i < phys.circles.length; i += 1) {
    const c = phys.circles[i];
    const dx = c.x - bomb.x;
    const dy = c.y - bomb.y;
    const d = Math.hypot(dx, dy);
    if (d > radius || d < 1) continue;
    const force = (1 - d / radius) * 14;
    c.ox -= (dx / d) * force;
    c.oy -= (dy / d) * force;
  }
  for (let i = 0; i < phys.rods.length; i += 1) {
    const rod = phys.rods[i];
    if (rod.broken) continue;
    const a = rod.a;
    const b = rod.b;
    if (!a || !b) continue;
    const mx = (a.x + b.x) / 2;
    const my = (a.y + b.y) / 2;
    if (Math.hypot(mx - bomb.x, my - bomb.y) < radius * 0.8) {
      rod.broken = true;
      phys.events.push({ type: 'break', x: mx, y: my, kind: rod.type });
    }
  }
  phys.events.push({ type: 'boom', x: bomb.x, y: bomb.y, power: 1 });
}

/** One fixed physics step. `dt` is STEP (1/60). */
export function stepPhysics(phys, dt) {
  phys.events.length = 0;
  phys.time += dt;
  const dt2 = dt * dt;

  // 1. Integrate points and circles (gravity, wind, damping).
  // `grounded` still holds last step's collisions here, so a powered wheel
  // keeps driving until the step that leaves the ground.
  for (let i = 0; i < phys.points.length; i += 1) {
    const p = phys.points[i];
    if (p.pinned || p.invMass === 0) continue;
    // Powered wheels drive right while they touch the ground. The push is
    // strong because two hubs haul the whole chassis behind them.
    let ax = phys.wind;
    // Powered wheels drive right while they touch the ground. 1200
    // px/s^2 beats gravity's pull up the ramp, so a cart that reaches
    // the ramp under power climbs it and launches.
    if (p.motor !== 0 && p.grounded) ax += p.motor * 1200;
    const nx = p.x + (p.x - p.ox) * DAMPING + ax * dt2;
    const ny = p.y + (p.y - p.oy) * DAMPING + phys.gravity * dt2;
    p.ox = p.x;
    p.oy = p.y;
    p.x = nx;
    p.y = ny;
    if (p.kind === 'wheel') p.spin += ((p.x - p.ox) / dt) / p.radius * dt;
  }
  for (let i = 0; i < phys.circles.length; i += 1) {
    const c = phys.circles[i];
    let ax = phys.wind;
    if (c.kind === 'wheel' && c.motor !== 0 && c.grounded) ax += c.motor * 420;
    const nx = c.x + (c.x - c.ox) * DAMPING + ax * dt2;
    const ny = c.y + (c.y - c.oy) * DAMPING + phys.gravity * dt2;
    c.ox = c.x;
    c.oy = c.y;
    c.x = nx;
    c.y = ny;
    c.spin += ((c.x - c.ox) / dt) / c.r * dt;
  }

  // 2. Satisfy rods; over-strained rods snap and shed debris.
  for (let iter = 0; iter < ITERATIONS; iter += 1) {
    for (let i = 0; i < phys.rods.length; i += 1) {
      const rod = phys.rods[i];
      if (rod.broken) continue;
      const a = rod.a;
      const b = rod.b;
      if (!a || !b) continue;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      if (d < 0.0001) continue;
      rod.strain = (d - rod.rest) / rod.rest;
      // Only tension snaps a beam: a stretched rod over its break strain
      // cracks and sheds debris. Compression just pushes the joints apart
      // (the rod buckles instead of shattering), which keeps supports from
      // shattering the moment the deck settles on them.
      if (rod.strain > BREAK_STRAIN[rod.type]) {
        rod.broken = true;
        const mx = (a.x + b.x) / 2;
        const my = (a.y + b.y) / 2;
        phys.events.push({ type: 'break', x: mx, y: my, kind: rod.type });
        for (let k = 0; k < 5; k += 1) {
          phys.particles.push(makeParticle(
            mx, my,
            phys.rng.range(-90, 90), phys.rng.range(-160, -20),
            phys.rng.range(0.3, 0.7),
            rod.type === 'wood' ? '#b07a3e' : '#9aa5b1',
            phys.rng.range(2, 4), true,
          ));
        }
        continue;
      }
      const diff = (d - rod.rest) / d;
      const total = a.invMass + b.invMass;
      if (total === 0) continue;
      const wa = a.invMass / total;
      const wb = b.invMass / total;
      a.x += dx * diff * wa;
      a.y += dy * diff * wa;
      b.x -= dx * diff * wb;
      b.y -= dy * diff * wb;
    }
  }

  // 3. Collisions: circles with ground, rods and each other; points with ground.
  for (let i = 0; i < phys.points.length; i += 1) phys.points[i].grounded = false;
  for (let i = 0; i < phys.circles.length; i += 1) {
    collideCircleGround(phys.circles[i], phys, dt);
    collideCircleRod(phys.circles[i], phys);
  }
  collideCircles(phys, dt);
  for (let i = 0; i < phys.points.length; i += 1) pushPointOutOfGround(phys.points[i], phys);

  // 4. Bombs tick down, then go off.
  for (let i = 0; i < phys.bombs.length; i += 1) {
    const bomb = phys.bombs[i];
    if (bomb.gone) continue;
    bomb.t -= dt;
    if (bomb.t <= 0) {
      bomb.gone = true;
      explodeBomb(phys, bomb, 150);
    }
  }
  phys.bombs = phys.bombs.filter((b) => !b.gone);

  // 5. Particles and flashes age out.
  for (let i = phys.particles.length - 1; i >= 0; i -= 1) {
    const p = phys.particles[i];
    p.life -= dt;
    if (p.life <= 0) {
      phys.particles.splice(i, 1);
      continue;
    }
    p.vy += (p.grav ? 900 : 0) * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    if (p.y > VIEW.height - 2) {
      p.y = VIEW.height - 2;
      p.vy *= -0.3;
      p.vx *= 0.7;
    }
  }
  for (let i = phys.flashes.length - 1; i >= 0; i -= 1) {
    const f = phys.flashes[i];
    f.life -= dt * 2.4;
    f.r += 260 * dt;
    if (f.life <= 0) phys.flashes.splice(i, 1);
  }
}

export { STEP };
