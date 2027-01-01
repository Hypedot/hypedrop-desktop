import { join } from 'node:path';

const PROFILES = {
  full: { warmup: 20, measure: 60, rest: 15, rounds: 3 },
  quick: { warmup: 10, measure: 30, rest: 5, rounds: 1 },
  check: { warmup: 5, measure: 12, rest: 2, rounds: 1 }
};

export const HELP = `Bragbolt recording benchmark

  node bench/run.mjs                     Full run, about 15 minutes
  node bench/run.mjs --quick             One round, about 3 minutes
  node bench/run.mjs --check             Only checks that everything works, about 1 minute

  --with-d                               Also test recording and replay together (experimental)
  --window "part of the title"           Use a real game window instead of the test scene
  --presentmon "C:\\path\\PresentMon.exe"  Measure the FPS of that game`;

export function parseOptions(args, documents) {
  let profile = 'full', withD = false, window = null, presentmon = null, help = false;
  for (let index = 0; index < args.length; index++) {
    const value = () => {
      const next = args[++index];
      if (!next || next.startsWith('--')) throw new Error(`${args[index - 1]} needs a value.`);
      return next;
    };
    if (args[index] === '--quick') profile = 'quick';
    else if (args[index] === '--check') profile = 'check';
    else if (args[index] === '--with-d') withD = true;
    else if (args[index] === '--window') window = value();
    else if (args[index] === '--presentmon') presentmon = value();
    else if (args[index] === '--help') help = true;
    else throw new Error(`Unknown option: ${args[index]}`);
  }
  if (presentmon && !window) throw new Error('--presentmon only works together with --window.');
  return {
    help, profile, ...PROFILES[profile], modes: withD ? ['A', 'B', 'C', 'D'] : ['A', 'B', 'C'],
    scene: !window, window, presentmon, bitrateKbps: 12000, output: join(documents, 'Bragbolt Benchmark')
  };
}
