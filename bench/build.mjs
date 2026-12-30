/** Bundles the benchmark into a temporary folder. Used by run.mjs and by the tests. */
import { build } from 'esbuild';
import { readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { encodeFrameId, LAYOUT } from './analyze.mjs';

export const root = join(dirname(fileURLToPath(import.meta.url)), '..');

/**
 * captureActions.tsx takes two constants from liveStudioActions.tsx, which also imports interface components and the
 * account client. Those are replaced by empty modules: the recorder never uses them, and no account is contacted.
 */
const withoutInterface = {
  name: 'without-interface',
  setup(builder) {
    builder.onResolve({ filter: /^\.\/components\/|\/supabase$|^lucide-react$/ }, args => ({ path: args.path, namespace: 'empty' }));
    builder.onLoad({ filter: /.*/, namespace: 'empty' }, () => ({ contents: 'module.exports = {};', loader: 'js' }));
  }
};

export async function buildRecorder(outfile) {
  await build({
    entryPoints: [join(root, 'bench/recorder.ts')], outfile, bundle: true, platform: 'browser', format: 'iife', target: 'chrome130',
    jsx: 'automatic', plugins: [withoutInterface], logLevel: 'error', logOverride: { 'import-is-undefined': 'silent' }
  });
}

export async function buildBenchmark(dir) {
  await buildRecorder(join(dir, 'recorder.js'));
  // The app's own bridge between page and main process.
  await build({ entryPoints: [join(root, 'src/preload/index.ts')], outfile: join(dir, 'preload.js'), bundle: true, platform: 'node', format: 'cjs', external: ['electron'], logLevel: 'error' });
  await build({ entryPoints: [join(root, 'bench/main.ts')], outfile: join(dir, 'main.cjs'), bundle: true, platform: 'node', format: 'cjs', packages: 'external', logLevel: 'error' });
  writeFileSync(join(dir, 'recorder.html'), '<!doctype html><meta charset="utf-8"><title>Benchmark recorder</title><body><script src="recorder.js"></script></body>');
  writeFileSync(join(dir, 'scene.html'), readFileSync(join(root, 'bench/scene.html'), 'utf8')
    .replace('__LAYOUT__', () => JSON.stringify(LAYOUT)).replace('__ENCODE__', () => encodeFrameId.toString()));
  return join(dir, 'main.cjs');
}
