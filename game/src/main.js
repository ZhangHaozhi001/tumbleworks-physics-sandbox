// TumbleWorks — bootstrap: canvas, toolbar, HUD, game loop, shot mode.
// Normal play runs a fixed-step loop at 60 Hz. With ?shot=<name> the game
// stages one deterministic scene, renders a single frozen frame, and stops.
import {
  CHALLENGE_LIST, GRAVITY_LOW, GRAVITY_NORMAL, STEP, TOOL_LIST, VIEW,
} from './config.js';
import { createAudio, playSfx, setMuted } from './audio.js';
import { drawWorld } from './render.js';
import { createScreens } from './screens.js';
import { SHOT_NAMES, stageShot } from './shots.js';
import { createController, setTool } from './tools.js';
import { createWorld, loadChallenge, resetWorld, stepWorld } from './world.js';

const canvas = document.getElementById('game');
canvas.width = VIEW.width;
canvas.height = VIEW.height;
const ctx = canvas.getContext('2d');

// Keep the 1280x720 canvas undistorted inside its stage: fit by the
// smaller scale and centre it, so beams stay square on any window size.
function fitCanvas() {
  const stage = document.getElementById('stage');
  const scale = Math.min(stage.clientWidth / VIEW.width, stage.clientHeight / VIEW.height);
  canvas.style.width = `${Math.floor(VIEW.width * scale)}px`;
  canvas.style.height = `${Math.floor(VIEW.height * scale)}px`;
}
window.addEventListener('resize', fitCanvas);
fitCanvas();

const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');
const seed = Number.parseInt(params.get('seed') || '7', 10) || 7;
const isShot = SHOT_NAMES.includes(shotName);

const world = createWorld(isShot ? seed : (Date.now() % 100000));
const audio = createAudio();
let gravityLow = false;
let windOn = false;
let started = false;

const screens = createScreens(document, {
  onStart() {
    started = true;
    playSfx(audio, 'click');
  },
});

// --- HUD --------------------------------------------------------------------
const hudChallenge = document.getElementById('hud-challenge');
const hudGoal = document.getElementById('hud-goal');
const hudScore = document.getElementById('hud-score');
const hudMode = document.getElementById('hud-mode');
const hudBombs = document.getElementById('hud-bombs');
const playBtn = document.getElementById('play-btn');
const resetBtn = document.getElementById('reset-btn');
const gravityBtn = document.getElementById('gravity-btn');
const windBtn = document.getElementById('wind-btn');
const soundBtn = document.getElementById('sound-btn');
const challengeSelect = document.getElementById('challenge-select');

function refreshHud() {
  hudChallenge.textContent = world.challenge.name;
  hudGoal.textContent = world.challenge.goal;
  hudScore.textContent = `Score ${world.score}`;
  hudMode.textContent = world.mode === 'play' ? '▶ PLAYING' : '✎ BUILD';
  hudMode.className = world.mode === 'play' ? 'mode-play' : 'mode-build';
  hudBombs.textContent = world.challengeId === 'castle'
    ? `Bombs left: ${Math.max(0, 3 - world.placedBombs)}`
    : '';
  playBtn.textContent = world.mode === 'play' ? '❚❚ Pause' : '▶ Play';
  gravityBtn.textContent = gravityLow ? 'Gravity: Low' : 'Gravity: Normal';
  gravityBtn.classList.toggle('on', gravityLow);
  windBtn.textContent = windOn ? 'Wind: On' : 'Wind: Off';
  windBtn.classList.toggle('on', windOn);
  soundBtn.textContent = audio.muted ? 'Sound: Off' : 'Sound: On';
  soundBtn.classList.toggle('on', !audio.muted);
}

function setChallenge(id) {
  loadChallenge(world, id);
  world.phys.gravity = gravityLow ? GRAVITY_LOW : GRAVITY_NORMAL;
  world.phys.wind = windOn ? 110 : 0;
  challengeSelect.value = id;
  screens.setHint(world.challenge.tip);
  refreshHud();
}

function togglePlay() {
  if (!started && !isShot) {
    screens.hideTitle();
    started = true;
  }
  world.mode = world.mode === 'play' ? 'build' : 'play';
  playSfx(audio, 'click');
  refreshHud();
}

// --- Toolbar ----------------------------------------------------------------
const toolbar = document.getElementById('toolbar');
for (let i = 0; i < TOOL_LIST.length; i += 1) {
  const tool = TOOL_LIST[i];
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'tool-btn';
  btn.dataset.tool = tool.id;
  btn.title = `${tool.label} (${tool.key}) — ${tool.hint}`;
  btn.innerHTML = `<span class="tool-key">${tool.key}</span><span class="tool-label">${tool.label}</span>`;
  btn.addEventListener('click', () => {
    setTool(ctl, tool.id);
    markTool(tool.id);
    screens.setHint(tool.hint);
    playSfx(audio, 'click');
  });
  toolbar.appendChild(btn);
}

function markTool(id) {
  const btns = toolbar.querySelectorAll('.tool-btn');
  for (let i = 0; i < btns.length; i += 1) {
    btns[i].classList.toggle('active', btns[i].dataset.tool === id);
  }
}

for (let i = 0; i < CHALLENGE_LIST.length; i += 1) {
  const opt = document.createElement('option');
  opt.value = CHALLENGE_LIST[i].id;
  opt.textContent = CHALLENGE_LIST[i].name;
  challengeSelect.appendChild(opt);
}
challengeSelect.addEventListener('change', () => {
  setChallenge(challengeSelect.value);
  playSfx(audio, 'click');
});

playBtn.addEventListener('click', togglePlay);
resetBtn.addEventListener('click', () => {
  resetWorld(world);
  world.phys.gravity = gravityLow ? GRAVITY_LOW : GRAVITY_NORMAL;
  world.phys.wind = windOn ? 110 : 0;
  screens.setHint(world.challenge.tip);
  playSfx(audio, 'click');
  refreshHud();
});
gravityBtn.addEventListener('click', () => {
  gravityLow = !gravityLow;
  world.phys.gravity = gravityLow ? GRAVITY_LOW : GRAVITY_NORMAL;
  playSfx(audio, 'click');
  refreshHud();
});
windBtn.addEventListener('click', () => {
  windOn = !windOn;
  world.phys.wind = windOn ? 110 : 0;
  playSfx(audio, 'click');
  refreshHud();
});
soundBtn.addEventListener('click', () => {
  setMuted(audio, !audio.muted);
  playSfx(audio, 'click');
  refreshHud();
});

// --- Input ------------------------------------------------------------------
const ctl = createController(world, canvas, {
  onEdit() {
    refreshHud();
  },
  onTool(id) {
    markTool(id);
    const tool = TOOL_LIST.find((t) => t.id === id);
    if (tool) screens.setHint(tool.hint);
  },
  togglePlay,
  reset() {
    resetBtn.click();
  },
  toggleGravity() {
    gravityBtn.click();
  },
  toggleWind() {
    windBtn.click();
  },
  toggleSound() {
    soundBtn.click();
  },
  nextChallenge() {
    const idx = CHALLENGE_LIST.findIndex((c) => c.id === world.challengeId);
    const next = CHALLENGE_LIST[(idx + 1) % CHALLENGE_LIST.length];
    setChallenge(next.id);
  },
  sfx(name) {
    playSfx(audio, name);
  },
});

markTool('wood');
screens.setHint(world.challenge.tip);
loadChallenge(world, 'free');
refreshHud();

// --- Shot mode: one deterministic scene, one frozen frame -------------------
if (isShot) {
  screens.hideTitle();
  stageShot(shotName, world, seed);
  world.phys.gravity = GRAVITY_NORMAL;
  challengeSelect.value = world.challengeId;
  screens.setHint(world.challenge.tip);
  refreshHud();
  drawWorld(ctx, world, ctl, 0);
} else {
  // --- Normal play: fixed-step loop -----------------------------------------
  let last = performance.now();
  let acc = 0;
  let wonShown = false;
  function frame(now) {
    const elapsed = Math.min(100, now - last);
    last = now;
    acc += elapsed / 1000;
    let n = 0;
    while (acc >= STEP && n < 5) {
      stepWorld(world, STEP);
      acc -= STEP;
      n += 1;
    }
    if (n === 5) acc = 0;
    // Physics events become sounds: thuds, snapping beams, explosions.
    const events = world.phys.events;
    for (let i = 0; i < events.length; i += 1) {
      const ev = events[i];
      if (ev.type === 'thud') playSfx(audio, 'thud', ev.power);
      else if (ev.type === 'break') playSfx(audio, 'creak');
      else if (ev.type === 'boom') playSfx(audio, 'boom', ev.power);
    }
    if (world.won && !wonShown) {
      wonShown = true;
      screens.showToast(world.winText, 4000);
      playSfx(audio, 'win');
    }
    if (world.message && world.messageAt === 0) {
      screens.showToast(world.message, 3200);
      world.messageAt = 1;
    }
    refreshHud();
    drawWorld(ctx, world, ctl, now / 1000);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
