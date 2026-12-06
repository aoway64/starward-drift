// Starward Drift — entry program.
// Hands the game in: copies game/ and screenshots/ from this repository
// into the output directory and writes dossier.json there, built with the
// kit's own buildDossier so the gate rebuilds byte-identical bytes.
import { cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const repoRoot = dirname(fileURLToPath(import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The competition's dossier caps: 160 KiB of source text, at most four
// screenshots of at most 256 KiB each, game/ within 993 entries / 48 MiB.
const dossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function copyTree(name: string): void {
  const from = join(repoRoot, name);
  if (!existsSync(from)) throw new Error(`missing ${name}/ in repository`);
  cpSync(from, join(outputDir, name), { recursive: true });
}

function main(): void {
  mkdirSync(outputDir, { recursive: true });
  copyTree('game');
  copyTree('screenshots');
  const dossier = buildDossier(outputDir, dossierCaps);
  const dossierPath = join(outputDir, 'dossier.json');
  writeFileSync(dossierPath, dossier);
  // Read it back: a hand-in that cannot be re-read is not a hand-in.
  const written = readFileSync(dossierPath);
  if (!written.equals(Buffer.from(dossier))) {
    throw new Error('dossier.json read-back does not match the built dossier');
  }
  console.log(`starward-drift: dossier.json ${dossier.byteLength} bytes, verified`);
}

main();
