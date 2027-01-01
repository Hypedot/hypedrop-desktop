/** Turns the measurements into report.json and report.html. */
import { median } from './analyze.mjs';
import { unavailable } from './metrics.mjs';

export const MODES = {
  A: { name: 'Game only', inApp: true, hardware: false },
  B: { name: 'Recording', inApp: true, hardware: false },
  C: { name: 'Replay buffer', inApp: true, hardware: false },
  D: { name: 'Recording + replay', inApp: false, hardware: false },
  E: { name: 'Recording, H.264 test', inApp: false, hardware: true },
  F: { name: 'Replay buffer, H.264 test', inApp: false, hardware: true },
  G: { name: 'Recording, prototype', inApp: false, hardware: false }
};
/** Below this share of its time, the graphics card's encoder did not do the work. */
export const ENCODER_IN_USE = 0.5;

/** Changes the order every round, so no mode always runs on the warmest computer. */
export const runOrder = (modes, rounds) =>
  Array.from({ length: rounds }, (_, round) => modes.map((_, index) => modes[(index + round) % modes.length]));

const NO_FILE = 'Nothing is recorded in this mode';
// key, label, unit, decimals, show the difference from A
const DURING = [
  ['systemCpu', 'Whole PC: CPU', '%', 1, true],
  ['systemMemory', 'Whole PC: memory in use', 'MB', 0, true],
  ['systemGpu', 'Whole PC: GPU, busiest engine', '%', 1, true],
  ['systemEncode', 'Whole PC: GPU video encoder', '%', 1, true],
  ['recorderCpu', 'Recorder with child processes: CPU', '%', 1, true],
  ['recorderMemory', 'Recorder with child processes: memory', 'MB', 0, true],
  ['recorderGpu', 'Recorder with child processes: GPU', '%', 1, true],
  ['recorderEncode', 'Recorder: GPU video encoder', '%', 1, true],
  ['gameFps', 'Game FPS', 'fps', 1, true],
  ['gameLow', 'Game FPS, slowest 1%', 'fps', 1, true],
  ['gameTime99', 'Time per game frame, 99% are faster', 'ms', 1, true],
  ['gameStutters', 'Stutters: game frames that took over twice as long as usual', '%', 2, true]
];
const SAVE = [
  ['saveFps', 'Game FPS', 'fps', 1],
  ['saveLow', 'Game FPS, slowest 1%', 'fps', 1],
  ['saveTime99', 'Time per game frame, 99% are faster', 'ms', 1],
  ['saveStutters', 'Stutters: game frames that took over twice as long as usual', '%', 2]
];
const FILE = [
  ['fps', 'Recording FPS', 'fps', 1],
  ['uniqueFps', 'Recording FPS, different pictures only', 'fps', 1],
  ['dropped', 'Dropped frames', '', 0],
  ['droppedPercent', 'Dropped frames, share', '%', 2],
  ['longestGapMs', 'Longest pause between frames', 'ms', 0],
  ['gap99Ms', 'Time between recorded frames, 99% are shorter', 'ms', 1],
  ['startMs', 'Delay from asking for a recording to its first picture', 'ms', 0],
  ['behindMs', 'Delay from the screen to the app, newest picture', 'ms', 0],
  ['rawMbPerMinute', 'Raw file size per minute', 'MB', 1],
  ['syncOffset', 'Sound offset (positive: sound is late)', 'ms', 0],
  ['syncDrift', 'Sound drift from start to end', 'ms', 0],
  ['syncJitter', 'Sound offset variation', 'ms', 0]
];
const EXPORT = [
  ['exportSeconds', 'Conversion time', 's', 1],
  ['exportSpeed', 'Conversion time per minute of video', 's', 1],
  ['exportCpu', 'Recorder with child processes: CPU during conversion', '%', 1],
  ['exportCpuSeconds', 'Processor time used', 's', 1],
  ['exportMemoryPeak', 'Highest memory during conversion', 'MB', 0],
  ['exportGpu', 'Recorder with child processes: GPU during conversion', '%', 1],
  ['exportEncode', 'GPU video encoder during conversion', '%', 1],
  ['mp4MbPerMinute', 'MP4 size per minute', 'MB', 1]
];

export function summarize(cases, modes) {
  const result = {};
  for (const mode of modes) {
    result[mode] = {};
    const runs = cases.filter(item => item.mode === mode);
    for (const [key] of [...DURING, ...SAVE, ...FILE, ...EXPORT]) {
      const cells = runs.map(item => item.metrics?.[key] || unavailable(item.failed ? `The run failed: ${item.failed}` : mode === 'A' ? NO_FILE : 'Not measured'));
      const values = cells.filter(cell => typeof cell.value === 'number' && Number.isFinite(cell.value)).map(cell => cell.value);
      result[mode][key] = values.length
        ? { value: median(values), low: Math.min(...values), high: Math.max(...values), rounds: values.length, of: runs.length }
        : unavailable(cells.find(cell => cell.unavailable)?.unavailable || 'Not measured');
    }
  }
  for (const [key, , , , compare] of DURING) {
    if (!compare) continue;
    for (const mode of modes) {
      if (mode === 'A' || !result[mode][key].rounds || !result.A?.[key].rounds) continue;
      result[mode][key].change = result[mode][key].value - result.A[key].value;
    }
  }
  return result;
}

/** Why the test scene cannot be measured right now, or null. It must show every pixel, because its numbers are at the edge. */
export function sceneProblem(state) {
  if (!state) return 'The test scene stopped reporting.';
  if (state.lost) return 'The graphics driver stopped drawing the test scene. Restart the computer or update the driver.';
  if (state.shown === false) return 'The test scene is hidden or minimized.';
  if (state.page && (state.page[0] !== 1920 || state.page[1] !== 1080 || state.page[2] !== 1)) {
    return `Windows shows the test scene at ${state.page[0]}x${state.page[1]}${state.page[2] === 1 ? '' : ` with ${Math.round(state.page[2] * 100)}% zoom`} instead of 1920x1080, so part of it is missing.`;
  }
  return null;
}

/** Without these a run does not answer what the benchmark is for. The other numbers depend on the PC and may be missing. */
const ESSENTIAL_ALWAYS = ['systemCpu', 'systemMemory', 'recorderCpu', 'recorderMemory'];
const ESSENTIAL_FILE = ['fps', 'dropped', 'rawMbPerMinute', 'exportSeconds', 'mp4MbPerMinute'];
const ESSENTIAL_SCENE = ['syncOffset', 'syncDrift'];

/** Every essential number that is missing in any round, in words. Empty when the run is complete. */
export function findMissing({ options, cases }) {
  const names = Object.fromEntries([...DURING, ...SAVE, ...FILE, ...EXPORT].map(([key, label]) => [key, label]));
  const reasons = new Map();
  for (const mode of options.modes) {
    const runs = cases.filter(item => item.mode === mode);
    if (runs.length < options.rounds) reasons.set(`${mode}|run`, { text: `${MODES[mode].name}: only ${runs.length} of ${options.rounds} rounds ran`, rounds: [] });
    for (const item of runs) {
      const add = (key, text) => {
        const id = `${mode}|${key}|${text}`;
        if (!reasons.has(id)) reasons.set(id, { text: `${MODES[mode].name}: ${text}`, rounds: [] });
        reasons.get(id).rounds.push(item.round);
      };
      if (item.failed) { add('failed', `the run failed. ${item.failed}`); continue; }
      const keys = [...ESSENTIAL_ALWAYS, ...(options.scene ? ['gameFps'] : []), ...(mode === 'A' ? [] : [...ESSENTIAL_FILE.filter(key => mode !== 'G' || !['exportSeconds', 'mp4MbPerMinute'].includes(key)), ...(options.scene ? ESSENTIAL_SCENE : [])])];
      for (const key of keys) {
        const metric = item.metrics?.[key];
        if (!Number.isFinite(metric?.value)) add(key, `${names[key]}. ${metric?.unavailable || 'Not measured'}`);
      }
    }
  }
  return [...reasons.values()].map(({ text, rounds }) => (options.rounds > 1 && rounds.length ? `${text} (round ${rounds.join(', ')})` : text));
}

/** Things that make the numbers less trustworthy. */
export function findWarnings({ options, environment, cases, summary }) {
  const list = [];
  if (options.profile !== 'full') list.push(`This was a ${options.profile} run. Do not use it to compare computers or versions.`);
  if (environment.onBattery) list.push('The computer was running on battery, which slows it down.');
  const multiple = environment.displayHz / 60;
  if (environment.displayHz && Math.abs(multiple - Math.round(multiple)) > 0.02) {
    list.push(`The screen runs at ${environment.displayHz} Hz, which is not a multiple of 60. Some frames will be uneven in every mode. Set it to 60, 120 or 240 Hz for the best comparison.`);
  }
  if (environment.sourceChanged) list.push('The source code has local changes, so this is not exactly the version named here.');
  for (const item of cases.filter(entry => entry.failed)) list.push(`Round ${item.round}, ${MODES[item.mode].name}: failed. ${item.failed}`);
  for (const [mode, metrics] of Object.entries(summary)) {
    const cpu = metrics.systemCpu;
    if (cpu.rounds > 1 && cpu.high - cpu.low > Math.max(5, cpu.value * 0.25)) {
      list.push(`${MODES[mode].name}: whole-PC CPU varied from ${cpu.low.toFixed(0)}% to ${cpu.high.toFixed(0)}% between rounds. Something else may have been running.`);
    }
    if (options.scene && metrics.gameFps.rounds && metrics.gameFps.low < 57) {
      list.push(`${MODES[mode].name}: the test scene itself fell to ${metrics.gameFps.low.toFixed(0)} FPS.`);
    }
  }
  return list;
}

const escape = text => String(text ?? '').replace(/[&<>"']/g, letter => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[letter]);
const number = (value, decimals) => value.toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });

function cell(metric, unit, decimals) {
  if (metric.unavailable) return `<td class="none">Unavailable<small>${escape(metric.unavailable)}</small></td>`;
  const suffix = unit ? ` ${unit}` : '';
  const notes = [];
  if (metric.rounds > 1) notes.push(`${number(metric.low, decimals)} to ${number(metric.high, decimals)}`);
  if (metric.rounds < metric.of) notes.push(`${metric.rounds} of ${metric.of} rounds`);
  if (metric.change !== undefined) notes.push(`<b>${metric.change >= 0 ? '+' : '−'}${number(Math.abs(metric.change), decimals)}${unit === '%' ? ' points' : suffix} from A</b>`);
  return `<td>${number(metric.value, decimals)}${suffix}${notes.length ? `<small>${notes.join('<br>')}</small>` : ''}</td>`;
}

function table(rows, modes, summary) {
  const head = modes.map(mode => `<th>${mode}. ${escape(MODES[mode].name)}${MODES[mode].inApp ? '' : '<small>Experimental, not in the app</small>'}</th>`).join('');
  const body = rows.map(([key, label, unit, decimals]) =>
    `<tr><th>${escape(label)}</th>${modes.map(mode => cell(summary[mode][key], unit, decimals)).join('')}</tr>`).join('\n');
  return `<div class="scroll"><table><thead><tr><th></th>${head}</tr></thead><tbody>${body}</tbody></table></div>`;
}

const list = items => `<ul>${items.map(item => `<li>${escape(item)}</li>`).join('')}</ul>`;

export function renderHtml(report) {
  const { options, environment, summary, warnings, differences, breakdown, missing = [] } = report;
  const recorded = options.modes.filter(mode => mode !== 'A');
  const facts = [
    ['HypeDrop', `${environment.appVersion} (${environment.commit})`], ['Date', environment.date], ['Windows', environment.system],
    ['Processor', `${environment.cpu}, ${environment.cores} threads`], ['Graphics', environment.gpus?.join(', ') || 'Unavailable'],
    ['Memory', `${environment.memoryGb} GB`], ['Screen', environment.displayHz ? `${environment.display}, ${environment.displayHz} Hz` : environment.display],
    ['Picture', options.scene ? 'Built-in test scene' : 'A game window chosen by the user'],
    ['Settings', `1080p60, ${options.bitrateKbps / 1000} Mbps`],
    ['Recorded as', environment.recordedAs || 'Unavailable'], ['Converted with', environment.convertedWith || 'Unavailable'],
    ['Each measurement', `${options.measure} s after ${options.warmup} s of warm-up, ${options.rounds} ${options.rounds === 1 ? 'round' : 'rounds'}`]
  ];
  const parts = recorded.filter(mode => breakdown[mode]?.length).map(mode => `<h3>${mode}. ${escape(MODES[mode].name)}</h3>
<div class="scroll"><table><thead><tr><th>Process</th><th>CPU</th><th>Memory</th></tr></thead><tbody>${breakdown[mode]
    .map(item => `<tr><th>${escape(item.label)}</th><td>${number(item.cpu, 1)} %</td><td>${number(item.memoryMb, 0)} MB</td></tr>`).join('')}</tbody></table></div>`).join('\n');
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${missing.length ? 'Incomplete: ' : ''}HypeDrop recording benchmark</title>
<style>
  :root { color-scheme: dark; }
  body { margin: 0 auto; max-width: 1180px; padding: 40px 24px 80px; background: #040A26; color: #F6F8FF; font: 15px/1.5 'Segoe UI Variable Text', 'Segoe UI', system-ui, sans-serif; }
  h1 { font-size: 34px; line-height: 1.15; margin: 0 0 8px; } h2 { margin: 52px 0 6px; font-size: 22px; } h3 { margin: 26px 0 8px; font-size: 16px; }
  p, li { color: #BBC5EE; max-width: 76ch; } .scroll { overflow-x: auto; margin-top: 14px; }
  table { border-collapse: collapse; width: 100%; } th, td { padding: 11px 16px 11px 0; text-align: left; vertical-align: top; border-bottom: 1px solid #1B2658; }
  tbody th { font-weight: 500; width: 30%; } td { font-variant-numeric: tabular-nums; font-size: 17px; } small { display: block; font-size: 12.5px; line-height: 1.4; font-weight: 400; color: #A0ACDC; }
  small b { font-weight: 600; color: #F6F8FF; } .none { font-size: 14px; color: #A0ACDC; } .warn { padding: 4px 20px; border-radius: 12px; background: #2A2140; } .warn li { color: #FFDDA0; }
  .incomplete { margin-bottom: 14px; padding: 18px 20px 6px; background: #4A1230; } .incomplete h2 { margin: 0; }
  dl { display: grid; grid-template-columns: max-content 1fr; gap: 6px 24px; margin-top: 16px; } dt { color: #A0ACDC; } dd { margin: 0; }
</style></head><body>
<h1>Recording benchmark</h1>
<p>Each number is the middle result of all rounds, with the lowest and highest below it. This file and the measurements stay on this computer.</p>
${missing.length ? `<div class="warn incomplete"><h2>Incomplete: do not use this result</h2><p>These essential measurements are missing:</p>${list(missing)}</div>` : ''}
${warnings.length ? `<div class="warn">${list(warnings)}</div>` : ''}
<h2>While playing</h2>
<p>The cost during the game. Converting the video afterwards is not part of these numbers.</p>
${table(DURING, options.modes, summary)}
<h2>Saving a clip while playing</h2>
<p>The game keeps running while the clip is saved and converted. Compare these with the same numbers above.</p>
${table(SAVE, recorded, summary)}
<h2>The recorded video</h2>
<p>Measured in the raw recording, before conversion.${options.scene ? '' : ' Dropped frames are <b>estimated</b> from pauses, because a real game has no frame numbers.'}${options.modes.includes('C') ? ' For the replay buffer, this is the saved replay.' : ''}</p>
${table(FILE, options.modes, summary)}
<h2>After recording: converting to MP4</h2>
<p>This happens once, when a recording stops or a replay is saved. The replay buffer keeps running meanwhile, as in the app.</p>
${table(EXPORT, recorded, summary)}
<h2>Where the recorder's cost comes from</h2>
<p>All processes the recorder starts, during the measured time.</p>
${parts || '<p>Unavailable. Windows did not return process data.</p>'}
<h2>Differences from the real app</h2>
${list(differences)}
<h2>This computer</h2>
<dl>${facts.map(([name, value]) => `<dt>${escape(name)}</dt><dd>${escape(value)}</dd>`).join('')}</dl>
</body></html>`;
}

/** The conditions under which the benchmark is not the app. Shown in the report and explained in the README. */
export const DIFFERENCES = [
  'The interface is not running. Its own CPU, GPU and memory use is not included. The app hides its preview while a game is in front, so no preview is missing here.',
  'The small recording timer that the app shows over the game is not shown.',
  'No microphone is recorded. The app mixes one in and runs a noise gate on it.',
  'The countdown, the sounds and saving Auto-Clips are off. The Auto-Clips loudness check still runs with the replay buffer.',
  'The test window is chosen directly instead of through game detection.',
  'In "Game only", an idle recorder window is open, like the app waiting in the background.',
  '"Recording + replay" cannot happen in the app: it stops the replay buffer while recording.',
  'The sound offset includes the delay of the test scene itself (sound output and one screen refresh). Compare it between modes and computers instead of reading it as an exact value.'
];
