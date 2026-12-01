// The screenshot scenes behind ?shot=cover|planting|harvest|autumn. Each one plays the
// real rules forward from a fresh garden for a fixed number of days, using the same
// actions a player makes (plant, water, end the day), so the frame is what a real game
// looks like and the same seed always gives the same frame. Planting is staggered across
// days, so each scene shows several growth stages at once. Every scene leaves the
// gardener holding the watering can over a bed, so all four required elements — beds at
// several growth stages, the can in hand, the seed and harvest inventories, and the
// season calendar — are on screen in every shot.
import { TOOL_CAN } from './garden.js';
import { SCREEN_PLAY } from './render.js';

/** Plant a crop and water its bed right away. */
function sow(garden, plot, cropId) {
  garden.plant(plot, cropId);
  garden.water(plot);
}

/** Water every planted bed, then end the day. */
function tendDay(garden, plots) {
  for (const plot of plots) garden.water(plot);
  garden.endDay();
}

export function stageShot(name, garden) {
  garden.reset();
  const state = garden.state;
  if (name === 'planting') {
    // Spring, day 2: fresh seeds, young sprouts, one bed being watered.
    sow(garden, 0, 'radish');
    sow(garden, 1, 'lettuce');
    sow(garden, 2, 'radish');
    sow(garden, 5, 'lettuce');
    sow(garden, 6, 'tomato');
    garden.endDay();
    garden.water(1);
    state.cursor = 1;
  } else if (name === 'harvest') {
    // Summer, day 13: ripe tomatoes and corn, one just picked, a late kale sprouting.
    sow(garden, 0, 'tomato');
    sow(garden, 1, 'corn');
    sow(garden, 2, 'tomato');
    sow(garden, 3, 'lettuce');
    for (let day = 0; day < 4; day += 1) tendDay(garden, [0, 1, 2, 3]);
    sow(garden, 4, 'radish');
    sow(garden, 5, 'corn');
    sow(garden, 8, 'lettuce');
    sow(garden, 9, 'radish');
    for (let day = 0; day < 7; day += 1) tendDay(garden, [0, 1, 2, 3, 4, 5, 8, 9]);
    sow(garden, 6, 'kale');
    tendDay(garden, [0, 1, 2, 3, 4, 5, 6, 8, 9]);
    garden.harvest(0);
    garden.water(1);
    state.cursor = 1;
  } else if (name === 'autumn') {
    // Autumn, day 23: ripe pumpkins, kale and tomatoes, a late lettuce and corn growing.
    sow(garden, 0, 'pumpkin');
    sow(garden, 1, 'pumpkin');
    sow(garden, 2, 'kale');
    sow(garden, 4, 'tomato');
    for (let day = 0; day < 10; day += 1) tendDay(garden, [0, 1, 2, 4]);
    sow(garden, 3, 'corn');
    sow(garden, 5, 'kale');
    sow(garden, 9, 'radish');
    for (let day = 0; day < 10; day += 1) tendDay(garden, [0, 1, 2, 3, 4, 5, 9]);
    sow(garden, 8, 'lettuce');
    sow(garden, 6, 'corn');
    tendDay(garden, [0, 1, 2, 3, 4, 5, 6, 8, 9]);
    tendDay(garden, [0, 1, 2, 3, 4, 5, 6, 8, 9]);
    garden.harvest(1);
    garden.water(0);
    state.cursor = 0;
  } else {
    // Cover: summer, day 11 — seeds, sprouts, growing and ripe crops side by side.
    sow(garden, 0, 'tomato');
    sow(garden, 1, 'corn');
    sow(garden, 2, 'radish');
    sow(garden, 3, 'lettuce');
    for (let day = 0; day < 4; day += 1) tendDay(garden, [0, 1, 2, 3]);
    sow(garden, 5, 'pumpkin');
    sow(garden, 7, 'kale');
    for (let day = 0; day < 4; day += 1) tendDay(garden, [0, 1, 2, 3, 5, 7]);
    sow(garden, 6, 'corn');
    sow(garden, 9, 'radish');
    tendDay(garden, [0, 1, 2, 3, 5, 6, 7, 9]);
    sow(garden, 4, 'tomato');
    garden.endDay();
    sow(garden, 8, 'lettuce');
    garden.water(1);
    state.cursor = 1;
  }
  state.tool = TOOL_CAN;
  state.message = 'Sprout Seasons — sow, water, grow, harvest.';
  return { screen: SCREEN_PLAY, best: 0 };
}

export const SHOT_NAMES = ['cover', 'planting', 'harvest', 'autumn'];
