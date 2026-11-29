// TumbleWorks — input: mouse building on the canvas plus keyboard shortcuts.
// The controller owns the current tool and the drag in progress; it calls
// into the world for every edit, and the renderer reads its drag state to
// draw the ghost preview.
import {
  ERASE_RADIUS, GRID, TOOL_LIST,
} from './config.js';
import {
  buildBeam, eraseAt, nearestPoint, placeBall, placeBomb, placeWheel,
} from './world.js';

export function createController(world, canvas, hooks) {
  const ctl = {
    tool: 'wood',
    drag: null, // {x1, y1, x2, y2} while a beam drag is in progress
    hover: null, // {x, y} snapped cursor, for the ghost preview
    pointerDown: false,
  };

  function toWorld(event) {
    const rect = canvas.getBoundingClientRect();
    const x = ((event.clientX - rect.left) / rect.width) * canvas.width;
    const y = ((event.clientY - rect.top) / rect.height) * canvas.height;
    return { x, y };
  }

  function snapSpot(p) {
    const near = nearestPoint(world, p.x, p.y);
    if (near !== null) {
      const pt = world.phys.points[near];
      return { x: pt.x, y: pt.y };
    }
    return {
      x: Math.round(p.x / GRID) * GRID,
      y: Math.round(p.y / GRID) * GRID,
    };
  }

  function applyToolAt(p, dragging) {
    if (world.mode === 'play' && ctl.tool !== 'erase') return;
    if (ctl.tool === 'wood' || ctl.tool === 'steel') {
      if (!dragging) return;
      if (!ctl.drag) ctl.drag = { x1: p.x, y1: p.y, x2: p.x, y2: p.y };
      ctl.drag.x2 = p.x;
      ctl.drag.y2 = p.y;
      return;
    }
    if (ctl.tool === 'wheel') placeWheel(world, p.x, p.y);
    else if (ctl.tool === 'ball') placeBall(world, p.x, p.y);
    else if (ctl.tool === 'bomb') placeBomb(world, p.x, p.y);
    else if (ctl.tool === 'erase') eraseAt(world, p.x, p.y, ERASE_RADIUS);
    hooks.onEdit();
  }

  canvas.addEventListener('pointerdown', (event) => {
    event.preventDefault();
    canvas.setPointerCapture(event.pointerId);
    ctl.pointerDown = true;
    const p = snapSpot(toWorld(event));
    ctl.hover = p;
    if (ctl.tool === 'wood' || ctl.tool === 'steel') {
      ctl.drag = { x1: p.x, y1: p.y, x2: p.x, y2: p.y };
    } else {
      applyToolAt(p, false);
    }
  });

  canvas.addEventListener('pointermove', (event) => {
    const p = snapSpot(toWorld(event));
    ctl.hover = p;
    if (!ctl.pointerDown) return;
    if (ctl.tool === 'wood' || ctl.tool === 'steel') {
      if (ctl.drag) {
        ctl.drag.x2 = p.x;
        ctl.drag.y2 = p.y;
      }
    } else if (ctl.tool === 'erase') {
      eraseAt(world, p.x, p.y, ERASE_RADIUS);
      hooks.onEdit();
    }
  });

  canvas.addEventListener('pointerup', (event) => {
    ctl.pointerDown = false;
    if (ctl.drag) {
      const d = ctl.drag;
      ctl.drag = null;
      if (buildBeam(world, d.x1, d.y1, d.x2, d.y2, ctl.tool)) {
        hooks.onEdit();
        hooks.sfx('place');
      }
    }
    void event;
  });

  canvas.addEventListener('pointerleave', () => {
    ctl.hover = null;
    ctl.pointerDown = false;
    ctl.drag = null;
  });

  window.addEventListener('keydown', (event) => {
    if (event.repeat) return;
    const tool = TOOL_LIST.find((t) => t.key === event.key);
    if (tool) {
      ctl.tool = tool.id;
      hooks.onTool(tool.id);
      return;
    }
    if (event.code === 'Space') {
      event.preventDefault();
      hooks.togglePlay();
    } else if (event.key === 'r' || event.key === 'R') {
      hooks.reset();
    } else if (event.key === 'g' || event.key === 'G') {
      hooks.toggleGravity();
    } else if (event.key === 'w' || event.key === 'W') {
      hooks.toggleWind();
    } else if (event.key === 'm' || event.key === 'M') {
      hooks.toggleSound();
    } else if (event.key === 'c' || event.key === 'C') {
      hooks.nextChallenge();
    }
  });

  return ctl;
}

export function setTool(ctl, id) {
  if (TOOL_LIST.some((t) => t.id === id)) ctl.tool = id;
}
