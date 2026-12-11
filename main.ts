// When the Mountain Calls: The ASCII Roguelike — hand-in program (Node 22, stdlib only).
// The game itself is the static site under game/ (open game/index.html in desktop Chrome,
// no network, no build step). This program copies game/ and screenshots/ beside this file
// into /output and writes /output/dossier.json with make.fun's vendored game library,
// unchanged, exactly as the gate rebuilds it. Locally:  node serve.ts  to play, and
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// to rehearse the hand-in. Both grader runs write the same bytes: the copy is verbatim
// and buildDossier is deterministic for a given tree.
import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';
import type { DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The scorer's caps: only text_max_bytes shapes the dossier bytes; the rest make this
// program refuse exactly what the gate would refuse, so a local run surfaces it early.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
  console.log('handed in: game/ + screenshots/ + dossier.json -> ' + out);
} catch (err) {
  // The grader keeps a run's output from us, so name the refusal plainly for local runs.
  console.error('dossier refused:', err instanceof Error ? err.message : String(err));
  process.exitCode = 1;
}
