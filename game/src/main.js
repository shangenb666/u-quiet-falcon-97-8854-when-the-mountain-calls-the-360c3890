// main.js — the run itself: keyboard turns, terrain and gear consequences, foe turns
// executing their telegraphed intents, the changed return, permadeath, and the staged
// screenshot states (?shot=cover|encounter|return|end) the hand-in photographs.
import { W, H, REGIONS, GEAR, questFor, generateRegion, changeForReturn, blockedReason, neighbour } from './world.js';
import { makeFoe, chooseIntent, manhattan } from './combat.js';
import { freshSeed } from './random.js';
import { render } from './render.js';

const els = Object.fromEntries(
  ['title', 'meta', 'map', 'status', 'panel', 'log', 'banner', 'credits'].map((id) => [id, document.getElementById(id)]),
);
const params = new URLSearchParams(location.search);
const seed = params.get('seed') || 'falcon-97';

function newRun(runSeed) {
  const quest = questFor(runSeed);
  const state = {
    seed: runSeed, quest, turn: 0, phase: 'out', showHelp: false,
    regions: REGIONS.map((_, i) => generateRegion(runSeed, i, quest)),
    regionIndex: 0, foes: [],
    player: {
      x: 2, y: Math.floor(H / 2), hp: 20, maxHp: 20, stones: 3, rations: 2, braced: false,
      gear: { crampons: false, rope: false, lantern: false, cloak: false, salt: false },
    },
    log: [`The mountain calls. Quest: ${quest.verb}.`, 'Find the Iron Crampons here before the Icefall (Region 2).'],
    stats: { kills: 0, regionsSeen: new Set([0]) },
  };
  enterRegion(state, 0, state.player.x, state.player.y);
  return state;
}

function log(state, line) { state.log.push(line); }
function region(state) { return state.regions[state.regionIndex]; }
function foeAt(state, x, y) { return state.foes.find((f) => f.x === x && f.y === y); }

function enterRegion(state, index, x, y) {
  state.regionIndex = index;
  state.stats.regionsSeen.add(index);
  const reg = region(state);
  if (!reg.foes) reg.foes = reg.foeSpawns.map((s) => makeFoe(s.kind, s.x, s.y, index));
  if (reg.returnWolf && !reg.wolfSpawned) {
    reg.wolfSpawned = true;
    const spot = openSpot(state, reg);
    if (spot) reg.foes.push(makeFoe('wolf', spot.x, spot.y, index));
  }
  state.foes = reg.foes;
  state.player.x = x; state.player.y = y;
  refreshIntents(state);
}

function openSpot(state, reg) {
  for (let y = 2; y < H - 2; y++) for (let x = 2; x < W - 2; x++) {
    if (reg.grid[y][x] === '.' && Math.abs(x - state.player.x) + Math.abs(y - state.player.y) > 6) return { x, y };
  }
  return null;
}

function refreshIntents(state) {
  for (const foe of state.foes) foe.intent = chooseIntent(foe, state.player, region(state).grid, state.turn, state.player.gear);
}

function hurtPlayer(state, amount, source) {
  let dmg = amount;
  if (state.player.braced) dmg = Math.max(0, Math.floor(amount / 2));
  state.player.hp -= dmg;
  log(state, `${source} hits you for ${dmg}${state.player.braced ? ' (braced)' : ''}. HP ${Math.max(0, state.player.hp)}/${state.player.maxHp}.`);
  if (state.player.hp <= 0) { state.phase = 'dead'; log(state, 'You fall. The pass keeps its secret.'); }
  return dmg;
}

function settleObjective(state, how) {
  if (state.phase !== 'out') return;
  state.phase = 'return';
  for (const reg of state.regions) changeForReturn(reg, state.seed);
  log(state, `${how} Now RETURN: avalanche scree, spreading ice, storm wolves — the pass has changed behind you.`);
  log(state, 'Reach the home gate H in Region 1 to finish the run.');
  const reg = region(state);
  if (reg.returnWolf && !reg.wolfSpawned) {
    reg.wolfSpawned = true;
    const spot = openSpot(state, reg);
    if (spot) { reg.foes.push(makeFoe('wolf', spot.x, spot.y, state.regionIndex)); state.foes = reg.foes; }
  }
}

function damageFoe(state, foe, amount, how) {
  let dmg = amount;
  if (foe.intent.type === 'guard') dmg = Math.max(1, Math.floor(amount / 2));
  foe.hp -= dmg;
  log(state, `${how} ${foe.name} for ${dmg}. (${Math.max(0, foe.hp)}/${foe.maxHp})`);
  if (foe.hp <= 0) {
    state.foes = state.foes.filter((f) => f !== foe);
    region(state).foes = state.foes;
    state.stats.kills++;
    log(state, `${foe.name} falls.`);
    if (foe.kind === 'beast') settleObjective(state, 'The Mountain Beast is driven out!');
    if (foe.kind === 'rat' && state.player.stones < 6) { state.player.stones++; log(state, 'It drops a good throwing stone.'); }
  }
}

function pickup(state) {
  const reg = region(state);
  const item = reg.items.find((i) => i.x === state.player.x && i.y === state.player.y);
  if (!item) return;
  if (item.kind === 'bell') {
    if (state.player.gear.salt) {
      reg.items = reg.items.filter((i) => i !== item);
      settleObjective(state, 'Silver Salt on the curse-bell — it rings clear and the curse breaks!');
    } else log(state, 'The curse-bell is cold and silent. It needs Silver Salt (Region 6).');
    return;
  }
  reg.items = reg.items.filter((i) => i !== item);
  if (item.kind === 'gear') {
    state.player.gear[item.gear] = true;
    log(state, `Picked up ${GEAR[item.gear].name}: ${GEAR[item.gear].effect}.`);
  } else if (item.kind === 'ration') { state.player.rations++; log(state, 'Picked up a trail ration (H to eat, +6 HP).'); }
  else if (item.kind === 'stones') { state.player.stones += 2; log(state, 'Picked up 2 throwing stones (T).'); }
  else if (item.kind === 'clue') log(state, state.quest.clue);
  else if (item.kind === 'relic') settleObjective(state, 'You take the Sun Relic!');
}

/** Terrain bites or yields depending on gear — this is where gear becomes decisions. */
function terrainEffect(state, dx, dy) {
  const reg = region(state);
  const tile = reg.grid[state.player.y][state.player.x];
  const gear = state.player.gear;
  if (tile === '~' && !gear.crampons) {
    const nx = state.player.x + dx, ny = state.player.y + dy;
    if (!blockedReason(reg.grid[ny]?.[nx] ?? '#', gear) && !foeAt(state, nx, ny)) {
      state.player.x = nx; state.player.y = ny;
      log(state, 'Ice! Without crampons you slide one extra tile.');
    } else hurtPlayer(state, 1, 'The ice');
  } else if (tile === '*' && !gear.crampons) hurtPlayer(state, 1, 'Loose scree');
  else if (tile === '%') {
    if (gear.salt) { reg.grid[state.player.y][state.player.x] = '.'; log(state, 'Silver Salt burns the bramble clear.'); }
    else hurtPlayer(state, 1, 'Bramble thorns');
  } else if (tile === '^' && !gear.cloak && !state.player.braced) {
    const ny = state.player.y + 1;
    if (!blockedReason(reg.grid[ny]?.[state.player.x] ?? '#', gear) && !foeAt(state, state.player.x, ny)) {
      state.player.y = ny;
      log(state, 'Storm wind shoves you south! A Storm Cloak (Region 5) would hold you.');
    }
  }
}

function tryMove(state, dx, dy) {
  const reg = region(state);
  const nx = state.player.x + dx, ny = state.player.y + dy;
  const foe = foeAt(state, nx, ny);
  if (foe) {
    const saltBonus = state.player.gear.salt && (foe.kind === 'beast' || foe.kind === 'wraith') ? 2 : 0;
    damageFoe(state, foe, 3 + saltBonus, 'You strike');
    return true;
  }
  const tile = reg.grid[ny]?.[nx] ?? '#';
  if (tile === 'H') {
    if (state.phase === 'return') {
      state.player.x = nx; state.player.y = ny;
      state.phase = 'won';
      log(state, 'Home. The mountain lets you go.');
      return true;
    }
    log(state, 'The home gate. Not yet — the quest is unsettled.');
    return false;
  }
  const blocked = blockedReason(tile, state.player.gear);
  if (blocked) { log(state, `Blocked: ${blocked}.`); return false; }
  state.player.x = nx; state.player.y = ny;
  if (tile === '+') {
    const to = neighbour(state.regionIndex, dx, dy);
    if (to >= 0) {
      const entryX = dx === 1 ? 1 : dx === -1 ? W - 2 : nx;
      const entryY = dy === 1 ? 1 : dy === -1 ? H - 2 : ny;
      enterRegion(state, to, entryX, entryY);
      log(state, `Region ${to + 1} of 9 — ${REGIONS[to].name}${state.phase === 'return' ? ' (changed: scree, ice, wolves)' : ''}.`);
      return true;
    }
  }
  terrainEffect(state, dx, dy);
  pickup(state);
  return true;
}

function throwStone(state) {
  if (state.player.stones <= 0) { log(state, 'No stones left. Rats hoard them; piles (o) refill.'); return false; }
  const targets = state.foes.filter((f) => manhattan(f, state.player) <= 5)
    .sort((a, b) => manhattan(a, state.player) - manhattan(b, state.player));
  if (!targets.length) { log(state, 'No foe within stone range (5).'); return false; }
  const foe = targets[0];
  state.player.stones--;
  const dx = Math.sign(foe.x - state.player.x), dy = Math.sign(foe.y - state.player.y);
  const kx = foe.x + dx, ky = foe.y + dy;
  const reg = region(state);
  let bonus = 0;
  if (!blockedReason(reg.grid[ky]?.[kx] ?? '#', { rope: true }) && !foeAt(state, kx, ky) && !(kx === state.player.x && ky === state.player.y)) {
    foe.x = kx; foe.y = ky;
    if ('*%~^'.includes(reg.grid[ky][kx])) { bonus = 2; log(state, `Knocked into ${reg.grid[ky][kx]} — hazard bites!`); }
  } else bonus = 1;
  foe.stunned = Math.max(foe.stunned, 1);
  damageFoe(state, foe, 2 + bonus, 'Your stone cracks');
  return true;
}

/** One foe step toward (or away from) a target, greedy but never through rock or kin. */
function stepFoe(state, foe, tx, ty) {
  const reg = region(state);
  const options = [[1, 0], [-1, 0], [0, 1], [0, -1]]
    .map(([dx, dy]) => ({ x: foe.x + dx, y: foe.y + dy }))
    .filter((c) => !blockedReason(reg.grid[c.y]?.[c.x] ?? '#', { rope: foe.kind === 'wraith' }))
    .filter((c) => !foeAt(state, c.x, c.y) && !(c.x === state.player.x && c.y === state.player.y))
    .sort((a, b) => (Math.abs(a.x - tx) + Math.abs(a.y - ty)) - (Math.abs(b.x - tx) + Math.abs(b.y - ty)));
  if (options.length) { foe.x = options[0].x; foe.y = options[0].y; }
}

function foeTurn(state) {
  for (const foe of [...state.foes]) {
    if (state.phase === 'dead' || state.phase === 'won') return;
    if (!state.foes.includes(foe)) continue;
    const i = foe.intent;
    const dist = manhattan(foe, state.player);
    if (foe.stunned > 0) { foe.stunned--; log(state, `${foe.name} reels, stunned.`); continue; }
    if (i.type === 'charge') {
      let hit = false;
      for (const cell of i.cells) {
        if (cell.x === state.player.x && cell.y === state.player.y) { hit = true; break; }
        if (foeAt(state, cell.x, cell.y)) break;
        foe.x = cell.x; foe.y = cell.y;
      }
      if (hit) {
        hurtPlayer(state, foe.dmg, `${foe.name} charges into you`);
        if (state.player.braced) damageFoe(state, foe, 2, 'Your brace counters');
      } else {
        foe.stunned = 2;
        damageFoe(state, foe, 2, `${foe.name} smashes into rock —`);
        log(state, `${foe.name} is stunned for 2 turns. Free hits!`);
      }
    } else if (i.type === 'spit') {
      if ((foe.x === state.player.x || foe.y === state.player.y) && dist >= 2 && dist <= 4) {
        hurtPlayer(state, foe.dmg, `${foe.name} spits ice`);
      } else log(state, `${foe.name} spits where you were. Sidestepping works.`);
    } else if (i.type === 'strike') {
      if (dist === 1) {
        const pack = foe.kind === 'wolf' && state.foes.some((f) => f !== foe && manhattan(f, state.player) === 1) ? 1 : 0;
        hurtPlayer(state, foe.dmg + pack, foe.name);
        if (state.player.braced) damageFoe(state, foe, 2, 'Your brace counters');
      }
    } else if (i.type === 'guard') log(state, `${foe.name} guards, stone arms crossed.`);
    else if (i.type === 'retreat' || i.type === 'recoil') stepFoe(state, foe, foe.x * 2 - state.player.x, foe.y * 2 - state.player.y);
    else if (i.type === 'flank') stepFoe(state, foe, state.player.x + (foe.y === state.player.y ? 0 : 1), state.player.y + (foe.x === state.player.x ? 0 : 1));
    else if (dist > 1) stepFoe(state, foe, state.player.x, state.player.y);
  }
}

function takeTurn(state, acted) {
  if (!acted) return;
  state.turn++;
  if (state.phase === 'out' || state.phase === 'return') foeTurn(state);
  state.player.braced = false;
  refreshIntents(state);
}

let state = newRun(seed);

/** Staged states for the hand-in screenshots: real game states, arranged to show the
 *  quest panel, a telegraphed ordinary encounter, the changed return, and the outcome. */
function stageShot(shot) {
  const p = state.player;
  state.log = [];
  if (shot === 'cover') {
    p.gear.crampons = true;
    enterRegion(state, 1, 4, Math.floor(H / 2));
    state.turn = 14; p.hp = 18;
    log(state, 'Region 2 of 9 — Icefall. Crampons bite; the ice cannot slide you.');
    log(state, 'East: Goat Ledge (Region 3) holds the Rope & Pitons.');
  } else if (shot === 'encounter') {
    p.gear.crampons = true; p.gear.rope = true;
    enterRegion(state, 2, 16, Math.floor(H / 2));
    state.turn = 31; p.hp = 17;
    const goat = state.foes.find((f) => f.kind === 'goat') || state.foes[0];
    goat.x = p.x - 4; goat.y = p.y;
    for (const foe of state.foes) if (foe !== goat) { foe.x = 3; foe.y = 2; }
    log(state, 'A Crag Goat lines up its charge. The red tiles are its promise.');
  } else if (shot === 'return') {
    p.gear = { crampons: true, rope: true, lantern: true, cloak: true, salt: true };
    state.phase = 'return';
    for (const reg of state.regions) changeForReturn(reg, state.seed);
    enterRegion(state, 5, 15, Math.floor(H / 2));
    state.turn = 96; p.hp = 13;
    const wolf = state.foes.find((f) => f.kind === 'wolf');
    if (wolf) { wolf.x = p.x - 3; wolf.y = p.y - 1; }
    log(state, 'RETURN: avalanche scree chokes Bramble Steps; a Storm Wolf hunts where none was.');
    log(state, 'The broken bridge in Region 4 is gone — your rope is the way back.');
  } else if (shot === 'end') {
    p.gear = { crampons: true, rope: true, lantern: true, cloak: true, salt: true };
    enterRegion(state, 0, 1, Math.floor(H / 2));
    state.phase = 'won'; state.turn = 118; p.hp = 9;
    state.stats.kills = 11;
    state.stats.regionsSeen = new Set([0, 1, 2, 3, 4, 5, 6, 7, 8]);
    log(state, 'Home. The mountain lets you go.');
  }
  refreshIntents(state);
}
if (params.get('shot')) stageShot(params.get('shot'));

const MOVES = {
  ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0],
  w: [0, -1], s: [0, 1], a: [-1, 0], d: [1, 0],
  k: [0, -1], j: [0, 1], h: [-1, 0], l: [1, 0],
};

document.addEventListener('keydown', (event) => {
  const keyName = event.key.length === 1 ? event.key.toLowerCase() : event.key;
  if (keyName === 'r' && (state.phase === 'won' || state.phase === 'dead')) { state = newRun(state.seed); render(state, els); return; }
  if (keyName === 'n') { location.search = `?seed=${encodeURIComponent(freshSeed())}`; return; }
  if (keyName === '?') { state.showHelp = !state.showHelp; render(state, els); return; }
  if (state.phase === 'won' || state.phase === 'dead') return;
  state.showHelp = false;
  if (event.key === 'H') { // Shift+H eats; plain h is vi-left
    if (state.player.rations > 0 && state.player.hp < state.player.maxHp) {
      state.player.rations--;
      state.player.hp = Math.min(state.player.maxHp, state.player.hp + 6);
      log(state, `You eat a ration. HP ${state.player.hp}/${state.player.maxHp}.`);
      takeTurn(state, true);
    } else log(state, 'No ration to eat, or already full.');
  } else if (MOVES[event.key] || MOVES[keyName]) {
    const [dx, dy] = MOVES[event.key] || MOVES[keyName];
    event.preventDefault();
    takeTurn(state, tryMove(state, dx, dy));
  } else if (keyName === '.' || keyName === ' ') { log(state, 'You wait, watching the intents.'); takeTurn(state, true); }
  else if (keyName === 'b') { state.player.braced = true; log(state, 'You brace: next hit halves, and you counter for 2.'); takeTurn(state, true); }
  else if (keyName === 't') takeTurn(state, throwStone(state));
  else if (keyName === 'r') { state = newRun(state.seed); }
  else return;
  render(state, els);
});

// Mouse: click a side of the map to step that way; buttons mirror the turn keys.
els.map.addEventListener('click', (event) => {
  if (state.phase === 'won' || state.phase === 'dead') return;
  const rect = els.map.getBoundingClientRect();
  const dx = (event.clientX - rect.left) / rect.width - state.player.x / W;
  const dy = (event.clientY - rect.top) / rect.height - state.player.y / H;
  const [mx, my] = Math.abs(dx) > Math.abs(dy) ? [Math.sign(dx), 0] : [0, Math.sign(dy)];
  takeTurn(state, tryMove(state, mx, my));
  render(state, els);
});

render(state, els);
