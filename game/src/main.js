// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s
// steps for its animations, and the renderer paints what is there. The game moves between
// five screens: title, play, paused, day summary and game over.
//
// ?seed=N fixes the rain pattern. ?shot=cover|planting|harvest|autumn (with &seed=N)
// stages that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
import { BEST_KEY, CROPS, GRID, STEP } from './config.js';
import { createRandom } from './random.js';
import { createGarden, TOOL_CAN, TOOL_HARVEST } from './garden.js';
import {
  ACTION_CONFIRM, ACTION_END_DAY, ACTION_PAUSE, ACTION_SELL, createInput,
} from './input.js';
import {
  createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_SUMMARY,
  SCREEN_TITLE, hitEndDay, hitPlot, hitSeedRow, hitSell,
} from './render.js';
import { createAudio } from './audio.js';
import { stageShot } from './shots.js';

const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const garden = createGarden(createRandom(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best total then lasts this visit only.
  }
}

/** A demo garden behind the title screen, so it shows a garden, not bare soil. */
function stageTitleGarden() {
  garden.reset();
  garden.plant(0, 'tomato');
  garden.water(0);
  garden.plant(1, 'corn');
  garden.water(1);
  garden.plant(2, 'radish');
  garden.water(2);
  garden.plant(5, 'pumpkin');
  garden.water(5);
  garden.plant(6, 'lettuce');
  garden.water(6);
  garden.plant(9, 'kale');
  garden.water(9);
  for (let day = 0; day < 3; day += 1) garden.endDay();
  garden.state.day = 1;
  garden.state.summary = null;
  garden.state.message = 'Sow, water, grow, harvest — reach 500 coins in 40 days.';
  garden.state.cursor = 1;
  garden.state.tool = TOOL_CAN;
  garden.water(1);
}

function runShot(name) {
  const scene = stageShot(name, garden);
  let painted = 0;
  function paint() {
    renderer.draw(garden.state, scene.screen, scene.best, STEP);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let moveCooldown = 0;
  let last = performance.now();

  stageTitleGarden();

  // Screen readers (and anyone watching the page's text) hear the screen changes.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    garden.reset();
    accumulator = 0;
    screen = SCREEN_PLAY;
    announce('Playing. Sow seeds, water the beds, harvest and sell.');
  }

  function endDay() {
    garden.endDay();
    audio.day();
    if (garden.state.over) {
      screen = SCREEN_OVER;
      if (garden.state.coins > best) {
        best = garden.state.coins;
        saveBest(best);
      }
      announce(garden.state.message);
    } else {
      screen = SCREEN_SUMMARY;
      announce(`Day ${garden.state.summary.day} done. ${garden.state.summary.grown} crops grew.`);
    }
  }

  /** Move the cursor by one bed, wrapping at the grid's edges. */
  function moveCursor(dx, dy) {
    const cols = GRID.cols;
    const rows = GRID.rows;
    let col = garden.state.cursor % cols;
    let row = Math.floor(garden.state.cursor / cols);
    col = (col + dx + cols) % cols;
    row = (row + dy + rows) % rows;
    garden.state.cursor = row * cols + col;
  }

  /** Apply the selected tool to the bed under the cursor. */
  function useTool() {
    const plot = garden.state.cursor;
    const before = garden.state.plots[plot].crop;
    const tool = garden.state.tool;
    const ok = garden.applyTool(plot);
    if (!ok) {
      audio.error();
      return;
    }
    if (tool === TOOL_CAN) audio.water();
    else if (tool === TOOL_HARVEST) audio.harvest();
    else if (before === null) audio.plant();
  }

  function selectTool(key) {
    if (key === 'can') garden.state.tool = TOOL_CAN;
    else if (key === 'harvest') garden.state.tool = TOOL_HARVEST;
    else if (typeof key === 'number' && key >= 1 && key <= CROPS.length) {
      garden.state.tool = CROPS[key - 1].id;
    }
  }

  function handleClicks() {
    for (const click of input.takeClicks()) {
      audio.unlock();
      const point = renderer.toLogical(click.x, click.y);
      if (screen === SCREEN_TITLE || screen === SCREEN_OVER) {
        startGame();
        return;
      }
      if (screen === SCREEN_SUMMARY) {
        screen = SCREEN_PLAY;
        return;
      }
      if (screen !== SCREEN_PLAY) return;
      if (hitEndDay(point.x, point.y)) {
        endDay();
        return;
      }
      if (hitSell(point.x, point.y)) {
        if (garden.sellAll() > 0) audio.coin();
        return;
      }
      const seedRow = hitSeedRow(point.x, point.y);
      if (seedRow !== -1) {
        const crop = CROPS[seedRow];
        if (garden.buySeed(crop.id)) audio.coin();
        else audio.error();
        return;
      }
      const plot = hitPlot(point.x, point.y);
      if (plot !== -1) {
        garden.state.cursor = plot;
        useTool();
      }
    }
  }

  function handleActions() {
    const actions = input.takeActions();
    const toolKey = input.takeToolKey();
    if (toolKey !== null && screen === SCREEN_PLAY) selectTool(toolKey);
    if (actions & ACTION_CONFIRM) {
      audio.unlock();
      if (screen === SCREEN_TITLE || screen === SCREEN_OVER) startGame();
      else if (screen === SCREEN_SUMMARY) screen = SCREEN_PLAY;
      else if (screen === SCREEN_PLAY) useTool();
      else if (screen === SCREEN_PAUSED) screen = SCREEN_PLAY;
    }
    if (actions & ACTION_PAUSE) {
      if (screen === SCREEN_PLAY) {
        screen = SCREEN_PAUSED;
        announce('Paused.');
      } else if (screen === SCREEN_PAUSED) screen = SCREEN_PLAY;
    }
    if (actions & ACTION_END_DAY && screen === SCREEN_PLAY) endDay();
    if (actions & ACTION_SELL && screen === SCREEN_PLAY) {
      if (garden.sellAll() > 0) audio.coin();
    }
  }

  function step(dt) {
    // Held arrow keys move the cursor at most once every 0.18 s, so it stays calm.
    moveCooldown -= dt;
    const direction = input.direction();
    if (moveCooldown <= 0 && (direction.x !== 0 || direction.y !== 0)) {
      if (direction.x !== 0) moveCursor(direction.x, 0);
      else moveCursor(0, direction.y);
      moveCooldown = 0.18;
    }
    const pointer = input.pointer;
    if (pointer.inside) {
      const point = renderer.toLogical(pointer.x, pointer.y);
      const plot = hitPlot(point.x, point.y);
      if (plot !== -1) garden.state.cursor = plot;
    }
    // Animations (watering, sparkles) advance with the frame's dt.
    void dt;
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleClicks();
    handleActions();
    if (screen === SCREEN_PLAY) {
      while (accumulator >= STEP) {
        step(STEP);
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(garden.state, screen, best, STEP);
  }

  // Leaving the tab pauses a running game rather than letting a day sit unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Sprout Seasons. Press Space or click to start.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
