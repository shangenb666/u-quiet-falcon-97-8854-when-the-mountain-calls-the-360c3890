# u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890
[![make.fun · u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890.svg)](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890?utm_source=github&utm_medium=readme&utm_campaign=u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890) [![rank](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/shangenb666/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/rank.svg)](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890) [![reward](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/shangenb666/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/reward.svg)](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890?utm_source=github&utm_medium=readme&utm_campaign=u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)

# When the Mountain Calls — The ASCII Roguelike

An original desktop-browser roguelike drawn in ASCII. One adventurer (`@`) crosses a
seeded mountain pass of **nine connected regions**, one keyboard turn at a time. Each
seed sets exactly one quest — recover the Sun Relic, break the Hollow Curse, or drive
out the Mountain Beast — with a true clue pointing the way. The gear you find gates
the danger ahead: Iron Crampons for ice and scree, Rope & Pitons for chasms, an Ember
Lantern for the dark, a Storm Cloak for the ridge wind, Silver Salt for bramble and
curses. Settle the quest on the Summit, then walk back through a pass that has
changed behind you — avalanche scree, spreading ice, storm wolves, a bridge gone.
Death ends the run, permanently, and the run reports its outcome.

## The tactical core: telegraphed ordinary encounters

Every foe shows its next act a full turn before it happens — a Crag Goat's charge
line is painted red, a Snow Imp telegraphs its spit, a Stone Warden guards on a
rhythm, Storm Wolves circle for your flank. An ordinary encounter is a real choice:
sidestep a charge and the goat smashes rock and stuns itself; brace (`B`) to halve
the hit and counter; throw a stone (`T`) to knock a foe into scree or bramble;
break line of sight; trade blows; or retreat to better ground. The side panel names
the foe's intent and prices your options every turn.

## Run / play

No build step, no network. Either open `game/index.html` in desktop Chrome, or:

```sh
node serve.ts          # serves game/ on http://localhost:8080
```

Pick a mountain with `?seed=<anything>` (same seed, same pass, same quest).
Keys: arrows / WASD / vi-keys move and bump-attack, `.` wait, `B` brace,
`T` throw stone, `Shift+H` eat a ration, `?` help, `R` restart seed, `N` new seed.
Clicking a side of the map also steps that way.

## Layout

- `game/index.html` — page and styles; `game/src/world.js` — seeded nine-region pass,
  quest, gear gates, the changed return; `game/src/combat.js` — foe intents and the
  options they offer; `game/src/render.js` — map and panel; `game/src/main.js` —
  turns, terrain consequences, permadeath; `game/src/random.js` — seeded streams.
- `main.ts` — the hand-in program (Node 22, standard library only): copies `game/`
  and `screenshots/` to `/output` and writes `dossier.json` with the vendored
  make.fun library in `vendor/makefun-game.ts`, unchanged.
- `screenshots/` — four real renders of the game (`?shot=cover|encounter|return|end`),
  listed in `shots.json`. First by name is the cover.

Art credit: all art is original ASCII drawn in code for this bounty; no external
asset packs, fonts, or libraries are used. MIT licensed (see `LICENSE`).
