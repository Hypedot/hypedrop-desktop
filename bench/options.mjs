import { join } from 'node:path';

const PROFILES = {
  full: { warmup: 20, measure: 60, rest: 15, rounds: 3 },
  quick: { warmup: 10, measure: 30, rest: 5, rounds: 1 },
  check: { warmup: 5, measure: 12, rest: 2, rounds: 1 }
};

export const HELP = `HypeDrop recording benchmark

  node bench/run.mjs                     Full run, about 15 minutes
  node bench/run.mjs --quick             One round, about 3 minutes
  node bench/run.mjs --check             Only checks that everything works, about 1 minute

  --h264                                 Also test H.264 on the graphics card (experimental), about 10 minutes more
  --prototype "C:\\path\\recorder.exe"     Also test another recorder program. See the README
  --with-d                               Also test recording and replay together (experimental)
  --window "part of the title"           Use a real game window instead of the test scene
  --presentmon "C:\\path\\PresentMon.exe"  Measure the FPS of that game`;

export function parseOptions(args, documents) {
  let profile = 'full', withD = false, h264 = false, prototype = null, window = null, presentmon = null, help = false;
  for (let index = 0; index < args.length; index++) {
    const value = () => {
      const next = args[++index];
      if (!next || next.startsWith('--')) throw new Error(`${args[index - 1]} needs a value.`);
      return next;
    };
    if (args[index] === '--quick') profile = 'quick';
    else if (args[index] === '--check') profile = 'check';
    else if (args[index] === '--with-d') withD = true;
    else if (args[index] === '--h264') h264 = true;
    else if (args[index] === '--prototype') prototype = value();
    else if (args[index] === '--window') window = value();
    else if (args[index] === '--presentmon') presentmon = value();
    else if (args[index] === '--help') help = true;
    else throw new Error(`Unknown option: ${args[index]}`);
  }
  if (presentmon && !window) throw new Error('--presentmon only works together with --window.');
  return {
    help, profile, ...PROFILES[profile], modes: ['A', 'B', 'C', ...(withD ? ['D'] : []), ...(h264 ? ['E', 'F'] : []), ...(prototype ? ['G'] : [])], prototype,
    scene: !window, window, presentmon, bitrateKbps: 12000, output: join(documents, 'HypeDrop Benchmark')
  };
}
