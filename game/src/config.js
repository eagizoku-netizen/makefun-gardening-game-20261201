// Every tuning number, crop, season and colour in one place. The playfield is a fixed
// 1280x720 logical area; the renderer scales it to the window, so no rule below depends
// on the screen size.

export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** Days in one season; a year is four seasons, 40 days, then the game ends. */
export const DAYS_PER_SEASON = 10;
export const TOTAL_DAYS = 40;
/** Coins needed by the end of day 40 to win. */
export const WIN_COINS = 500;

export const SEASONS = [
  { id: 'spring', name: 'Spring', color: '#7ec850', light: '#e8f7d9' },
  { id: 'summer', name: 'Summer', color: '#f2a93b', light: '#fdf0d3' },
  { id: 'autumn', name: 'Autumn', color: '#e07840', light: '#fbe4d5' },
  { id: 'winter', name: 'Winter', color: '#6fa8dc', light: '#ddebf7' },
];

/** Crops: days to mature (in growth points), seed cost, sell price, bonus season. */
export const CROPS = [
  { id: 'radish', name: 'Radish', days: 2, seedCost: 3, sellPrice: 8, season: 'spring', color: '#e5534b', leaf: '#3f9e4d' },
  { id: 'lettuce', name: 'Lettuce', days: 3, seedCost: 4, sellPrice: 12, season: 'spring', color: '#7ec850', leaf: '#5aa843' },
  { id: 'tomato', name: 'Tomato', days: 4, seedCost: 6, sellPrice: 20, season: 'summer', color: '#e0393e', leaf: '#3f9e4d' },
  { id: 'corn', name: 'Corn', days: 4, seedCost: 6, sellPrice: 22, season: 'summer', color: '#f2c94c', leaf: '#6db33f' },
  { id: 'pumpkin', name: 'Pumpkin', days: 5, seedCost: 8, sellPrice: 30, season: 'autumn', color: '#ef8f2e', leaf: '#4c8a3f' },
  { id: 'kale', name: 'Kale', days: 4, seedCost: 5, sellPrice: 16, season: 'winter', color: '#2f7d4f', leaf: '#276b43' },
];

export const CROP_BY_ID = Object.fromEntries(CROPS.map((crop) => [crop.id, crop]));

/** Garden grid: 4 columns x 3 rows of beds. */
export const GRID = { cols: 4, rows: 3, x: 24, y: 92, plotWidth: 190, plotHeight: 148, gapX: 12, gapY: 14 };

/** Right-hand panel: season calendar, seed shop, harvest store. */
export const PANEL = { x: 852, y: 76, width: 404, height: 524 };

export const START_COINS = 40;
export const START_SEEDS = 2;
/** Moisture a watering adds, and what one night takes away (moisture carries over days). */
export const WATER_AMOUNT = 100;
export const MOISTURE_LOSS_PER_DAY = 30;
export const RAIN_CHANCE = 0.25;
export const RAIN_AMOUNT = 50;

export const PALETTE = {
  backdrop: '#1d2b1f',
  sky: '#bfe3f0',
  soilDry: '#b08954',
  soilWet: '#6b4a26',
  soilLine: '#8a6a3f',
  grass: '#7ec850',
  hud: '#20301f',
  panel: '#f7f3e8',
  panelEdge: '#d8cfae',
  text: '#f5f1e6',
  darkText: '#2c3a24',
  muted: '#7a8a6d',
  coin: '#f2c94c',
  water: '#4fa8e0',
  button: '#4c8a3f',
  buttonText: '#ffffff',
  highlight: '#ffd94d',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best coin total is kept between visits (this browser only). */
export const BEST_KEY = 'sprout-seasons.best';
