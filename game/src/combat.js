// combat.js — ordinary encounters as readable choices. Every foe telegraphs its next
// act (charge line, spit, guard, flank) before it happens, so the player's turn is a
// decision — sidestep, brace, throw, trade — not a dice roll they only watch.

export const FOES = {
  rat:    { glyph: 'r', name: 'Scree Rat', hp: 4, dmg: 1, note: 'quick bites; harmless alone, bold in pairs' },
  goat:   { glyph: 'g', name: 'Crag Goat', hp: 7, dmg: 3, note: 'charges in a straight line; rock stuns it' },
  imp:    { glyph: 'i', name: 'Snow Imp', hp: 5, dmg: 2, note: 'spits ice from 2-4 tiles; hates being cornered' },
  warden: { glyph: 'w', name: 'Stone Warden', hp: 11, dmg: 3, note: 'guards every other turn, then strikes hard' },
  wraith: { glyph: 'x', name: 'Hollow Wraith', hp: 6, dmg: 2, note: 'drifts through dark; lantern light holds it off' },
  wolf:   { glyph: 'v', name: 'Storm Wolf', hp: 6, dmg: 2, note: 'circles for your flank; +1 damage beside a packmate' },
  beast:  { glyph: 'B', name: 'Mountain Beast', hp: 16, dmg: 4, note: 'the quest itself: charges far, stuns on rock, stings from salt' },
};

export function makeFoe(kind, x, y, regionIndex) {
  const def = FOES[kind];
  const bonus = regionIndex >= 6 && kind !== 'beast' ? 2 : 0; // the high pass is harder
  return {
    kind, x, y, glyph: def.glyph, name: def.name,
    hp: def.hp + bonus, maxHp: def.hp + bonus, dmg: def.dmg,
    stunned: 0, intent: { type: 'stalk' },
  };
}

export const manhattan = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);

/** Straight orthogonal line between two cells with no rock/pine in between. */
export function lineClear(grid, a, b) {
  if (a.x !== b.x && a.y !== b.y) return false;
  const dx = Math.sign(b.x - a.x), dy = Math.sign(b.y - a.y);
  let x = a.x + dx, y = a.y + dy;
  while (x !== b.x || y !== b.y) {
    if (grid[y][x] === '#' || grid[y][x] === 'T') return false;
    x += dx; y += dy;
  }
  return true;
}

/** Cells a charge from `foe` along (dx,dy) would cross, up to rock or the edge. */
export function chargePath(grid, foe, dx, dy) {
  const cells = [];
  let x = foe.x + dx, y = foe.y + dy;
  while (x > 0 && y > 0 && x < grid[0].length - 1 && y < grid.length - 1) {
    if (grid[y][x] === '#' || grid[y][x] === 'T') break;
    cells.push({ x, y });
    x += dx; y += dy;
    if (cells.length >= 7) break;
  }
  return cells;
}

/**
 * Pick the foe's next act from where everyone stands now. The intent is shown to the
 * player for a full turn before it executes — that gap is where tactics live.
 */
export function chooseIntent(foe, player, grid, turn, gear) {
  if (foe.stunned > 0) return { type: 'stunned' };
  const dist = manhattan(foe, player);
  const aligned = (foe.x === player.x || foe.y === player.y) && lineClear(grid, foe, player);
  const dx = Math.sign(player.x - foe.x), dy = Math.sign(player.y - foe.y);

  if ((foe.kind === 'goat' || foe.kind === 'beast') && aligned && dist >= 2 && dist <= 7) {
    return { type: 'charge', dx, dy, cells: chargePath(grid, foe, dx, dy) };
  }
  if (foe.kind === 'imp' && aligned && dist >= 2 && dist <= 4) return { type: 'spit', dx, dy };
  if (foe.kind === 'warden' && dist === 1) {
    return turn % 2 === 0 ? { type: 'guard' } : { type: 'strike' };
  }
  if (foe.kind === 'wraith' && gear.lantern && dist <= 3) return { type: 'recoil' };
  if (foe.kind === 'wolf' && dist > 1) return { type: 'flank' };
  if (dist === 1) return { type: 'strike' };
  if (foe.kind === 'imp' && dist === 1) return { type: 'retreat' };
  return { type: 'stalk' };
}

/** One plain sentence naming what the foe will do next turn. */
export function intentText(foe) {
  const i = foe.intent;
  switch (i.type) {
    case 'charge': return `${foe.name} paws the ground — it will CHARGE ${i.dy < 0 ? 'north' : i.dy > 0 ? 'south' : i.dx < 0 ? 'west' : 'east'} through the red tiles for ${foe.dmg}.`;
    case 'spit': return `${foe.name} cheeks full of ice — it will SPIT for ${foe.dmg} if you stay in this line.`;
    case 'guard': return `${foe.name} GUARDS this turn (your hits halve), then strikes hard next turn.`;
    case 'strike': return `${foe.name} will STRIKE for ${foe.dmg} if you stay beside it.`;
    case 'flank': return `${foe.name} is circling for your FLANK — beside a packmate it bites for +1.`;
    case 'recoil': return `${foe.name} RECOILS from your Ember Lantern and will drift away.`;
    case 'retreat': return `${foe.name} will RETREAT to spitting range.`;
    case 'stunned': return `${foe.name} is STUNNED — free hits this turn.`;
    default: return `${foe.name} is stalking closer.`;
  }
}

/** The real options an ordinary encounter offers, with their prices named. */
export function optionsText(foe, player) {
  const i = foe.intent;
  if (i.type === 'charge') {
    return 'Your choice: step OFF the red line and it smashes rock, stunned 2 turns · B brace: take 1, counter for 2 · T throw a stone: knock it sideways into scree.';
  }
  if (i.type === 'spit') {
    return 'Your choice: break the line behind rock · close in and bump-attack before it spits again · T throw a stone to stagger it.';
  }
  if (i.type === 'guard') {
    return 'Your choice: wait (.) and hit it unguarded next turn · T throw a stone over the guard · step away and let it waste the strike.';
  }
  if (i.type === 'strike') {
    return `Your choice: trade blows (you hit 3${player.gear.salt ? ', salt stings for more' : ''}) · B brace to halve it and counter · step back onto better ground.`;
  }
  return 'Your choice: close and bump-attack · T throw a stone (knockback into hazards hurts) · hold ground with B brace · eat a ration with H.';
}
