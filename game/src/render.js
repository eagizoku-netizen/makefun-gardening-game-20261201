// Drawing only: the garden's state and the current screen in, pixels out. The 1280x720
// playfield is scaled to fit the window and centred, the margin filled with the backdrop
// colour. Flat shapes and canvas text for the HUD, the season calendar, the seed shop and
// the harvest basket. Text that holds a number is rebuilt only when the number changes.
import {
  CROPS, CROP_BY_ID, DAYS_PER_SEASON, FIELD, FONT, GRID, PALETTE, PANEL,
  SEASONS, TOTAL_DAYS, WIN_COINS,
} from './config.js';
import { isMature as gardenIsMature, seasonOfDay, sellPriceOf } from './garden.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_SUMMARY = 'summary';
export const SCREEN_OVER = 'over';

const HUD_H = 64;
const GARDEN_BG = { x: 12, y: 80, w: 824, h: 508 };
const BOTTOM_BAR = { y: 600, h: 108 };
const END_DAY_BTN = { x: 1090, y: 616, w: 166, h: 52 };
const SELL_BTN = { x: 864, y: 540, w: 380, h: 36 };

function cachedLabel(prefix) {
  let value = -1;
  let text = '';
  return function label(next) {
    if (next !== value) {
      value = next;
      text = prefix + next;
    }
    return text;
  };
}

/** The rectangle of one bed, by index (row-major, 4 across). */
export function plotRect(index) {
  const col = index % GRID.cols;
  const row = Math.floor(index / GRID.cols);
  return {
    x: GRID.x + col * (GRID.plotWidth + GRID.gapX),
    y: GRID.y + row * (GRID.plotHeight + GRID.gapY),
    w: GRID.plotWidth,
    h: GRID.plotHeight,
  };
}

function inside(rect, x, y) {
  return x >= rect.x && x < rect.x + rect.w && y >= rect.y && y < rect.y + rect.h;
}

/** Which bed a logical point is over, or -1. */
export function hitPlot(x, y) {
  for (let index = 0; index < GRID.cols * GRID.rows; index += 1) {
    if (inside(plotRect(index), x, y)) return index;
  }
  return -1;
}

/** The seed-shop row of a crop, for click hit-testing. */
export function seedRowRect(cropIndex) {
  return { x: PANEL.x + 12, y: 232 + cropIndex * 30, w: PANEL.width - 24, h: 28 };
}

export function hitSeedRow(x, y) {
  for (let index = 0; index < CROPS.length; index += 1) {
    if (inside(seedRowRect(index), x, y)) return index;
  }
  return -1;
}

export function hitEndDay(x, y) {
  return inside(END_DAY_BTN, x, y);
}

export function hitSell(x, y) {
  return inside(SELL_BTN, x, y);
}

function lerpColor(a, b, t) {
  const pa = [1, 3, 5].map((i) => parseInt(a.slice(i, i + 2), 16));
  const pb = [1, 3, 5].map((i) => parseInt(b.slice(i, i + 2), 16));
  return `rgb(${pa.map((v, i) => Math.round(v + (pb[i] - v) * t)).join(',')})`;
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const coinsLabel = cachedLabel('Coins ');
  const dayLabel = cachedLabel('Day ');
  const bestLabel = cachedLabel('Best ');
  const finalLabel = cachedLabel('Coins ');

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  /** Client pixels to logical field coordinates. */
  function toLogical(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: (clientX - rect.left - view.x / (window.devicePixelRatio || 1)) / (view.scale / (window.devicePixelRatio || 1)),
      y: (clientY - rect.top - view.y / (window.devicePixelRatio || 1)) / (view.scale / (window.devicePixelRatio || 1)),
    };
  }

  const fonts = new Map();
  function text(value, x, y, size, color, align, bold) {
    const key = `${size}${bold ? 'b' : ''}`;
    if (!fonts.has(key)) fonts.set(key, `${bold ? '700 ' : ''}${size}px ${FONT}`);
    context.font = fonts.get(key);
    context.fillStyle = color;
    context.textAlign = align;
    context.textBaseline = 'alphabetic';
    context.fillText(value, x, y);
  }

  function roundRect(x, y, w, h, r) {
    context.beginPath();
    context.moveTo(x + r, y);
    context.arcTo(x + w, y, x + w, y + h, r);
    context.arcTo(x + w, y + h, x, y + h, r);
    context.arcTo(x, y + h, x, y, r);
    context.arcTo(x, y, x + w, y, r);
    context.closePath();
  }

  function ellipse(cx, cy, rx, ry, color) {
    context.fillStyle = color;
    context.beginPath();
    context.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    context.fill();
  }

  function circle(cx, cy, r, color) {
    context.fillStyle = color;
    context.beginPath();
    context.arc(cx, cy, r, 0, Math.PI * 2);
    context.fill();
  }

  /** A small four-point star, drawn with paths so it never depends on a font glyph. */
  function star(cx, cy, r, color) {
    context.fillStyle = color;
    context.beginPath();
    for (let i = 0; i < 8; i += 1) {
      const angle = (i * Math.PI) / 4 - Math.PI / 2;
      const rad = i % 2 === 0 ? r : r * 0.35;
      const px = cx + Math.cos(angle) * rad;
      const py = cy + Math.sin(angle) * rad;
      if (i === 0) context.moveTo(px, py);
      else context.lineTo(px, py);
    }
    context.closePath();
    context.fill();
  }

  function drawCrop(crop, growth, cx, baseY, mature) {
    const stage = mature ? 3 : growth === 0 ? 0 : growth < crop.days / 2 ? 1 : 2;
    if (stage === 0) {
      // Seeds in the soil: three small dots and a little mound.
      ellipse(cx, baseY - 4, 26, 7, '#8a6a3f');
      circle(cx - 12, baseY - 6, 3, '#5b3d1e');
      circle(cx, baseY - 8, 3, '#5b3d1e');
      circle(cx + 12, baseY - 6, 3, '#5b3d1e');
      return;
    }
    // Stem and leaves, bigger with each stage.
    const s = stage === 1 ? 0.55 : stage === 2 ? 0.85 : 1.15;
    context.strokeStyle = crop.leaf;
    context.lineWidth = 4 * s;
    context.beginPath();
    context.moveTo(cx, baseY);
    context.lineTo(cx, baseY - 46 * s);
    context.stroke();
    ellipse(cx - 16 * s, baseY - 30 * s, 15 * s, 8 * s, crop.leaf);
    ellipse(cx + 16 * s, baseY - 34 * s, 15 * s, 8 * s, crop.leaf);
    ellipse(cx, baseY - 48 * s, 12 * s, 9 * s, crop.leaf);
    if (stage === 2) {
      circle(cx - 10 * s, baseY - 42 * s, 5 * s, crop.color);
      circle(cx + 11 * s, baseY - 38 * s, 5 * s, crop.color);
    }
    if (mature) {
      if (crop.id === 'radish') {
        circle(cx, baseY - 12, 15, crop.color);
        circle(cx - 4, baseY - 15, 4, '#ffffff');
      } else if (crop.id === 'lettuce' || crop.id === 'kale') {
        circle(cx - 12, baseY - 18, 14, crop.color);
        circle(cx + 12, baseY - 18, 14, crop.color);
        circle(cx, baseY - 28, 16, crop.color);
      } else if (crop.id === 'pumpkin') {
        ellipse(cx, baseY - 16, 24, 18, crop.color);
        context.strokeStyle = '#c96a1e';
        context.lineWidth = 2;
        context.beginPath();
        context.moveTo(cx, baseY - 32);
        context.lineTo(cx, baseY - 2);
        context.stroke();
      } else if (crop.id === 'corn') {
        ellipse(cx, baseY - 34, 9, 22, crop.color);
        context.strokeStyle = '#d9a92c';
        context.lineWidth = 2;
        context.beginPath();
        context.moveTo(cx, baseY - 54);
        context.lineTo(cx, baseY - 14);
        context.stroke();
      } else {
        circle(cx - 14, baseY - 40, 10, crop.color);
        circle(cx + 14, baseY - 34, 10, crop.color);
        circle(cx, baseY - 48, 11, crop.color);
      }
      // A gold sparkle so a ripe crop reads at a glance.
      star(cx + 30, baseY - 52, 11, PALETTE.coin);
    }
  }

  function drawGardener(state, dt) {
    const plot = plotRect(state.cursor);
    const x = plot.x + 18;
    const feetY = plot.y + plot.h - 6;
    const watering = state.watering;
    // Body: green overalls, straw hat, face.
    context.fillStyle = '#3f6db3';
    context.fillRect(x - 13, feetY - 34, 26, 34);
    circle(x, feetY - 44, 11, '#f2c9a0');
    context.fillStyle = '#f2c94c';
    context.beginPath();
    context.arc(x, feetY - 50, 14, Math.PI, 0);
    context.fill();
    context.fillRect(x - 16, feetY - 52, 32, 4);
    // Arm and the watering can in hand, tilted toward the bed when watering.
    const tilt = watering ? -0.5 : -0.15;
    const canX = x + 24;
    const canY = feetY - 30;
    context.save();
    context.translate(canX, canY);
    context.rotate(tilt);
    context.fillStyle = '#2f9be8';
    context.fillRect(-17, -12, 34, 24);
    context.fillStyle = '#1f7cc4';
    context.fillRect(13, -5, 20, 6);
    context.fillStyle = '#185f96';
    context.fillRect(-17, -17, 7, 5);
    context.restore();
    // Water droplets arcing from the spout onto the bed while watering.
    if (watering) {
      const target = plotRect(watering.plot);
      const tx = target.x + target.w / 2;
      const ty = target.y + target.h / 2;
      const t = watering.t;
      for (let i = 0; i < 6; i += 1) {
        const p = ((t * 1.4 + i / 6) % 1);
        const dx = canX + 33 + (tx - canX - 33) * p;
        const dy = canY + (ty - canY) * p * p + 18 * p * (1 - p) * -1;
        circle(dx, dy, 4, '#7cc4f0');
      }
      watering.t = t + dt;
      if (watering.t > 0.9) state.watering = null;
    }
  }

  function drawPlot(state, index) {
    const rect = plotRect(index);
    const plot = state.plots[index];
    const wet = plot.moisture / 100;
    roundRect(rect.x, rect.y, rect.w, rect.h, 10);
    context.fillStyle = lerpColor(PALETTE.soilDry, PALETTE.soilWet, wet);
    context.fill();
    context.strokeStyle = PALETTE.soilLine;
    context.lineWidth = 2;
    context.stroke();
    // Furrow lines.
    context.strokeStyle = 'rgba(0,0,0,0.12)';
    context.lineWidth = 3;
    for (let line = 1; line <= 2; line += 1) {
      const y = rect.y + (rect.h * line) / 3;
      context.beginPath();
      context.moveTo(rect.x + 10, y);
      context.lineTo(rect.x + rect.w - 10, y);
      context.stroke();
    }
    const cx = rect.x + rect.w / 2;
    const baseY = rect.y + rect.h - 34;
    if (plot.crop !== null) {
      const crop = CROP_BY_ID[plot.crop];
      const mature = gardenIsMature(plot);
      drawCrop(crop, plot.growth, cx, baseY, mature);
      // Growth pips: filled dots show progress toward ripe.
      for (let pip = 0; pip < crop.days; pip += 1) {
        circle(rect.x + 16 + pip * 14, rect.y + 14, 4.5, pip < plot.growth ? '#ffffff' : 'rgba(255,255,255,0.35)');
      }
      if (mature) {
        roundRect(rect.x + rect.w - 74, rect.y + 8, 62, 22, 11);
        context.fillStyle = PALETTE.coin;
        context.fill();
        text('READY', rect.x + rect.w - 43, rect.y + 24, 13, '#5b3d1e', 'center', true);
      }
    }
    // Moisture bar along the bed's bottom edge.
    context.fillStyle = 'rgba(0,0,0,0.25)';
    context.fillRect(rect.x + 10, rect.y + rect.h - 16, rect.w - 20, 7);
    if (wet > 0) {
      context.fillStyle = PALETTE.water;
      context.fillRect(rect.x + 10, rect.y + rect.h - 16, (rect.w - 20) * wet, 7);
    }
    if (state.cursor === index) {
      roundRect(rect.x - 3, rect.y - 3, rect.w + 6, rect.h + 6, 12);
      context.strokeStyle = PALETTE.highlight;
      context.lineWidth = 4;
      context.stroke();
    }
    if (state.sparkle && state.sparkle.plot === index) {
      const s = state.sparkle;
      s.t += 1 / 60;
      context.globalAlpha = Math.max(0, 1 - s.t);
      star(cx, rect.y + 60, 15 + s.t * 5, '#ffffff');
      context.globalAlpha = 1;
      if (s.t > 0.8) state.sparkle = null;
    }
  }

  function drawHud(state, best) {
    context.fillStyle = PALETTE.hud;
    context.fillRect(0, 0, FIELD.width, HUD_H);
    // A small sprout mark before the title, drawn with paths.
    context.strokeStyle = '#7ec850';
    context.lineWidth = 3;
    context.beginPath();
    context.moveTo(34, 48);
    context.lineTo(34, 30);
    context.stroke();
    ellipse(26, 26, 9, 5, '#7ec850');
    ellipse(42, 26, 9, 5, '#7ec850');
    text('Sprout Seasons', 56, 42, 30, PALETTE.text, 'left', true);
    circle(392, 32, 13, PALETTE.coin);
    text('C', 392, 38, 16, '#7a5b00', 'center', true);
    text(coinsLabel(state.coins), 412, 42, 28, PALETTE.coin, 'left', true);
    const season = seasonOfDay(state.day);
    text(dayLabel(state.day), 620, 42, 26, PALETTE.text, 'left');
    text(`/ ${TOTAL_DAYS}`, 700, 42, 22, PALETTE.muted, 'left');
    circle(830, 32, 11, season.color);
    text(season.name, 850, 42, 26, season.color, 'left', true);
    text(`Goal ${WIN_COINS}`, 1000, 42, 22, PALETTE.muted, 'left');
    text(bestLabel(best), 1256, 42, 22, PALETTE.muted, 'right');
  }

  function drawCalendar(state) {
    text('Season Calendar', PANEL.x + 12, 100, 20, PALETTE.darkText, 'left', true);
    const season = seasonOfDay(state.day);
    const dayInSeason = (state.day - 1) % DAYS_PER_SEASON;
    for (let s = 0; s < SEASONS.length; s += 1) {
      const chip = { x: PANEL.x + 12 + s * 97, y: 110, w: 91, h: 46 };
      const current = SEASONS[s].id === season.id;
      roundRect(chip.x, chip.y, chip.w, chip.h, 8);
      context.fillStyle = current ? SEASONS[s].color : SEASONS[s].light;
      context.fill();
      context.strokeStyle = current ? '#2c3a24' : SEASONS[s].color;
      context.lineWidth = current ? 3 : 1.5;
      context.stroke();
      text(SEASONS[s].name, chip.x + chip.w / 2, chip.y + 20, 15, current ? '#ffffff' : PALETTE.darkText, 'center', true);
      // Ten day dots under each season's name.
      for (let d = 0; d < DAYS_PER_SEASON; d += 1) {
        const dotX = chip.x + 10 + d * 8;
        const done = current ? d < dayInSeason : false;
        const today = current && d === dayInSeason;
        circle(dotX, chip.y + 36, today ? 4.5 : 3.5, today ? PALETTE.coin : done ? '#ffffff' : 'rgba(44,58,36,0.35)');
      }
    }
    const seasonCrops = CROPS.filter((c) => c.season === season.id).map((c) => c.name).join(' + ');
    text(`${season.name} bonus: ${seasonCrops}`, PANEL.x + 12, 180, 14, PALETTE.muted, 'left');
    text('grow faster in season, sell for 50% more', PANEL.x + 12, 198, 14, PALETTE.muted, 'left');
  }

  function drawSeedShop(state) {
    text('Seeds — click a row to buy 1', PANEL.x + 12, 222, 20, PALETTE.darkText, 'left', true);
    for (let i = 0; i < CROPS.length; i += 1) {
      const crop = CROPS[i];
      const rect = seedRowRect(i);
      const selected = state.tool === crop.id;
      roundRect(rect.x, rect.y, rect.w, rect.h, 7);
      context.fillStyle = selected ? '#ffe9a8' : i % 2 === 0 ? '#ffffff' : '#f1ecd9';
      context.fill();
      if (selected) {
        context.strokeStyle = PALETTE.highlight;
        context.lineWidth = 2.5;
        context.stroke();
      }
      circle(rect.x + 14, rect.y + 14, 8, crop.color);
      text(crop.name, rect.x + 30, rect.y + 20, 16, PALETTE.darkText, 'left', true);
      text(`${crop.days}d`, rect.x + 118, rect.y + 20, 14, PALETTE.muted, 'left');
      text(crop.season, rect.x + 158, rect.y + 20, 14, SEASONS.find((s) => s.id === crop.season).color, 'left', true);
      text(`${crop.seedCost}c`, rect.x + 232, rect.y + 20, 14, PALETTE.darkText, 'left');
      text(`x${state.seeds[crop.id]}`, rect.x + 288, rect.y + 20, 16, PALETTE.darkText, 'left', true);
      text(`sell ${sellPriceOf(crop, state.day)}c`, rect.x + 330, rect.y + 20, 13, PALETTE.muted, 'left');
    }
    text('Keys 1-6 pick a seed · W watering can · H harvest', PANEL.x + 12, 428, 13, PALETTE.muted, 'left');
  }

  function drawHarvest(state) {
    text('Harvest Basket', PANEL.x + 12, 460, 20, PALETTE.darkText, 'left', true);
    let totalValue = 0;
    for (let i = 0; i < CROPS.length; i += 1) {
      const crop = CROPS[i];
      const col = i % 3;
      const row = Math.floor(i / 3);
      const x = PANEL.x + 12 + col * 128;
      const y = 470 + row * 30;
      circle(x + 8, y + 10, 7, crop.color);
      text(`${crop.name} x${state.harvest[crop.id]}`, x + 20, y + 15, 14, PALETTE.darkText, 'left');
      totalValue += state.harvest[crop.id] * sellPriceOf(crop, state.day);
    }
    text(`Basket value: ${totalValue} coins`, PANEL.x + 12, 536, 16, PALETTE.darkText, 'left', true);
    roundRect(SELL_BTN.x, SELL_BTN.y, SELL_BTN.w, SELL_BTN.h, 8);
    context.fillStyle = PALETTE.button;
    context.fill();
    text('Sell All  (Y)', SELL_BTN.x + SELL_BTN.w / 2, SELL_BTN.y + 25, 18, PALETTE.buttonText, 'center', true);
  }

  function drawPanel(state) {
    roundRect(PANEL.x, PANEL.y, PANEL.width, PANEL.height, 12);
    context.fillStyle = PALETTE.panel;
    context.fill();
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 2;
    context.stroke();
    drawCalendar(state);
    drawSeedShop(state);
    drawHarvest(state);
  }

  function drawBottomBar(state) {
    roundRect(END_DAY_BTN.x, END_DAY_BTN.y, END_DAY_BTN.w, END_DAY_BTN.h, 10);
    context.fillStyle = PALETTE.button;
    context.fill();
    text('End Day  (N)', END_DAY_BTN.x + END_DAY_BTN.w / 2, END_DAY_BTN.y + 34, 20, PALETTE.buttonText, 'center', true);
    text(state.message, 24, 640, 19, PALETTE.text, 'left');
    const toolName = state.tool === 'can' ? 'Watering can' : state.tool === 'harvest' ? 'Harvest' : `${CROP_BY_ID[state.tool].name} seed`;
    text(`Tool: ${toolName}  ·  Click a bed to use it  ·  Arrows move the gardener  ·  Space uses the tool  ·  P pauses`, 24, 676, 15, PALETTE.muted, 'left');
  }

  function drawGarden(state, dt) {
    const season = seasonOfDay(state.day);
    roundRect(GARDEN_BG.x, GARDEN_BG.y, GARDEN_BG.w, GARDEN_BG.h, 14);
    context.fillStyle = lerpColor('#9ccb7f', season.light, 0.35);
    context.fill();
    context.strokeStyle = '#7aa85f';
    context.lineWidth = 2;
    context.stroke();
    for (let index = 0; index < GRID.cols * GRID.rows; index += 1) drawPlot(state, index);
    drawGardener(state, dt);
  }

  function drawPanelBox(title, lines, prompt, best) {
    const width = 640;
    const height = 150 + lines.length * 32 + (best !== undefined ? 34 : 0);
    const x = (FIELD.width - width) / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = 'rgba(20, 30, 20, 0.55)';
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    roundRect(x, y, width, height, 16);
    context.fillStyle = PALETTE.panel;
    context.fill();
    text(title, FIELD.width / 2, y + 62, 44, PALETTE.darkText, 'center', true);
    for (let index = 0; index < lines.length; index += 1) {
      text(lines[index], FIELD.width / 2, y + 112 + index * 32, 20, '#4c5a40', 'center');
    }
    if (best !== undefined) text(bestLabel(best), FIELD.width / 2, y + 112 + lines.length * 32, 20, PALETTE.muted, 'center');
    text(prompt, FIELD.width / 2, y + height - 30, 22, '#4c8a3f', 'center', true);
  }

  const TITLE_LINES = [
    'Sow seeds, water the beds, watch crops grow, harvest and sell.',
    'Moist soil carries over from day to day — water once, grow for days.',
    'Each season favours its own crops: plant in season for faster growth',
    'and 50% better prices. Reach 500 coins in 40 days to win.',
    '',
  ];

  /** Paint one frame: the garden, then the HUD, panel and bottom bar, or a panel screen. */
  function draw(state, screen, best, dt) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    drawGarden(state, dt);
    drawPanel(state);
    drawHud(state, best);
    drawBottomBar(state);
    if (screen === SCREEN_TITLE) {
      drawPanelBox('Sprout Seasons', TITLE_LINES, 'Press Space or click to start', best);
    } else if (screen === SCREEN_PAUSED) {
      drawPanelBox('Paused', ['The garden will wait for you.'], 'Press P to resume');
    } else if (screen === SCREEN_SUMMARY && state.summary) {
      const s = state.summary;
      drawPanelBox(`Day ${s.day} done — ${s.season}`, [
        `${s.grown} crop${s.grown === 1 ? '' : 's'} grew today, ${s.matured} became ripe.`,
        s.rained ? 'Rain fell and watered every bed.' : 'No rain — check the soil before it dries.',
        `Coins: ${s.coins}  ·  Goal: ${WIN_COINS} by day ${TOTAL_DAYS}.`,
      ], 'Press Space for the next day');
    } else if (screen === SCREEN_OVER) {
      const lines = state.won
        ? [`You finished with ${state.coins} coins — the garden paid off!`, `Total earned from selling: ${state.earned} coins.`]
        : [`You finished with ${state.coins} coins — short of ${WIN_COINS}.`, `Total earned from selling: ${state.earned} coins.`];
      drawPanelBox(state.won ? 'Harvest Complete!' : 'Season Over', lines, 'Press Space or click to play again', best);
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw, toLogical };
}
