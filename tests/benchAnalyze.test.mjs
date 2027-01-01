import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { analyzeRecording, decodeFrameId, delayStats, encodeFrameId, findBeeps, frameStats, LAYOUT, shownAt } from '../bench/analyze.mjs';
import { frameTimeStats, gameFps, gpuUsage, parseSample, processTree, processUsage, samplerScript, systemUsage } from '../bench/metrics.mjs';

const require = createRequire(import.meta.url);
const tools = { ffmpeg: require('ffmpeg-static'), ffprobe: require('ffprobe-static').path };
const WIDTH = 640, HEIGHT = 360, SECONDS = 14, FIRST_ID = 1000;

/** Makes a recording like the app's (VP8 and Opus in WebM) with exactly known faults. */
async function makeRecording(dir, name, { drop = [], soundDelay = 0, drift = 0, sound = true, numbers = true, cutBottom = 0 }) {
  const rate = 48000, audio = new Float32Array(rate * SECONDS);
  for (let frame = 0; frame < SECONDS * 60; frame++) {
    if ((FIRST_ID + frame) % LAYOUT.syncEvery) continue;
    const start = Math.round((frame / 60 + soundDelay + drift * (frame / 60 / SECONDS)) * rate);
    for (let index = 0; index < rate * 0.05 && start + index < audio.length; index++) audio[start + index] = 0.4 * Math.sin((2 * Math.PI * LAYOUT.beepHz * index) / rate);
  }
  const wav = join(dir, `${name}.raw`), file = join(dir, `${name}.webm`);
  writeFileSync(wav, Buffer.from(audio.buffer));
  const select = drop.length ? `select='not(${drop.map(([from, to]) => `between(n,${from},${to})`).join('+')})'` : 'null';
  const child = spawn(tools.ffmpeg, ['-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'gray', '-s', `${WIDTH}x${HEIGHT}`, '-r', '60', '-i', '-',
    ...(sound ? ['-f', 'f32le', '-ar', String(rate), '-ac', '1', '-i', wav] : []),
    '-vf', `${select}${cutBottom ? `,crop=iw:ih-${cutBottom}:0:0,scale=${WIDTH}:${HEIGHT}` : ''},format=yuv420p`, '-fps_mode', 'vfr', '-c:v', 'libvpx', '-deadline', 'realtime', '-cpu-used', '8', '-b:v', '3M', ...(sound ? ['-c:a', 'libopus'] : []), file],
  { stdio: ['pipe', 'ignore', 'inherit'] });
  const closed = once(child, 'close');
  const cellWidth = WIDTH * LAYOUT.width, top = HEIGHT - Math.round(HEIGHT * LAYOUT.height);
  for (let frame = 0; frame < SECONDS * 60; frame++) {
    const picture = Buffer.alloc(WIDTH * HEIGHT);
    for (let y = 0; y < HEIGHT; y++) for (let x = 0; x < WIDTH; x++) picture[y * WIDTH + x] = ((x + frame * 3) ^ (y + frame)) & 0xff;
    if (numbers) encodeFrameId(FIRST_ID + frame).forEach((bit, index) => {
      for (let y = top; y < HEIGHT; y++) picture.fill(bit * 255, y * WIDTH + index * cellWidth, y * WIDTH + (index + 1) * cellWidth);
    });
    if (!child.stdin.write(picture)) await once(child.stdin, 'drain');
  }
  child.stdin.end();
  assert.equal((await closed)[0], 0);
  return file;
}

test('frame numbers survive a round trip and damage is noticed', () => {
  for (const id of [0, 1, 119, 120, 65535, 1048575]) assert.equal(decodeFrameId(encodeFrameId(id).map(bit => bit * 255)), id);
  assert.equal(decodeFrameId(Array(24).fill(0)), null, 'black is not frame 0');
  assert.equal(decodeFrameId(Array(24).fill(255)), null, 'white is not a frame');
  const damaged = encodeFrameId(777).map(bit => bit * 255);
  damaged[5] = 255 - damaged[5];
  assert.equal(decodeFrameId(damaged), null);
});

test('recordings with known faults', { timeout: 180000 }, async context => {
  const dir = mkdtempSync(join(tmpdir(), 'bench-test-'));
  try {
    await context.test('a clean recording has no dropped frames', async () => {
      const { frames, sync } = await analyzeRecording(tools, await makeRecording(dir, 'clean', {}), { scene: true, from: 1, to: 13 });
      assert.equal(frames.dropped.value, 0);
      assert.ok(Math.abs(frames.fps.value - 60) < 0.2, `fps ${frames.fps.value}`);
      assert.ok(Math.abs(sync.offsetMs.value) < 12, `offset ${sync.offsetMs.value}`);
      assert.ok(Math.abs(sync.driftMs.value) < 5);
    });
    await context.test('exactly the missing frames are counted', async () => {
      // 1 + 5 + 30 inside the measured time, and 20 outside it.
      const file = await makeRecording(dir, 'drops', { drop: [[200, 200], [300, 304], [500, 529], [810, 829]], soundDelay: 0.08 });
      const { frames, sync } = await analyzeRecording(tools, file, { scene: true, from: 1, to: 13 });
      assert.equal(frames.dropped.value, 36);
      assert.ok(Math.abs(frames.longestGapMs.value - 31 * 1000 / 60) < 3, `gap ${frames.longestGapMs.value}`);
      assert.ok(Math.abs(frames.fps.value - (720 - 36) / 12) < 0.3, `fps ${frames.fps.value}`);
      assert.ok(Math.abs(sync.offsetMs.value - 80) < 12, `offset ${sync.offsetMs.value}`);
    });
    await context.test('drifting sound is found', async () => {
      const { sync } = await analyzeRecording(tools, await makeRecording(dir, 'drift', { drift: 0.14 }), { scene: true, from: 0, to: 14 });
      assert.ok(sync.driftMs.value > 80 && sync.driftMs.value < 140, `drift ${sync.driftMs.value}`);
    });
    await context.test('only the end of a replay is measured', async () => {
      const file = await makeRecording(dir, 'replay', { drop: [[60, 359]] }); // the gap between header and buffer
      const { frames } = await analyzeRecording(tools, file, { scene: true, last: 7 });
      assert.equal(frames.dropped.value, 0);
    });
    await context.test('a scene cut off by the taskbar is not blamed on the sound', async () => {
      // On a 1080p Windows 11 screen the window became 1920x1032, without the row of numbers at the bottom.
      const { frames, sync, picture } = await analyzeRecording(tools, await makeRecording(dir, 'taskbar', { cutBottom: 16 }), { scene: true, from: 1, to: 13 });
      assert.equal(picture.readable, 0);
      assert.ok(picture.beeps > 5, 'the sound itself was recorded');
      assert.match(frames.dropped.unavailable, /could not be read/);
      assert.match(sync.offsetMs.unavailable, /frame numbers/);
      assert.ok(frames.fps.value > 59);
    });
    await context.test('missing PC sound is named as the reason', async () => {
      const file = await makeRecording(dir, 'nosound', { soundDelay: 99 }); // a silent track, as the app's mixer makes
      const { sync } = await analyzeRecording(tools, file, { scene: true, from: 1, to: 13, pcSound: false });
      assert.match(sync.offsetMs.unavailable, /did not provide the PC sound/);
    });
    await context.test('what cannot be measured says why', async () => {
      const file = await makeRecording(dir, 'silent', { sound: false, numbers: false, drop: [[300, 309]] });
      const scene = await analyzeRecording(tools, file, { scene: true, from: 1, to: 13 });
      assert.match(scene.frames.dropped.unavailable, /could not be read/);
      assert.match(scene.sync.offsetMs.unavailable, /no sound/);
      const game = await analyzeRecording(tools, file, { scene: false, from: 1, to: 13 });
      assert.equal(game.frames.estimated, true);
      assert.equal(game.frames.dropped.value, 10);
      assert.match(game.sync.offsetMs.unavailable, /real game/);
    });
  } finally {
    rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
});

test('repeated pictures do not count as recorded motion', () => {
  const times = Array.from({ length: 600 }, (_, index) => index / 60);
  const stats = frameStats(times, times.map((_, index) => 500 + Math.floor(index / 2)));
  assert.ok(Math.abs(stats.fps.value - 60) < 0.1);
  assert.ok(Math.abs(stats.uniqueFps.value - 30) < 0.2);
});

test('silence has no beeps', () => assert.deepEqual(findBeeps(new Float32Array(48000)), []));

const entry = (pid, parent, cpuSec, name, born = 1000, memory = 1048576) => ({ pid, parent, cpuSec, name, born, memory });
const at = (t, processes) => ({ kind: 'processes', t, processes });

test('child processes are included and unrelated ones are not', () => {
  const processes = [entry(1, 0, 0, 'explorer.exe'), entry(10, 1, 0, 'electron.exe'), entry(11, 10, 0, 'electron.exe'), entry(12, 11, 0, 'ffmpeg.exe'),
    entry(20, 10, 0, 'scene'), entry(21, 20, 0, 'scene child'), entry(30, 10, 0, 'older, reused number', 1)];
  // 30 is older than its "parent", so Windows gave the parent's number to a new process.
  processes[1].born = 5000; processes[2].born = 6000; processes[3].born = 7000; processes[4].born = 6000;
  assert.deepEqual([...processTree(processes, 10, [20])].sort((a, b) => a - b), [10, 11, 12]);
});

test('processor time is added up over the tree, including processes that start later', () => {
  const samples = [0, 1000, 2000, 3000, 4000].map((t, index) => at(t, [
    entry(10, 1, index * 0.4, 'electron.exe'), entry(11, 10, 5 + index * 0.4, 'electron.exe'),
    ...(index >= 2 ? [entry(12, 10, (index - 1) * 1, 'ffmpeg.exe', 2500)] : [])
  ]));
  const usage = processUsage(samples, { root: 10, excluded: [], labels: { 10: 'Main process', 11: 'GPU process' }, cores: 4, from: 0, to: 4000 });
  assert.ok(Math.abs(usage.cpuSeconds.value - (1.6 + 1.6 + 3)) < 1e-9);
  assert.ok(Math.abs(usage.cpu.value - (6.2 / 4 / 4) * 100) < 1e-9);
  assert.equal(usage.memoryPeakMb.value, 3);
  assert.deepEqual(usage.breakdown.map(item => item.label), ['ffmpeg.exe', 'Main process', 'GPU process']);
});

test('Windows counter lines are read', () => {
  const cpu = parseSample('P|5000|10,1,20000000,2097152,900,electron.exe;11,10,5000000,1048576,950,ffmpeg.exe\r');
  assert.deepEqual(cpu.processes[0], { pid: 10, parent: 1, cpuSec: 2, memory: 2097152, born: 900, name: 'electron.exe' });
  const lines = [1000, 2000, 3000].map(t => parseSample(
    `G|${t}|90|pid_10_luid_0x00000000_0x0000CAFE_phys_0_eng_0_engtype_3D=20;pid_99_luid_0x00000000_0x0000CAFE_phys_0_eng_0_engtype_3D=50;pid_10_luid_0x00000000_0x0000CAFE_phys_0_eng_5_engtype_VideoEncode=12`));
  const all = gpuUsage(lines, { from: 0, to: 4000 });
  assert.equal(all.gpu.value, 70);
  assert.equal(all.encode.value, 12);
  assert.equal(gpuUsage(lines, { from: 0, to: 4000, pidsAt: () => new Set([10]) }).gpu.value, 20);
  assert.equal(parseSample('X|G|Invalid class').message, 'Invalid class');
  assert.equal(parseSample(''), null);
});

test('an idle graphics card is 0, a silent driver is unavailable', () => {
  const idle = [1000, 2000, 3000].map(t => parseSample(`G|${t}|90|`)), silent = [1000, 2000, 3000].map(t => parseSample(`G|${t}|0|`));
  assert.equal(gpuUsage(idle, { from: 0, to: 4000 }).gpu.value, 0);
  assert.ok(gpuUsage(silent, { from: 0, to: 4000 }).gpu.unavailable);
  assert.equal(gpuUsage([], { from: 0, to: 4000, reason: 'Invalid class' }).gpu.unavailable, 'Invalid class');
  assert.ok(processUsage([], { root: 1, excluded: [], cores: 4, from: 0, to: 9000 }).cpu.unavailable);
});

test('whole-computer use', () => {
  const usage = systemUsage([{ t: 0, busy: 10, total: 100, memory: 1048576 }, { t: 1000, busy: 60, total: 200, memory: 3145728 }], { from: 0, to: 1000 });
  assert.deepEqual([usage.cpu.value, usage.memoryMb.value], [50, 2]);
});

test('PresentMon files', () => {
  const rows = [...Array(990).fill(10), ...Array(10).fill(40)].map(ms => `game.exe,1,0xA,${ms}`).concat('game.exe,1,0xB,500');
  for (const name of ['MsBetweenPresents', 'FrameTime']) {
    const result = gameFps(`Application,ProcessID,SwapChainAddress,${name}\r\n${rows.join('\r\n')}`, 10);
    assert.ok(Math.abs(result.fps.value - 1000 / 10.3) < 1e-9);
    assert.equal(result.low.value, 25);
  }
  assert.ok(gameFps('Application,Something\na,1', 10).fps.unavailable);
  assert.ok(gameFps('SwapChainAddress,FrameTime\n0xA,16', 10).fps.unavailable);
});

test('stutters show even when the average looks fine', () => {
  const smooth = frameTimeStats(Array(600).fill(16.7)), rough = frameTimeStats([...Array(594).fill(15.9), ...Array(6).fill(96)]);
  assert.ok(Math.abs(smooth.fps.value - rough.fps.value) < 0.5, 'the same average');
  assert.deepEqual([smooth.stutters.value, rough.stutters.value], [0, 1]);
  assert.equal(smooth.time99.value, 16.7);
  assert.equal(rough.time99.value, 96);
  assert.ok(rough.low.value < 11);
});

test('a short step uses only its own part of a PresentMon file', () => {
  for (const [name, unit] of [['TimeInSeconds', 1], ['CPUStartTime', 1000]]) {
    const rows = Array.from({ length: 1500 }, (_, index) => `0xA,${(5 + index / 100) * unit},${index < 400 ? 20 : 10}`);
    const csv = `SwapChainAddress,${name},FrameTime\n${rows.join('\n')}`;
    assert.ok(Math.abs(gameFps(csv, 15, { first: 4 }).fps.value - 50) < 0.5, name);
    assert.ok(gameFps(csv, 15).fps.value > 70);
  }
});

test('the delay is counted from the moment a frame was on the screen', () => {
  // Frame 100 was shown at 10 s, then 60 a second.
  const states = [0, 1, 2, 3, 4, 5].map(second => ({ frame: 100 + second * 60, frameAt: 10000 + second * 1000 }));
  assert.equal(shownAt(states, 130), 10500);
  assert.equal(shownAt(states, 100), 10000);
  assert.equal(shownAt(states, 99), null);
  assert.equal(shownAt(states, 999), null);
  // Every frame has 10 bytes. A piece arrives every second and its newest frame is 80 ms old.
  const ids = Array.from({ length: 240 }, (_, index) => 112 + index), ends = ids.map((_, index) => (index + 1) * 10);
  const chunks = [1, 2, 3, 4].map(piece => ({ size: 600, t: shownAt(states, 112 + piece * 60 - 1) + 80 }));
  const result = delayStats({ ids, ends, chunks, states, askedAt: 9900 });
  assert.ok(Math.abs(result.startMs.value - 300) < 1e-6, 'asked at 9.9 s, first picture from 10.2 s');
  assert.ok(Math.abs(result.behindMs.value - 80) < 1e-6);
  // An unreadable frame at the end of a piece is skipped, not guessed.
  assert.ok(delayStats({ ids: ids.map((id, index) => (index % 60 === 59 ? null : id)), ends, chunks, states, askedAt: 0 }).behindMs.value > 90);
  assert.ok(delayStats({ ids: ids.map(() => null), ends, chunks, states, askedAt: 0 }).startMs.unavailable);
});

test('the Windows collector ends with the benchmark and changes nothing', () => {
  const script = samplerScript('123; Remove-Item');
  assert.match(script, /Get-Process -Id NaN/);
  assert.doesNotMatch(samplerScript(5), /Set-|Remove-|Stop-|Invoke-|Start-Process/);
});

test('the counters work on this Windows computer', { skip: process.platform !== 'win32', timeout: 90000 }, async () => {
  const child = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-EncodedCommand', Buffer.from(samplerScript(process.pid), 'utf16le').toString('base64')], { windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] });
  let text = '';
  child.stdout.setEncoding('utf8').on('data', data => { text += data; });
  const started = Date.now();
  while ((text.match(/^P\|/gm) || []).length < 5 && Date.now() - started < 60000) await new Promise(resolve => setTimeout(resolve, 200));
  child.kill();
  const samples = text.split('\n').slice(0, -1).map(parseSample).filter(Boolean);
  const list = samples.filter(sample => sample.kind === 'processes');
  assert.ok(list.length >= 5, text.slice(0, 500));
  const range = { from: list[0].t, to: list.at(-1).t };
  const usage = processUsage(samples, { root: process.pid, excluded: [], cores: 1, ...range });
  assert.ok(usage.memoryMb.value > 10, 'finds this program');
  assert.ok(usage.breakdown.some(item => /powershell/i.test(item.label)), 'finds its child');
  assert.ok(Math.abs(range.to - Date.now()) < 30000, 'uses the same clock');
  // Build computers have no graphics card. It must then say so instead of reporting 0.
  const { gpu } = gpuUsage(samples, { ...range, to: range.to + 1000, reason: samples.find(sample => sample.source === 'G')?.message });
  assert.ok(gpu.value >= 0 || gpu.unavailable.length > 5);
  console.log(`# sample every ${Math.round((range.to - range.from) / (list.length - 1))} ms, GPU: ${JSON.stringify(gpu)}`);
});
