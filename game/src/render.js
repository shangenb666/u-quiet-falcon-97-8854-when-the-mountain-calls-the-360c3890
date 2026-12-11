// render.js — everything the player (and the screenshots) read at a glance: the ASCII
// map with telegraphed danger, and a side panel naming seed, region, quest, the true
// clue, gear carried and missing, and the current encounter's real choices.
import { GEAR, REGIONS, W, H } from './world.js';
import { intentText, optionsText, manhattan } from './combat.js';

const TILE_CLASS = {
  '#': 'rock', T: 'pine', '.': 'trail', ',': 'grass', '~': 'ice', '*': 'scree',
  '%': 'bramble', ':': 'chasm', '=': 'bridge', '^': 'wind', '+': 'exit', H: 'home',
};
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');

/** The set of cells any foe's telegraphed charge will cross this turn. */
function dangerCells(state) {
  const cells = new Set();
  for (const foe of state.foes) {
    if (foe.intent.type === 'charge') for (const c of foe.intent.cells) cells.add(`${c.x},${c.y}`);
    if (foe.intent.type === 'spit') cells.add(`${state.player.x},${state.player.y}`);
  }
  return cells;
}

/** One region as coloured ASCII. Dark regions hide all but a lantern's reach. */
export function mapHtml(state) {
  const region = state.regions[state.regionIndex];
  const danger = dangerCells(state);
  const dark = region.theme === 'dark' && !state.player.gear.lantern;
  const itemAt = new Map(region.items.map((i) => [`${i.x},${i.y}`, i]));
  const foeAt = new Map(state.foes.map((f) => [`${f.x},${f.y}`, f]));
  let html = '';
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const k = `${x},${y}`;
      const far = Math.abs(x - state.player.x) + Math.abs(y - state.player.y) > 3;
      if (dark && far && !(x === state.player.x && y === state.player.y)) {
        html += '<span class="cell dark"> </span>';
        continue;
      }
      let glyph = region.grid[y][x];
      let cls = TILE_CLASS[glyph] || 'trail';
      const item = itemAt.get(k);
      if (item) { glyph = item.glyph; cls = item.kind === 'gear' ? 'gear' : 'item'; }
      const foe = foeAt.get(k);
      if (foe) { glyph = foe.glyph; cls = foe.kind === 'beast' ? 'beast' : 'foe'; }
      if (x === state.player.x && y === state.player.y) { glyph = '@'; cls = 'player'; }
      if (danger.has(k) && cls !== 'player') cls += ' danger';
      if (danger.has(k) && cls === 'player') cls += ' danger';
      html += `<span class="cell ${cls}">${esc(glyph)}</span>`;
    }
    html += '\n';
  }
  return html;
}

function gearHtml(state) {
  return Object.entries(GEAR).map(([id, g]) => {
    const have = state.player.gear[id];
    return `<div class="gearline ${have ? 'have' : 'missing'}">${have ? '[x]' : '[ ]'} <b>${g.name}</b> — ${have ? g.effect : `waits in Region ${g.where}`}</div>`;
  }).join('');
}

function encounterHtml(state) {
  if (!state.foes.length) return '<p class="quiet">No foe in sight. The pass is quiet — for now.</p>';
  const foe = [...state.foes].sort((a, b) => manhattan(a, state.player) - manhattan(b, state.player))[0];
  return `<p><b class="foename">${foe.glyph} ${foe.name}</b> HP ${foe.hp}/${foe.maxHp}</p>
    <p class="intent">${esc(intentText(foe))}</p>
    <p class="options">${esc(optionsText(foe, state.player))}</p>`;
}

/** Header, panel, log and end-of-run banner for the current state. */
export function render(state, els) {
  const region = state.regions[state.regionIndex];
  const p = state.player;
  els.title.textContent = 'WHEN THE MOUNTAIN CALLS';
  els.meta.innerHTML =
    `Seed <b>${esc(state.seed)}</b> · Region <b>${state.regionIndex + 1} of 9 — ${esc(region.name)}</b>` +
    ` · Turn ${state.turn} · ${state.phase === 'return' ? '<b class="return">RETURN: the pass has changed</b>' : 'Outbound'}`;
  els.map.innerHTML = mapHtml(state);
  els.status.innerHTML =
    `<span class="hp">HP ${p.hp}/${p.maxHp}</span> · Stones ${p.stones} (T) · Rations ${p.rations} (H)` +
    `${p.braced ? ' · <b>BRACED</b>' : ''} · Kills ${state.stats.kills}`;
  els.panel.innerHTML = `
    <h2>Quest — ${esc(state.quest.verb)}</h2>
    <p>${esc(state.quest.detail)}</p>
    <p class="clue">${esc(state.quest.clue)}</p>
    <h2>Gear — decisions you carry</h2>
    ${gearHtml(state)}
    <h2>Encounter — read the intent, choose</h2>
    ${encounterHtml(state)}
    <h2>Keys</h2>
    <p class="keys">Arrows / WASD move &amp; bump-attack · . wait · B brace · T throw stone · H ration · Enter use gate/objective · R restart seed · N new seed · ? help</p>
    <p class="legend">@ you · + pass exit · H home gate · ! gear · f ration · o stones · ~ ice · * scree · % bramble · : chasm · = broken bridge · ^ storm wind · red = telegraphed danger</p>`;
  els.log.innerHTML = state.log.slice(-4).map((line) => `<div>${esc(line)}</div>`).join('');
  if (state.phase === 'won' || state.phase === 'dead') {
    const won = state.phase === 'won';
    els.banner.hidden = false;
    els.banner.innerHTML = `<h1>${won ? 'THE MOUNTAIN LETS YOU GO' : 'THE MOUNTAIN KEEPS YOU'}</h1>
      <p>${won ? `Quest complete: ${esc(state.quest.verb)} — and you walked the changed pass home.` : 'Death ends the run. Permadeath: this adventurer, gear and all, is gone.'}</p>
      <p>Seed ${esc(state.seed)} · ${state.turn} turns · ${state.stats.kills} foes felled · gear found ${Object.values(p.gear).filter(Boolean).length}/5 · regions seen ${state.stats.regionsSeen.size}/9</p>
      <p>Press <b>R</b> to retry this seed, <b>N</b> for a new mountain.</p>`;
  } else if (state.showHelp) {
    els.banner.hidden = false;
    els.banner.innerHTML = `<h1>HOW TO CROSS</h1>
      <p>Nine seeded regions, one @, one quest. Gear gates danger: crampons for ice, rope for chasms, lantern for dark, cloak for storm, salt for bramble and curse. Foes telegraph their next act in red — sidestep a charge and it stuns itself on rock; brace to trade; throw stones to knock foes into scree. Settle the quest in Region 9, then return through a changed pass to gate H. Death is permanent.</p>
      <p>Press <b>?</b> or any move key to continue.</p>`;
  } else {
    els.banner.hidden = true;
  }
  els.credits.textContent =
    'Original ASCII art and code, drawn for this bounty — no external assets. Regions: ' +
    REGIONS.map((r, i) => `${i + 1} ${r.name}`).join(' · ');
}
