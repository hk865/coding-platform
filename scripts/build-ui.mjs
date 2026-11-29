/**
 * Build the board shell into the Host's existing static directory.
 *
 * `src/ui/boot.ts` becomes `support.js` (the file every frozen board already
 * loads); each of the ten boards is copied byte-identical from its working
 * copy under `src/ui/boards/` when one exists, otherwise from the reference
 * directory, and `kit.css` from `src/web/styles/` (the new front end's copy).
 * `index.html` is the new workbench's (written by `vite build`, which runs
 * first and empties the directory), so this script no longer writes a board
 * list there. esbuild is already a dev dependency; nothing is added.
 *
 * An optional first argument names another output directory (a test builds
 * into its own temporary directory, so two builds never share one); without
 * it the output is the Host's `dist/app/public/workbench`.
 */
import { build } from 'esbuild';
import { existsSync } from 'node:fs';
import { cp, mkdir, readdir } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const boardsDir = join(root, 'docs/ui-reference/workbench-2026-10');
const workBoardsDir = join(root, 'src/ui/boards');
const outDir = process.argv[2] === undefined ? join(root, 'dist/app/public/workbench') : resolve(process.argv[2]);

const frozenBoards = (await readdir(boardsDir)).filter((name) => name.endsWith('.dc.html')).sort();
// The reference directory holds exactly the ten frozen boards; a working copy
// under `src/ui/boards/` only overlays one of them or adds a page after the
// freeze (Settings).
if (frozenBoards.length !== 10) {
  throw new Error(`expected 10 frozen .dc.html boards in ${boardsDir}, found ${frozenBoards.length}`);
}
const workingOnly = (await readdir(workBoardsDir))
  .filter((name) => name.endsWith('.dc.html') && !frozenBoards.includes(name)).sort();
const boards = [...frozenBoards, ...workingOnly].sort();

// A board with a working copy under `src/ui/boards/` is built from that copy;
// the remaining boards still come from the frozen reference directory.
const sources = new Map(boards.map((name) => {
  const workingCopy = join(workBoardsDir, name);
  return [name, existsSync(workingCopy) ? workingCopy : join(boardsDir, name)];
}));

await mkdir(outDir, { recursive: true });
await build({
  entryPoints: [join(root, 'src/ui/boot.ts')],
  bundle: true,
  format: 'iife',
  platform: 'browser',
  target: 'es2022',
  outfile: join(outDir, 'support.js'),
  logLevel: 'warning',
});
for (const name of boards) await cp(sources.get(name), join(outDir, name));
await cp(join(root, 'src/web/styles/kit.css'), join(outDir, 'kit.css'));

