// EMBERFALL hand-in (Node 22, standard library only).
//
// Copies this repository's game/ and screenshots/ to /output (or
// $MAKEFUN_OUTPUT_DIR outside the grader) and writes /output/dossier.json
// with buildDossier from vendor/makefun-game.ts, the summary the judge reads.
//
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
//
// The entry is plain static files: game/index.html opens in desktop Chrome
// and plays offline, and the screenshots are real renders of its own code.
// No network, no build step, nothing installed.

import { cpSync, existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildDossier,
  DossierError,
  type DossierCaps,
} from './vendor/makefun-game.ts';

const repoRoot = fileURLToPath(new URL('.', import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The scorer's own caps: 160 KiB of source text in the dossier, at most 4
// screenshots of 256 KiB each, game/ at most 993 entries and 48 MiB.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function fail(message: string): never {
  console.error(`main.ts: ${message}`);
  process.exit(1);
}

// A quick pre-flight with plain words, so a missing folder is obvious
// before buildDossier reports it in its own terms.
const gameDir = join(repoRoot, 'game');
const shotsDir = join(repoRoot, 'screenshots');
if (!existsSync(join(gameDir, 'index.html'))) {
  fail('game/index.html is missing: the page a browser opens is not there.');
}
if (!existsSync(shotsDir)) {
  fail('screenshots/ is missing: the entry needs 3 or 4 screenshots.');
}
const shotNames = readdirSync(shotsDir)
  .filter((name) => !name.startsWith('.') && statSync(join(shotsDir, name)).isFile())
  .sort();
if (shotNames.length < 3 || shotNames.length > 4) {
  fail(`screenshots/ holds ${shotNames.length} images, the entry needs 3 or 4.`);
}
for (const name of shotNames) {
  const bytes = statSync(join(shotsDir, name)).size;
  if (bytes > 262144) fail(`screenshots/${name} is ${bytes} bytes, over the 256 KiB cap.`);
}

mkdirSync(outDir, { recursive: true });
cpSync(gameDir, join(outDir, 'game'), { recursive: true });
mkdirSync(join(outDir, 'screenshots'), { recursive: true });
cpSync(shotsDir, join(outDir, 'screenshots'), { recursive: true });

try {
  const dossier = buildDossier(outDir, caps);
  writeFileSync(join(outDir, 'dossier.json'), dossier);
} catch (err) {
  if (err instanceof DossierError) {
    fail(`no dossier.json written: ${err.message}`);
  }
  throw err;
}

const dossierBytes = statSync(join(outDir, 'dossier.json')).size;
console.log(
  `EMBERFALL handed in: game/ + ${shotNames.length} screenshots (${shotNames.join(', ')}) + dossier.json (${dossierBytes} bytes) -> ${outDir}`,
);
