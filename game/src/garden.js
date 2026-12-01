// The garden's rules and state, with no drawing and no browser in it: twelve beds, the
// crops in them, soil moisture that carries over from day to day, the four seasons, the
// seed and harvest inventories, and the coins. Actions are the same ones a player makes
// (plant, water, harvest, buy seed, sell, end the day), so a screenshot scene is a real
// game played forward by those actions.
import {
  CROPS, CROP_BY_ID, DAYS_PER_SEASON, GRID, MOISTURE_LOSS_PER_DAY, RAIN_AMOUNT,
  RAIN_CHANCE, SEASONS, START_COINS, START_SEEDS, TOTAL_DAYS, WATER_AMOUNT, WIN_COINS,
} from './config.js';

export const TOOL_CAN = 'can';
export const TOOL_HARVEST = 'harvest';

export function seasonOfDay(day) {
  return SEASONS[Math.floor((day - 1) / DAYS_PER_SEASON) % SEASONS.length];
}

export function seasonBonus(crop, day) {
  return crop.season === seasonOfDay(day).id;
}

export function sellPriceOf(crop, day) {
  return seasonBonus(crop, day) ? Math.round(crop.sellPrice * 1.5) : crop.sellPrice;
}

function emptyPlot() {
  return { crop: null, growth: 0, moisture: 0 };
}

/** A plot's crop is ripe when its growth points reach the crop's days to mature. */
export function isMature(plot) {
  return plot.crop !== null && plot.growth >= CROP_BY_ID[plot.crop].days;
}

export function createGarden(random) {
  const plots = [];
  for (let index = 0; index < GRID.cols * GRID.rows; index += 1) plots.push(emptyPlot());
  const state = {
    day: 1,
    coins: START_COINS,
    earned: 0,
    seeds: {},
    harvest: {},
    plots,
    tool: TOOL_CAN,
    cursor: 0,
    message: 'Pick a seed (1-6) or the can (W), then click a bed.',
    summary: null,
    rained: false,
    over: false,
    won: false,
    watering: null,
    sparkle: null,
  };
  for (const crop of CROPS) {
    state.seeds[crop.id] = START_SEEDS;
    state.harvest[crop.id] = 0;
  }

  function reset() {
    state.day = 1;
    state.coins = START_COINS;
    state.earned = 0;
    for (const crop of CROPS) {
      state.seeds[crop.id] = START_SEEDS;
      state.harvest[crop.id] = 0;
    }
    for (const plot of plots) {
      plot.crop = null;
      plot.growth = 0;
      plot.moisture = 0;
    }
    state.tool = TOOL_CAN;
    state.cursor = 0;
    state.message = 'Pick a seed (1-6) or the can (W), then click a bed.';
    state.summary = null;
    state.rained = false;
    state.over = false;
    state.won = false;
    state.watering = null;
    state.sparkle = null;
  }

  /** Plant the selected seed in a bed. Returns true when it worked. */
  function plant(plotIndex, cropId) {
    const plot = plots[plotIndex];
    const crop = CROP_BY_ID[cropId];
    if (!plot || plot.crop !== null || !crop) return false;
    if (state.seeds[cropId] <= 0) {
      state.message = `No ${crop.name} seeds left — click its seed bag to buy one.`;
      return false;
    }
    state.seeds[cropId] -= 1;
    plot.crop = cropId;
    plot.growth = 0;
    state.message = `Planted ${crop.name}. Water it so it can grow.`;
    state.sparkle = { plot: plotIndex, t: 0 };
    return true;
  }

  /** Water a bed: moisture jumps to full and carries into the next days. */
  function water(plotIndex) {
    const plot = plots[plotIndex];
    if (!plot) return false;
    plot.moisture = WATER_AMOUNT;
    state.watering = { plot: plotIndex, t: 0 };
    state.message = plot.crop === null
      ? 'Soil watered and ready for seed.'
      : `Watered the ${CROP_BY_ID[plot.crop].name}.`;
    return true;
  }

  /** Pick a mature crop into the harvest basket. */
  function harvest(plotIndex) {
    const plot = plots[plotIndex];
    if (!plot || !isMature(plot)) return false;
    const crop = CROP_BY_ID[plot.crop];
    state.harvest[plot.crop] += 1;
    plot.crop = null;
    plot.growth = 0;
    state.message = `Harvested ${crop.name}! Sell it from the basket (S).`;
    state.sparkle = { plot: plotIndex, t: 0 };
    return true;
  }

  /** Buy one seed of a crop with coins. */
  function buySeed(cropId) {
    const crop = CROP_BY_ID[cropId];
    if (!crop || state.coins < crop.seedCost) {
      state.message = `Not enough coins for a ${crop ? crop.name : ''} seed.`;
      return false;
    }
    state.coins -= crop.seedCost;
    state.seeds[cropId] += 1;
    state.message = `Bought 1 ${crop.name} seed for ${crop.seedCost} coins.`;
    return true;
  }

  /** Sell everything in the harvest basket at the day's prices. */
  function sellAll() {
    let total = 0;
    let count = 0;
    for (const crop of CROPS) {
      const amount = state.harvest[crop.id];
      if (amount === 0) continue;
      total += amount * sellPriceOf(crop, state.day);
      count += amount;
      state.harvest[crop.id] = 0;
    }
    if (count === 0) {
      state.message = 'The basket is empty — harvest a ripe crop first.';
      return 0;
    }
    state.coins += total;
    state.earned += total;
    state.message = `Sold ${count} crop${count === 1 ? '' : 's'} for ${total} coins.`;
    return total;
  }

  /** Apply the selected tool to a bed, the way a click does. */
  function applyTool(plotIndex) {
    if (state.tool === TOOL_CAN) return water(plotIndex);
    if (state.tool === TOOL_HARVEST) return harvest(plotIndex);
    return plant(plotIndex, state.tool);
  }

  /** End the day: watered crops grow (in-season crops grow a step faster), soil dries
   * a little, and it sometimes rains. Returns the day's summary. */
  function endDay() {
    if (state.over) return state.summary;
    let grown = 0;
    let matured = 0;
    const rained = random() < RAIN_CHANCE;
    state.rained = rained;
    for (const plot of plots) {
      if (rained) plot.moisture = Math.min(WATER_AMOUNT, plot.moisture + RAIN_AMOUNT);
      if (plot.crop === null) {
        plot.moisture = Math.max(0, plot.moisture - MOISTURE_LOSS_PER_DAY);
        continue;
      }
      const crop = CROP_BY_ID[plot.crop];
      const wasMature = isMature(plot);
      if (plot.moisture > 0) {
        plot.growth += seasonBonus(crop, state.day) ? 2 : 1;
        grown += 1;
      }
      if (!wasMature && isMature(plot)) matured += 1;
      plot.moisture = Math.max(0, plot.moisture - MOISTURE_LOSS_PER_DAY);
    }
    const summary = {
      day: state.day,
      season: seasonOfDay(state.day).name,
      grown,
      matured,
      rained,
      coins: state.coins,
    };
    state.summary = summary;
    state.day += 1;
    if (state.day > TOTAL_DAYS) {
      state.over = true;
      state.won = state.coins >= WIN_COINS;
      state.message = state.won
        ? `Harvest complete! ${state.coins} coins — the garden paid off.`
        : `Harvest complete! ${state.coins} coins — short of ${WIN_COINS}. Try again!`;
    } else {
      state.message = rained
        ? `Day ${state.day} — ${seasonOfDay(state.day).name}. Rain watered every bed.`
        : `Day ${state.day} — ${seasonOfDay(state.day).name}.`;
    }
    return summary;
  }

  reset();
  return { state, reset, isMature, plant, water, harvest, buySeed, sellAll, applyTool, endDay };
}
