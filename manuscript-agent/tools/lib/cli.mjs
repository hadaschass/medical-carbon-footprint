import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

/** Parse "--flag value" and "--flag" options; everything else is positional. */
export function parseArgs(argv) {
  const pos = [];
  const opts = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const [k, v] = a.slice(2).split('=');
      if (v !== undefined) opts[k] = v;
      else if (argv[i + 1] !== undefined && !argv[i + 1].startsWith('--')) opts[k] = argv[++i];
      else opts[k] = true;
    } else pos.push(a);
  }
  return { pos, opts };
}

/** A project is given by slug (projects/<slug>) or by path. */
export function resolveProject(arg) {
  if (!arg) throw new Error('Give a project slug (a folder in projects/) or a path to one.');
  const candidates = [path.resolve(arg), path.join(ROOT, 'projects', arg)];
  const dir = candidates.find((d) => fs.existsSync(path.join(d, 'manuscript.config.json')));
  if (!dir) throw new Error(`No project "${arg}": expected ${path.join('projects', arg, 'manuscript.config.json')}`);
  return dir;
}

export function fail(e) {
  console.error(`error: ${e.message || e}`);
  process.exit(2);
}
