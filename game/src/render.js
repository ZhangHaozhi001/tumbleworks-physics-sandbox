// TumbleWorks — drawing: blueprint workshop backdrop, wooden and steel
// beams with bolts, rolling wheels, balls, bombs with burning fuses,
// dust and debris, explosion flashes, and the ghost preview of the beam
// the player is dragging. Everything is canvas 2D, no images.
import {
  GROUND_Y, PALETTE, ROD_WIDTH, VIEW,
} from './config.js';

function drawBackdrop(ctx) {
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW.height);
  grad.addColorStop(0, PALETTE.skyTop);
  grad.addColorStop(1, PALETTE.skyBottom);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.strokeStyle = PALETTE.grid;
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = 0; x <= VIEW.width; x += 40) {
    ctx.moveTo(x + 0.5, 0);
    ctx.lineTo(x + 0.5, VIEW.height);
  }
  for (let y = 0; y <= VIEW.height; y += 40) {
    ctx.moveTo(0, y + 0.5);
    ctx.lineTo(VIEW.width, y + 0.5);
  }
  ctx.stroke();
  ctx.strokeStyle = PALETTE.gridBold;
  ctx.beginPath();
  for (let x = 0; x <= VIEW.width; x += 200) {
    ctx.moveTo(x + 0.5, 0);
    ctx.lineTo(x + 0.5, VIEW.height);
  }
  for (let y = 0; y <= VIEW.height; y += 200) {
    ctx.moveTo(0, y + 0.5);
    ctx.lineTo(VIEW.width, y + 0.5);
  }
  ctx.stroke();
}

function drawGround(ctx, phys) {
  for (let i = 0; i < phys.ground.length; i += 1) {
    const s = phys.ground[i];
    const steel = s.kind === 'steel';
    ctx.strokeStyle = steel ? PALETTE.steelGround : PALETTE.groundTop;
    ctx.lineWidth = 10;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(s.x1, s.y1);
    ctx.lineTo(s.x2, s.y2);
    ctx.stroke();
    ctx.strokeStyle = steel ? PALETTE.steelDark : PALETTE.groundLine;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(s.x1, s.y1 + 5);
    ctx.lineTo(s.x2, s.y2 + 5);
    ctx.stroke();
  }
  // Dirt below the floor line.
  ctx.fillStyle = PALETTE.ground;
  ctx.fillRect(0, GROUND_Y + 5, VIEW.width, VIEW.height - GROUND_Y - 5);
  ctx.strokeStyle = 'rgba(0,0,0,0.25)';
  ctx.lineWidth = 1;
  for (let x = 20; x < VIEW.width; x += 46) {
    ctx.beginPath();
    ctx.moveTo(x, GROUND_Y + 14);
    ctx.lineTo(x + 18, GROUND_Y + 30);
    ctx.stroke();
  }
}

function drawRod(ctx, rod) {
  const a = rod.a;
  const b = rod.b;
  const wood = rod.type === 'wood';
  const width = ROD_WIDTH[rod.type];
  const strain = Math.abs(rod.strain || 0);
  // A rod about to snap glows hot so the player can see the weak link.
  const hot = strain > (wood ? 0.13 : 0.28);
  ctx.strokeStyle = hot ? '#ff7a3c' : (wood ? PALETTE.wood : PALETTE.steel);
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(b.x, b.y);
  ctx.stroke();
  ctx.strokeStyle = wood ? PALETTE.woodLight : PALETTE.steelLight;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(b.x, b.y);
  ctx.stroke();
  // Bolts at both joints.
  ctx.fillStyle = PALETTE.joint;
  ctx.beginPath();
  ctx.arc(a.x, a.y, 3.5, 0, Math.PI * 2);
  ctx.arc(b.x, b.y, 3.5, 0, Math.PI * 2);
  ctx.fill();
}

function drawCircleBody(ctx, c) {
  if (c.kind === 'wheel') {
    ctx.fillStyle = PALETTE.wheelTire;
    ctx.beginPath();
    ctx.arc(c.x, c.y, c.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#454a55';
    ctx.lineWidth = 3;
    ctx.stroke();
    // Spokes turn with the roll, so motion reads at a glance.
    ctx.strokeStyle = PALETTE.wheelHub;
    ctx.lineWidth = 4;
    ctx.beginPath();
    for (let i = 0; i < 3; i += 1) {
      const ang = c.spin + (i * Math.PI * 2) / 3;
      ctx.moveTo(c.x, c.y);
      ctx.lineTo(c.x + Math.cos(ang) * (c.r - 5), c.y + Math.sin(ang) * (c.r - 5));
    }
    ctx.stroke();
    ctx.fillStyle = PALETTE.wheelHub;
    ctx.beginPath();
    ctx.arc(c.x, c.y, 5, 0, Math.PI * 2);
    ctx.fill();
  } else {
    const grad = ctx.createRadialGradient(c.x - 5, c.y - 6, 2, c.x, c.y, c.r);
    grad.addColorStop(0, PALETTE.ballHi);
    grad.addColorStop(1, PALETTE.ball);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(c.x, c.y, c.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.35)';
    ctx.lineWidth = 2;
    ctx.stroke();
  }
}

function drawBomb(ctx, bomb, time) {
  ctx.fillStyle = PALETTE.bomb;
  ctx.beginPath();
  ctx.arc(bomb.x, bomb.y, 13, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#000';
  ctx.lineWidth = 2;
  ctx.stroke();
  // Burning fuse: a spark that shrinks with the fuse.
  const fuse = Math.max(0, bomb.t);
  const spark = 0.5 + 0.5 * Math.sin(time * 22);
  ctx.strokeStyle = PALETTE.fuse;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(bomb.x + 8, bomb.y - 9);
  ctx.quadraticCurveTo(bomb.x + 16, bomb.y - 18, bomb.x + 12 + fuse * 2, bomb.y - 22);
  ctx.stroke();
  ctx.fillStyle = `rgba(255, 210, 63, ${0.5 + spark * 0.5})`;
  ctx.beginPath();
  ctx.arc(bomb.x + 12 + fuse * 2, bomb.y - 22, 3.5 + spark * 2, 0, Math.PI * 2);
  ctx.fill();
}

function drawParticles(ctx, phys) {
  for (let i = 0; i < phys.particles.length; i += 1) {
    const p = phys.particles[i];
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
    ctx.fillStyle = p.color;
    ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
  }
  ctx.globalAlpha = 1;
  for (let i = 0; i < phys.flashes.length; i += 1) {
    const f = phys.flashes[i];
    ctx.globalAlpha = Math.max(0, f.life) * 0.8;
    ctx.strokeStyle = '#ffd23f';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#fff3c4';
    ctx.beginPath();
    ctx.arc(f.x, f.y, Math.max(2, f.r * 0.45), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawGhost(ctx, ctl, world) {
  if (world.mode !== 'build') return;
  if (ctl.drag) {
    const d = ctl.drag;
    ctx.strokeStyle = ctl.tool === 'wood' ? PALETTE.woodLight : PALETTE.steelLight;
    ctx.globalAlpha = 0.75;
    ctx.lineWidth = ROD_WIDTH[ctl.tool];
    ctx.lineCap = 'round';
    ctx.setLineDash([10, 6]);
    ctx.beginPath();
    ctx.moveTo(d.x1, d.y1);
    ctx.lineTo(d.x2, d.y2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.globalAlpha = 1;
    ctx.fillStyle = PALETTE.joint;
    ctx.beginPath();
    ctx.arc(d.x1, d.y1, 4, 0, Math.PI * 2);
    ctx.arc(d.x2, d.y2, 4, 0, Math.PI * 2);
    ctx.fill();
    const len = Math.hypot(d.x2 - d.x1, d.y2 - d.y1);
    ctx.fillStyle = PALETTE.text;
    ctx.font = '13px sans-serif';
    ctx.fillText(`${Math.round(len)}px`, (d.x1 + d.x2) / 2 + 10, (d.y1 + d.y2) / 2 - 10);
  } else if (ctl.hover && (ctl.tool === 'wheel' || ctl.tool === 'ball' || ctl.tool === 'bomb')) {
    const r = ctl.tool === 'wheel' ? 22 : ctl.tool === 'ball' ? 16 : 13;
    ctx.globalAlpha = 0.55;
    ctx.strokeStyle = PALETTE.text;
    ctx.lineWidth = 2;
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    ctx.arc(ctl.hover.x, ctl.hover.y, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.globalAlpha = 1;
  }
}

/** Draw one frame of the world onto ctx. `time` is the wall clock in seconds. */
export function drawWorld(ctx, world, ctl, time) {
  const phys = world.phys;
  drawBackdrop(ctx);
  drawGround(ctx, phys);
  // Green landing zone for the bridge challenge.
  if (world.challengeId === 'bridge') {
    ctx.fillStyle = 'rgba(125, 220, 125, 0.18)';
    ctx.fillRect(800, 0, VIEW.width - 800, GROUND_Y);
    ctx.strokeStyle = PALETTE.good;
    ctx.lineWidth = 3;
    ctx.setLineDash([8, 6]);
    ctx.strokeRect(800, 40, VIEW.width - 840, GROUND_Y - 80);
    ctx.setLineDash([]);
    ctx.fillStyle = PALETTE.good;
    ctx.font = 'bold 20px sans-serif';
    ctx.fillText('GOAL ZONE', 1010, 80);
  }
  for (let i = 0; i < phys.rods.length; i += 1) {
    if (!phys.rods[i].broken) drawRod(ctx, phys.rods[i]);
  }
  // Joints show as dots in both modes: in play they read as rubble and
  // debris once beams snap, so a collapsed structure never just vanishes.
  ctx.fillStyle = 'rgba(232, 217, 176, 0.8)';
  for (let i = 0; i < phys.points.length; i += 1) {
    const p = phys.points[i];
    if (p.kind === 'wheel') continue;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.pinned ? 5 : 3, 0, Math.PI * 2);
    ctx.fill();
  }
  // Wheel hubs roll as joints: draw them as wheels, spokes turning.
  for (let i = 0; i < phys.points.length; i += 1) {
    const p = phys.points[i];
    if (p.kind === 'wheel') {
      drawCircleBody(ctx, { x: p.x, y: p.y, r: p.radius, kind: 'wheel', spin: p.spin });
    }
  }
  for (let i = 0; i < phys.circles.length; i += 1) drawCircleBody(ctx, phys.circles[i]);
  for (let i = 0; i < phys.bombs.length; i += 1) drawBomb(ctx, phys.bombs[i], time);
  drawParticles(ctx, phys);
  drawGhost(ctx, ctl, world);
}
