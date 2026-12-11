// world.js — the seeded mountain pass: nine connected regions in a 3x3 grid, one quest
// per seed, gear that gates the danger ahead of it, and the changed pass you walk back
// through. Pure generation: no DOM, no input; main.js owns the run, combat.js the foes.
import { rngFor, shuffled } from './random.js';

export const W = 30;
export const H = 17;

/** The nine regions, row-major. `theme` picks terrain; `gear` is what waits there. */
export const REGIONS = [
  { name: 'Trailhead Pines', theme: 'pine', gear: 'crampons', foes: ['rat', 'rat'] },
  { name: 'Icefall', theme: 'ice', gear: null, foes: ['imp', 'rat', 'goat'] },
  { name: 'Goat Ledge', theme: 'scree', gear: 'rope', foes: ['goat', 'goat', 'imp'] },
  { name: 'Rope Chasm', theme: 'chasm', gear: 'lantern', foes: ['warden', 'imp', 'rat'] },
  { name: 'Lantern Hollow', theme: 'dark', gear: 'cloak', foes: ['wraith', 'wraith', 'imp'] },
  { name: 'Bramble Steps', theme: 'bramble', gear: 'salt', foes: ['goat', 'warden', 'rat'] },
  { name: 'Echo Caves', theme: 'dark', gear: null, foes: ['wraith', 'warden', 'imp', 'rat'] },
  { name: 'Storm Ridge', theme: 'wind', gear: null, foes: ['goat', 'imp', 'warden', 'goat'] },
  { name: 'The Summit', theme: 'summit', gear: null, foes: ['warden', 'imp'] },
];

/** Gear is the decision layer: each piece turns one named danger into a route. */
export const GEAR = {
  crampons: { name: 'Iron Crampons', glyph: '!', where: 1, effect: 'ice and scree cannot slide or cut you' },
  rope: { name: 'Rope & Pitons', glyph: '!', where: 3, effect: 'cross chasms and broken bridges' },
  lantern: { name: 'Ember Lantern', glyph: '!', where: 4, effect: 'see in the dark; wraiths keep their distance' },
  cloak: { name: 'Storm Cloak', glyph: '!', where: 5, effect: 'storm wind cannot push or chill you' },
  salt: { name: 'Silver Salt', glyph: '!', where: 6, effect: 'burns bramble, breaks curses, stings the beast' },
};

const QUESTS = [
  {
    id: 'relic', verb: 'Recover the Sun Relic',
    detail: 'Take the Sun Relic (&) on the Summit (Region 9), then walk back to the home gate H in Region 1.',
    clue: 'True clue: the Relic glints in Region 9. Storm wind guards Region 8 — the Storm Cloak waits in dark Region 5, and only an Ember Lantern (Region 4) makes that dark safe.',
  },
  {
    id: 'curse', verb: 'Break the Hollow Curse',
    detail: 'Ring the curse-bell (Y) on the Summit (Region 9) with Silver Salt in hand, then return to the home gate H in Region 1.',
    clue: 'True clue: the bell in Region 9 answers only to Silver Salt from Region 6. Bramble guards the salt; the salt itself burns a path out.',
  },
  {
    id: 'beast', verb: 'Drive out the Mountain Beast',
    detail: 'Defeat the Mountain Beast (B) on the Summit (Region 9), then return to the home gate H in Region 1.',
    clue: 'True clue: the Beast (B) charges in straight lines on Region 9 — sidestep and let it stun itself on rock. Silver Salt (Region 6) makes every hit sting for +2.',
  },
];

/** The one quest this seed sets, chosen deterministically from the seed text. */
export function questFor(seed) {
  let sum = 0;
  for (const ch of String(seed)) sum = (sum * 31 + ch.charCodeAt(0)) >>> 0;
  return QUESTS[sum % QUESTS.length];
}

export const key = (x, y) => `${x},${y}`;
export const inBounds = (x, y) => x >= 0 && y >= 0 && x < W && y < H;

/** Neighbour region index (0-8) in a direction, or -1 at the edge of the pass. */
export function neighbour(region, dx, dy) {
  const col = region % 3, row = Math.floor(region / 3);
  const c = col + dx, r = row + dy;
  return c < 0 || c > 2 || r < 0 || r > 2 ? -1 : r * 3 + c;
}

/** Can the adventurer stand here, given the gear carried? Returns a reason if not. */
export function blockedReason(tile, gear) {
  if (tile === '#' || tile === 'T') return 'rock and pine block the way';
  if ((tile === ':' || tile === '=') && !gear.rope) return 'a chasm — you need Rope & Pitons (Region 3)';
  return null;
}

const THEME_TILE = { pine: ',', ice: '~', scree: '*', chasm: '.', dark: '.', bramble: '%', wind: '^', summit: '*' };

/** Carve an L-shaped trail so every exit always reaches the middle of its region. */
function carve(grid, x0, y0, x1, y1) {
  const keep = new Set([':', '=', '+', 'H']); // chasm, bridge, exits and home gate survive
  let x = x0, y = y0;
  while (x !== x1) { if (!keep.has(grid[y][x])) grid[y][x] = '.'; x += Math.sign(x1 - x); }
  while (y !== y1) { if (!keep.has(grid[y][x])) grid[y][x] = '.'; y += Math.sign(y1 - y); }
  if (!keep.has(grid[y][x])) grid[y][x] = '.';
}

/**
 * Generate one region. Deterministic in (seed, region): leaving and re-entering shows
 * the same ground, so the return journey's changes read as changes, not rerolls.
 */
export function generateRegion(seed, region, quest) {
  const def = REGIONS[region];
  const rng = rngFor(seed, `region-${region + 1}`);
  const grid = Array.from({ length: H }, () => Array(W).fill('.'));
  for (let x = 0; x < W; x++) { grid[0][x] = '#'; grid[H - 1][x] = '#'; }
  for (let y = 0; y < H; y++) { grid[y][0] = '#'; grid[y][W - 1] = '#'; }

  // Terrain patches in the region's theme, then scattered rock and pine.
  const patch = THEME_TILE[def.theme];
  for (let blob = 0; blob < 7; blob++) {
    let x = rng.int(2, W - 3), y = rng.int(2, H - 3);
    for (let step = 0; step < rng.int(6, 16); step++) {
      grid[y][x] = patch;
      x = Math.max(1, Math.min(W - 2, x + rng.int(-1, 1)));
      y = Math.max(1, Math.min(H - 2, y + rng.int(-1, 1)));
    }
  }
  for (let i = 0; i < 26; i++) grid[rng.int(1, H - 2)][rng.int(1, W - 2)] = rng.chance(0.6) ? '#' : 'T';
  if (def.theme === 'chasm') {
    for (let y = 1; y < H - 1; y++) { grid[y][14] = ':'; grid[y][15] = ':'; }
    grid[Math.floor(H / 2)][14] = '='; grid[Math.floor(H / 2)][15] = '='; // broken bridge
  }

  // Exits on each side that has a neighbour; Region 1 also holds the home gate H.
  const midX = Math.floor(W / 2), midY = Math.floor(H / 2);
  const exits = {};
  const sides = [['west', -1, 0, 0, midY], ['east', 1, 0, W - 1, midY], ['north', 0, -1, midX, 0], ['south', 0, 1, midX, H - 1]];
  for (const [name, dx, dy, ex, ey] of sides) {
    const to = neighbour(region, dx, dy);
    if (to >= 0) { exits[name] = { x: ex, y: ey, to }; grid[ey][ex] = '+'; carve(grid, ex, ey, midX, midY); }
  }
  if (region === 0) {
    grid[midY][0] = 'H'; exits.home = { x: 0, y: midY, to: -1 };
    carve(grid, 1, midY, midX, midY); grid[midY][0] = 'H';
  }
  for (let y = midY - 1; y <= midY + 1; y++)
    for (let x = midX - 2; x <= midX + 2; x++) if (grid[y][x] !== ':' && grid[y][x] !== '=') grid[y][x] = '.';

  // Items and foes on open ground, away from the middle where the player arrives.
  const open = [];
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++)
    if (grid[y][x] === '.' && Math.abs(x - midX) + Math.abs(y - midY) > 4) open.push({ x, y });
  const spots = shuffled(rng, open);
  const items = [];
  if (def.gear) { const s = spots.pop(); items.push({ x: s.x, y: s.y, kind: 'gear', gear: def.gear, glyph: '!' }); }
  if (region === 0) { const s = spots.pop(); items.push({ x: s.x, y: s.y, kind: 'clue', glyph: '?' }); }
  const ration = spots.pop(); items.push({ x: ration.x, y: ration.y, kind: 'ration', glyph: 'f' });
  const stones = spots.pop(); items.push({ x: stones.x, y: stones.y, kind: 'stones', glyph: 'o' });
  const foes = def.foes.map((kind) => ({ kind, ...spots.pop() }));
  if (region === 8) {
    const s = { x: midX + 6, y: midY };
    grid[s.y][s.x] = '.';
    if (quest.id === 'relic') items.push({ ...s, kind: 'relic', glyph: '&' });
    if (quest.id === 'curse') items.push({ ...s, kind: 'bell', glyph: 'Y' });
    if (quest.id === 'beast') foes.push({ kind: 'beast', ...s });
  }
  // Nothing important may be sealed inside rock: carve a trail to any item or foe
  // the middle cannot reach (chasm tiles stay chasm — rope is still the key there).
  const reachable = () => {
    const seen = new Set([key(midX, midY)]);
    const queue = [{ x: midX, y: midY }];
    while (queue.length) {
      const c = queue.pop();
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const x = c.x + dx, y = c.y + dy;
        if (!inBounds(x, y) || seen.has(key(x, y))) continue;
        if (grid[y][x] === '#' || grid[y][x] === 'T') continue;
        seen.add(key(x, y)); queue.push({ x, y });
      }
    }
    return seen;
  };
  let seen = reachable();
  for (const spot of [...items, ...foes]) {
    if (!seen.has(key(spot.x, spot.y))) { carve(grid, spot.x, spot.y, midX, midY); seen = reachable(); }
  }
  return { index: region, name: def.name, theme: def.theme, grid, exits, items, foeSpawns: foes, changed: false };
}

/**
 * The pass on the way back: avalanche scree and spreading ice, a wolf where none was,
 * and (Region 4) the broken bridge gone entirely — rope or the long way round.
 * Mutates in place once, when the quest objective is settled.
 */
export function changeForReturn(region, seed) {
  if (region.changed) return;
  region.changed = true;
  const rng = rngFor(seed, `return-${region.index + 1}`);
  let placed = 0;
  for (let tries = 0; tries < 200 && placed < 14; tries++) {
    const x = rng.int(2, W - 3), y = rng.int(2, H - 3);
    if (region.grid[y][x] === '.') { region.grid[y][x] = placed % 3 === 0 ? '~' : '*'; placed++; }
  }
  if (region.theme === 'chasm') {
    const midY = Math.floor(H / 2);
    region.grid[midY][14] = ':'; region.grid[midY][15] = ':';
  }
  region.returnWolf = true;
}
