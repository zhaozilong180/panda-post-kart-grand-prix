// main.ts — Make.fun packaging entry point.
//
// Copies game/ and screenshots/ into MAKEFUN_OUTPUT_DIR (default /output) and
// generates dossier.json via ./vendor/makefun-game.ts (provided by the
// organizer; intentionally not created in this project — vendor/ stays empty).
//
// NOTE: running this file before vendor/makefun-game.ts exists is expected to
// fail on the import; everything else in the project is independently runnable.
import { cpSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';

mkdirSync(outputDir, { recursive: true });
cpSync(join(here, 'game'), join(outputDir, 'game'), { recursive: true });
cpSync(join(here, 'screenshots'), join(outputDir, 'screenshots'), { recursive: true });

import { buildDossier } from './vendor/makefun-game.ts';
writeFileSync(
  join(outputDir, 'dossier.json'),
  buildDossier(outputDir, {
    text_max_bytes: 163840,
    screenshots: { max: 4, max_bytes: 262144 },
    game_max_files: 993,
    game_max_bytes: 50331648,
    game_path_max_bytes: 1000,
  }),
);
