import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { build } from 'esbuild';

const require = createRequire(import.meta.url);
const root = fileURLToPath(new URL('../..', import.meta.url));

/** Loads main process code outside Electron. `stand` replaces packages, everything else is the real thing. */
export async function mainBundle(contents) {
  const code = (await build({
    stdin: { contents, resolveDir: root, loader: 'ts' }, bundle: true, platform: 'node', format: 'cjs', write: false, packages: 'external',
    plugins: [{ name: 'no-toast', setup: build => {
      build.onResolve({ filter: /markerToast$/ }, () => ({ path: 'toast', namespace: 'stand' }));
      build.onLoad({ filter: /.*/, namespace: 'stand' }, () => ({ contents: 'export const showMarkerToast = () => {};' }));
    } }]
  })).outputFiles[0].text;
  return (stand = {}) => {
    const module = { exports: {} };
    vm.runInThisContext(`(function (require, module, exports) {${code}\n})`)(name => stand[name] ?? require(name), module, module.exports);
    return module.exports;
  };
}

/** An ipcMain that lets a test call the handlers the way the window does. */
export function fakeIpc() {
  const handlers = {};
  const keep = (name, run) => { handlers[name] = run; };
  return { ipcMain: { handle: keep, on: keep }, call: (name, ...args) => Promise.resolve().then(() => handlers[name]({}, ...args)) };
}

export const settle = (ms = 10) => new Promise(resolve => setTimeout(resolve, ms));

export async function until(check, ms = 20000) {
  for (const end = Date.now() + ms; Date.now() < end; await settle(10)) if (check()) return;
  throw new Error(`Never happened: ${check}`);
}
