/** The benchmark's own Electron app. It shares no settings, account or data with HypeDrop. */
import { app, BrowserWindow, desktopCapturer, ipcMain, powerMonitor, screen, session } from 'electron';
import { execFile, spawn, type ChildProcess } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
import ffmpeg from 'fluent-ffmpeg';
import ffmpegPath from 'ffmpeg-static';
import ffprobeStatic from 'ffprobe-static';
import { registerMediaLibraryIpc } from '../src/main/mediaLibraryIpc';
import { analyzeRecording, probe, savePicture } from './analyze.mjs';
import { frameTimeStats, gameFps, gpuUsage, known, noFrameTimes, parseSample, processTree, processUsage, samplerScript, systemUsage, unavailable } from './metrics.mjs';
import { ENCODER_IN_USE, DIFFERENCES, findMissing, findWarnings, MODES, renderHtml, runOrder, sceneProblem, summarize } from './report.mjs';

const job = JSON.parse(process.env.HYPE_BENCH_JOB!);
const { dir, options } = job;
/** 0: complete. 1: the benchmark stopped. 2: it finished, but essential measurements are missing. */
const EXIT_INCOMPLETE = 2;
const SCENE_TITLE = 'Benchmark reference scene';
const sceneLog = path.join(dir, 'scene.jsonl');
const wait = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));
const say = (text: string) => console.log(`[Benchmark] ${text}`);

// Nothing here needs the internet, so nothing gets it, including Chromium's own downloads.
app.commandLine.appendSwitch('host-resolver-rules', 'MAP * ~NOTFOUND');

// ---------------------------------------------------------------- the reference scene, in a process of its own
function runScene() {
  app.setPath('userData', path.join(dir, 'scene-data'));
  app.commandLine.appendSwitch('force-device-scale-factor', '1'); // 1920x1080 real pixels at any Windows zoom
  app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
  app.whenReady().then(async () => {
    const { x, y } = screen.getPrimaryDisplay().bounds;
    const window = new BrowserWindow({
      x, y, width: 1920, height: 1080, useContentSize: true, frame: false, resizable: false, backgroundColor: '#000000', title: SCENE_TITLE,
      webPreferences: { contextIsolation: true, nodeIntegration: false, backgroundThrottling: false }
    });
    window.setAlwaysOnTop(true, 'screen-saver');
    // Windows creates a window no larger than the desktop without the taskbar, which cut 48 lines off the bottom
    // of the scene on a 1080p screen. Asking again for an existing window is allowed to cover the taskbar.
    window.setContentBounds({ x, y, width: 1920, height: 1080 });
    if (window.getContentBounds().height !== 1080) window.setKiosk(true);
    window.webContents.on('before-input-event', (_event, input) => { if (input.key === 'Escape') app.quit(); });
    window.webContents.on('console-message', (_event, level, message) => { if (level >= 3) process.stderr.write(`${message}\n`); });
    await window.loadFile(path.join(dir, 'scene.html'));
    window.focus();
    setInterval(async () => {
      try { process.kill(process.ppid, 0); } catch { app.exit(0); } // the benchmark is gone
      const state = await window.webContents.executeJavaScript('window.sceneState()').catch(() => null);
      const { x: left, y: top, width, height } = window.getContentBounds();
      if (state) fs.appendFileSync(sceneLog, JSON.stringify({
        t: Date.now(), ...state, window: [left, top, width, height], shown: window.isVisible() && !window.isMinimized(), inFront: window.isFocused()
      }) + '\n');
    }, 1000);
  });
  app.on('window-all-closed', () => app.quit());
}

const sceneStates = () => (fs.existsSync(sceneLog) ? fs.readFileSync(sceneLog, 'utf8').trim().split('\n').flatMap(line => {
  try { return [JSON.parse(line)]; } catch { return []; }
}) : []);

/** The scene counts its own frames, so its FPS needs no outside tool. */
function sceneFps(from: number, to: number) {
  const states = sceneStates().filter(state => state.t >= from && state.t <= to);
  if (states.length < 3) return noFrameTimes('The step was too short to measure the scene');
  // The first report also holds frames from before the step.
  const stats = frameTimeStats(states.slice(1).flatMap(state => state.times));
  return { ...stats, fps: known(((states.at(-1).frame - states[0].frame) * 1000) / (states.at(-1).t - states[0].t)) };
}

// ---------------------------------------------------------------- the recorder
type Exported = { kind: 'recording' | 'replay'; raw: string; from: number; to: number };
let exportsOfCase: Exported[] = [];
let caseName = '';

/** The app's own file and conversion code. Only the raw file is kept as well, because the app deletes it. */
function registerProductionHandlers(clips: string) {
  const register = ipcMain.handle.bind(ipcMain);
  (ipcMain as any).handle = (channel: string, handler: any) => register(channel, channel !== 'compress-video' ? handler : async (event: any, data: any) => {
    const kind = Number(data.tailSec) > 0 ? 'replay' as const : 'recording' as const;
    const raw = path.join(dir, `${caseName}-${kind}.webm`);
    try { fs.linkSync(data.inputPath, raw); } catch { fs.copyFileSync(data.inputPath, raw); }
    const from = Date.now();
    const result = await handler(event, data);
    exportsOfCase.push({ kind, raw, from, to: Date.now() });
    return result;
  });
  let library: any[] = [];
  const noAccount = () => { throw new Error('The benchmark has no account'); };
  registerMediaLibraryIpc({
    getClipsDir: () => clips, getLibrary: () => library, saveLibrary: data => { library = data; }, supabase: null as any, authorClient: noAccount
  });
  (ipcMain as any).handle = register;
  ipcMain.handle('get-sources', async () =>
    (await desktopCapturer.getSources({ types: ['window', 'screen'], thumbnailSize: { width: 0, height: 0 } })).map(({ id, name }) => ({ id, name })));
}

/** Answers the page's request for a picture the way the app's main window does. */
function answerCaptureRequests() {
  let wanted = '';
  ipcMain.on('capture:set-source', (_event, id: string) => { wanted = id; });
  session.defaultSession.setDisplayMediaRequestHandler(async (request, callback) => {
    const source = (await desktopCapturer.getSources({ types: ['window', 'screen'], thumbnailSize: { width: 0, height: 0 } })).find(item => item.id === wanted);
    // @ts-expect-error Electron accepts null, its types do not say so.
    if (!source) return callback(null);
    // Only Windows can hand out the PC sound this way.
    callback({ video: source, ...(request.audioRequested && process.platform === 'win32' ? { audio: 'loopback' } : {}) });
  });
}

async function openRecorder(source: { id: string; name: string }) {
  const window = new BrowserWindow({
    width: 1280, height: 800, show: false, title: 'Benchmark recorder',
    // The same page settings as the app's main window.
    webPreferences: { preload: path.join(dir, 'preload.js'), contextIsolation: true, nodeIntegration: false, backgroundThrottling: false }
  });
  await window.loadFile(path.join(dir, 'recorder.html'));
  window.showInactive();
  const call = (code: string) => window.webContents.executeJavaScript(
    `(async () => { try { return { ok: await window.hypedropBench.${code} }; } catch (error) { return { error: String(error && error.message || error) }; } })()`, true
  ).then((result: any) => { if (result.error) throw new Error(result.error); return result.ok; });
  await call(`selectSource(${JSON.stringify(source)})`);
  return { window, call };
}

const powershell = (script: string, done: (error: Error | null, output: string) => void) =>
  execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-EncodedCommand', Buffer.from(script, 'utf16le').toString('base64')], { windowsHide: true, timeout: 30000 }, (error, stdout) => done(error, String(stdout)));
const ask = (script: string) => new Promise<string>(resolve => powershell(script, (error, output) => resolve(error ? '' : output.trim())));

async function runBenchmark() {
  app.setPath('userData', path.join(dir, 'recorder-data'));
  app.on('window-all-closed', () => {});
  await app.whenReady();
  session.defaultSession.webRequest.onBeforeRequest({ urls: ['http://*/*', 'https://*/*', 'ws://*/*', 'wss://*/*'] }, (_details, reply) => reply({ cancel: true }));
  ffmpeg.setFfmpegPath(ffmpegPath!);
  ffmpeg.setFfprobePath(ffprobeStatic.path);
  const tools = { ffmpeg: ffmpegPath!, ffprobe: ffprobeStatic.path };
  const clips = path.join(dir, 'clips');
  fs.mkdirSync(clips);
  registerProductionHandlers(clips);
  answerCaptureRequests();

  const children: ChildProcess[] = [];
  const stopChildren = () => children.forEach(child => child.kill());
  app.on('will-quit', stopChildren);
  let sceneClosed = false;

  if (options.scene) {
    const { width, height } = screen.getPrimaryDisplay().size, scale = screen.getPrimaryDisplay().scaleFactor;
    if (Math.round(width * scale) < 1920 || Math.round(height * scale) < 1080) throw new Error('The main screen must be at least 1920x1080.');
    const scene = spawn(process.execPath, [job.entry], { env: { ...process.env, HYPE_BENCH_ROLE: 'scene' }, stdio: ['ignore', 'ignore', 'pipe'] });
    let sceneError = '';
    scene.stderr!.on('data', data => { sceneError = (sceneError + data).slice(-400); });
    children.push(scene);
    scene.on('exit', () => { sceneClosed = true; });
    scene.on('error', error => { sceneError = error.message; sceneClosed = true; });
    say('Opening the test scene. Press Esc on it to stop.');
    for (let tries = 0; sceneStates().length < 2; tries++) {
      if (tries > 60 || sceneClosed) throw new Error(`The test scene did not start. ${sceneError.trim()}`);
      await wait(500);
    }
    const problem = sceneProblem(sceneStates().at(-1));
    if (problem) throw new Error(problem);
  } else {
    say('Switch to your game now. Measuring starts in 10 seconds. Play the same scene in the same way every time.');
    await wait(10000);
  }

  const wanted = options.scene ? SCENE_TITLE : options.window;
  let matches: Electron.DesktopCapturerSource[] = [];
  for (let tries = 0; !matches.length && tries < 10; tries++) {
    if (tries) await wait(500);
    const sources = await desktopCapturer.getSources({ types: ['window'], thumbnailSize: { width: 0, height: 0 } });
    matches = sources.filter(source => source.name.toLowerCase().includes(wanted.toLowerCase()));
  }
  if (!matches.length) throw new Error(`No open window has "${wanted}" in its title.`);
  if (matches.length > 1 && !options.scene) throw new Error(`More than one window has "${wanted}" in its title. Use more of the title.`);
  // The real title can hold a player name, so it is not kept.
  const source = { id: matches[0].id, name: options.scene ? SCENE_TITLE : 'Game' };

  // Raw counters, collected all the time and cut to the right moments afterwards.
  const samples: any[] = [], system: any[] = [];
  const failures: Record<string, string> = {};
  const readSystem = () => {
    let busy = 0, total = 0;
    for (const { times } of os.cpus()) { const all = times.user + times.nice + times.sys + times.idle + times.irq; total += all; busy += all - times.idle; }
    system.push({ t: Date.now(), busy, total, memory: os.totalmem() - os.freemem() });
  };
  readSystem();
  const systemTimer = setInterval(readSystem, 1000);
  const sampler = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-EncodedCommand', Buffer.from(samplerScript(process.pid), 'utf16le').toString('base64')], { windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] });
  children.push(sampler);
  sampler.on('error', error => { failures.P = failures.G = `Windows PowerShell could not start: ${error.message}`; });
  let rest = '';
  sampler.stdout!.setEncoding('utf8').on('data', (text: string) => {
    const lines = (rest + text).split('\n');
    rest = lines.pop()!;
    for (const sample of lines.map(parseSample)) {
      if (sample?.kind === 'error') failures[sample.source!] = `Windows did not provide it: ${sample.message}`;
      else if (sample) samples.push(sample);
    }
  });

  const labels: Record<number, string> = {};
  const labelTimer = setInterval(() => {
    for (const metric of app.getAppMetrics()) {
      labels[metric.pid] = ({ Browser: 'Main process', Tab: 'Recorder page', GPU: 'GPU process' } as Record<string, string>)[metric.type] || metric.name || metric.serviceName || metric.type;
    }
  }, 1000);

  const gamePid = options.scene || !options.presentmon ? '' : await ask(`$w = [IntPtr]${Number(source.id.split(':')[1])}; Get-Process | Where-Object { $_.MainWindowHandle -eq $w } | Select-Object -First 1 -ExpandProperty Id`);
  async function measureGame(file: string, seconds = options.measure) {
    const no = (reason: string) => () => noFrameTimes(reason);
    if (!options.presentmon) return no('PresentMon was not given. See the README');
    if (!/^\d+$/.test(gamePid)) return no('Windows did not say which program the window belongs to');
    let output = '';
    const tool = spawn(options.presentmon, ['--process_id', gamePid, '--output_file', file, '--timed', String(seconds), '--terminate_after_timed',
      '--stop_existing_session', '--session_name', 'HypeDropBenchmark', '--no_console_stats'], { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
    children.push(tool);
    const ended = new Promise<void>(resolve => { tool.on('exit', () => resolve()); tool.on('error', error => { output += error.message; resolve(); }); });
    [tool.stdout, tool.stderr].forEach(stream => stream!.on('data', data => { output = (output + data).slice(-300); }));
    const begun = Date.now();
    return async (first = seconds) => {
      await Promise.race([ended, wait(Math.max(0, begun + seconds * 1000 - Date.now()) + 8000)]);
      tool.kill();
      if (!fs.existsSync(file)) return no(/access|denied|privilege|admin/i.test(output) ? 'PresentMon has no permission. Run the benchmark as administrator' : 'PresentMon did not write a result')();
      return gameFps(fs.readFileSync(file, 'utf8'), seconds, { first });
    };
  }

  // What the graphics card can really do. isTypeSupported says yes on every PC.
  const notes: string[] = [];
  let hardware: any = null;
  if (options.modes.some((mode: string) => MODES[mode as keyof typeof MODES].hardware)) {
    const tester = await openRecorder(source);
    hardware = await tester.call('checkHardware()');
    tester.window.destroy();
    say(hardware.ok ? 'The graphics card can encode H.264.' : `H.264 is skipped. ${hardware.why}.`);
    if (!hardware.ok) {
      notes.push(`H.264 on the graphics card was not tested. ${hardware.why}. The app records with VP8 on this computer, with the test on or off.`);
      options.modes = options.modes.filter((mode: string) => !MODES[mode as keyof typeof MODES].hardware);
    }
  }

  /** Another recorder, with the same picture. The README describes what the program has to understand. */
  async function startPrototype(file: string) {
    let output = '', started!: () => void, failed!: (error: Error) => void;
    const ready = new Promise<void>((resolve, reject) => { started = resolve; failed = reject; });
    const askedAt = Date.now();
    const tool = spawn(options.prototype, ['--window', source.id.split(':')[1], '--output', file, '--width', '1920', '--height', '1080', '--fps', '60',
      '--bitrate-kbps', String(options.bitrateKbps)], { windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] });
    const ended = new Promise<number | null>(resolve => { tool.on('exit', code => { resolve(code); failed(new Error(`The prototype stopped. ${output.trim()}`)); }); });
    tool.on('error', error => failed(error));
    tool.stdin.on('error', () => {});
    tool.stderr.on('data', data => { output = (output + data).slice(-300); });
    tool.stdout.on('data', data => { if (/^started/im.test(String(data))) started(); });
    const tooLate = setTimeout(() => { failed(new Error('The prototype did not say that it started')); tool.kill(); }, 15000);
    try { await ready; } finally { clearTimeout(tooLate); }
    return {
      askedAt, startedAt: Date.now(), mimeType: 'prototype', problems: [],
      async stop() {
        tool.stdin.end('stop\n');
        const tooLong = setTimeout(() => tool.kill(), 30000);
        const code = await ended;
        clearTimeout(tooLong);
        if (code !== 0 || !fs.existsSync(file)) throw new Error(`The prototype did not finish its file. ${output.trim()}`);
        return { path: file, problems: [] };
      }
    };
  }

  const cases: any[] = [];
  const order = runOrder(options.modes, options.rounds);
  const total = order.flat().length;
  for (const [round, modes] of order.entries()) {
    for (const mode of modes) {
      if (sceneClosed) throw new Error('The test scene was closed, so the benchmark stopped.');
      say(`${cases.length + 1} of ${total}: ${MODES[mode as keyof typeof MODES].name}`);
      caseName = `${round + 1}${mode}`;
      exportsOfCase = [];
      const item: any = { mode, round: round + 1, files: [] };
      cases.push(item);
      const recorder = await openRecorder(source);
      try {
        const kind = MODES[mode as keyof typeof MODES];
        const records = mode === 'B' || mode === 'D' || mode === 'E', replays = mode === 'C' || mode === 'D' || mode === 'F';
        const started: any = {};
        await recorder.call(`useHardware(${kind.hardware})`);
        const raw = path.join(dir, `${caseName}-prototype.mkv`);
        if (mode === 'G') started.recording = await startPrototype(raw);
        if (replays) started.replay = await recorder.call('startReplay()');
        if (records) started.recording = await recorder.call('startRecording()');
        item.mimeType = (started.recording || started.replay)?.mimeType;
        item.problems = (started.recording || started.replay)?.problems;
        await wait(options.warmup * 1000);
        const readGame = options.scene ? null : await measureGame(path.join(dir, `${caseName}.csv`));
        item.from = Date.now();
        await wait(options.measure * 1000);
        item.to = Date.now();
        const problem = options.scene && sceneProblem(sceneStates().at(-1));
        if (problem) throw new Error(problem);
        item.game = readGame ? await readGame() : sceneFps(item.from, item.to);
        item.choice = records || replays ? await recorder.call('choice()') : null;
        if (kind.hardware && !item.choice?.hardware) throw new Error(`The app went back to VP8. ${item.choice?.why}`);
        // The game goes on while the clip is saved, which is when the recorder works hardest.
        const readSave = records || replays ? options.scene ? null : await measureGame(path.join(dir, `${caseName}-save.csv`), 15) : null;
        const saveFrom = Date.now();
        const range = started.recording && { from: (item.from - started.recording.startedAt) / 1000, to: (item.to - started.recording.startedAt) / 1000 };
        if (mode === 'G') item.files.push({ kind: 'prototype', ...(await started.recording.stop()), range });
        if (records) {
          const { chunks, ...file } = await recorder.call('stopRecording()');
          item.files.push({ kind: 'recording', ...file, range });
          item.timing = { chunks, askedAt: started.recording.askedAt, from: item.from, to: item.to };
        }
        if (replays) item.files.push({ kind: 'replay', ...(await recorder.call('saveReplay()')), range: { last: Math.min(30, options.warmup + options.measure) } });
        item.exports = exportsOfCase;
        const saved = Date.now() - saveFrom;
        // Too short to judge on its own, so it always covers at least four seconds.
        await wait(Math.max(1200, 4000 - saved)); // also one more sample after the conversion
        if (readSave) item.save = await readSave(Math.max(4, saved / 1000));
        else if (records || replays) item.save = sceneFps(saveFrom, Date.now());
        if (replays) await recorder.call('stopReplay()');
      } catch (error: any) {
        item.failed = error?.message || String(error);
        say(`Failed: ${item.failed}`);
      }
      recorder.window.destroy();
      await wait(options.rest * 1000);
    }
  }
  clearInterval(systemTimer);
  clearInterval(labelTimer);
  const environment = await describeComputer();
  stopChildren();

  say('Reading the recordings. This can take a few minutes.');
  const excluded = children.map(child => child.pid!).filter(Boolean);
  const pidsAt = (time: number) => {
    const list = samples.filter(sample => sample.kind === 'processes');
    const nearest = list.reduce((best, sample) => (Math.abs(sample.t - time) < Math.abs(best.t - time) ? sample : best), list[0]);
    return nearest ? processTree(nearest.processes, process.pid, excluded) : new Set<number>();
  };
  const usage = (from: number, to: number) => ({
    own: processUsage(samples, { root: process.pid, excluded, labels, cores: os.cpus().length, from, to, reason: failures.P }),
    all: systemUsage(system, { from, to }),
    gpu: gpuUsage(samples, { from, to, reason: failures.G, pidsAt: null }),
    // Without process data, the recorder's share of the graphics card is unknown rather than zero.
    ownGpu: gpuUsage(samples, { from, to, reason: failures.G || failures.P, pidsAt })
  });
  const breakdown: Record<string, any[]> = {};
  for (const item of cases) {
    if (item.failed) continue;
    const during = usage(item.from, item.to);
    item.breakdown = during.own.breakdown;
    const silent = (MODES[item.mode as keyof typeof MODES].hardware) && (during.ownGpu.encode as any).value < ENCODER_IN_USE;
    if (silent) notes.push(`Round ${item.round}, ${MODES[item.mode as keyof typeof MODES].name}: the graphics card's video encoder was idle. Chromium most likely encoded on the processor without saying so, so this is not a result for the graphics card.`);
    item.metrics = {
      systemCpu: during.all.cpu, systemMemory: during.all.memoryMb, systemGpu: during.gpu.gpu, systemEncode: during.gpu.encode,
      recorderCpu: during.own.cpu, recorderMemory: during.own.memoryMb, recorderGpu: during.ownGpu.gpu, recorderEncode: during.ownGpu.encode,
      gameFps: item.game.fps, gameLow: item.game.low, gameTime99: item.game.time99, gameStutters: item.game.stutters,
      ...(item.save ? { saveFps: item.save.fps, saveLow: item.save.low, saveTime99: item.save.time99, saveStutters: item.save.stutters } : {})
    };
    // With both running, the file numbers are those of the recording.
    const file = item.files[0], done = item.exports?.find((entry: Exported) => entry.kind === file?.kind);
    if (!file || (!done && file.kind !== 'prototype')) continue;
    try {
      const raw = await analyzeRecording(tools, done?.raw ?? file.path, { timing: item.timing && { ...item.timing, states: sceneStates().filter(state => state.frameAt) }, scene: options.scene, pcSound: !file.problems?.some((text: string) => /game audio/i.test(text)), ...file.range });
      if (!done) {
        Object.assign(item.metrics, {
          fps: raw.frames.fps, uniqueFps: raw.frames.uniqueFps, dropped: raw.frames.dropped, droppedPercent: raw.frames.droppedPercent,
          longestGapMs: raw.frames.longestGapMs, gap99Ms: raw.frames.gap99Ms, startMs: unavailable('Not comparable with another program'),
          behindMs: unavailable('Not comparable with another program'), syncOffset: raw.sync.offsetMs, syncDrift: raw.sync.driftMs, syncJitter: raw.sync.jitterMs,
          rawMbPerMinute: raw.info.duration ? known(raw.info.size / 1048576 / (raw.info.duration / 60)) : unavailable('The file has no length')
        });
        item.video = { raw: raw.info };
        continue;
      }
      const minutes = (kindSeconds(item, file) || 1) / 60;
      const mp4 = await probe(tools, file.path);
      const after = usage(done.from, done.to);
      const seconds = (done.to - done.from) / 1000;
      Object.assign(item.metrics, {
        fps: raw.frames.fps, uniqueFps: raw.frames.uniqueFps,
        dropped: raw.frames.dropped, droppedPercent: raw.frames.droppedPercent, longestGapMs: raw.frames.longestGapMs, gap99Ms: raw.frames.gap99Ms,
        startMs: raw.delay.startMs, behindMs: raw.delay.behindMs,
        rawMbPerMinute: known(raw.info.size / 1048576 / minutes),
        syncOffset: raw.sync.offsetMs, syncDrift: raw.sync.driftMs, syncJitter: raw.sync.jitterMs,
        exportSeconds: known(seconds), exportSpeed: mp4.duration ? known(seconds / (mp4.duration / 60)) : unavailable('The MP4 has no length'),
        exportCpu: after.own.cpu, exportCpuSeconds: after.own.cpuSeconds, exportMemoryPeak: after.own.memoryPeakMb,
        exportGpu: after.ownGpu.gpu, exportEncode: after.gpu.encode,
        mp4MbPerMinute: mp4.duration ? known(mp4.size / 1048576 / (mp4.duration / 60)) : unavailable('The MP4 has no length')
      });
      item.video = { raw: raw.info, mp4 };
      item.picture = raw.picture;
      item.sceneState = options.scene ? sceneStates().filter(state => state.t <= item.to).at(-1) : null;
      if (options.scene) await savePicture(tools, done.raw, path.join(dir, `picture-${item.round}${item.mode}.png`), raw.picture.time).catch(() => {});
      environment.recordedAs ||= `${raw.info.video?.codec?.toUpperCase()}, ${raw.info.video?.width}x${raw.info.video?.height}`;
      environment.convertedWith ||= mp4.video?.encoder || mp4.video?.codec;
    } catch (error: any) {
      item.analysisError = error?.message || String(error);
      for (const key of ['fps', 'uniqueFps', 'dropped', 'droppedPercent', 'longestGapMs', 'gap99Ms', 'startMs', 'behindMs', 'rawMbPerMinute', 'syncOffset', 'syncDrift', 'syncJitter',
        'exportSeconds', 'exportSpeed', 'exportCpu', 'exportCpuSeconds', 'exportMemoryPeak', 'exportGpu', 'exportEncode', 'mp4MbPerMinute']) {
        item.metrics[key] ||= unavailable('The recording could not be read');
      }
    }
    breakdown[item.mode] ||= item.breakdown;
  }

  const summary = summarize(cases, options.modes);
  // Folders hold the Windows user name, and a window title can hold a player name.
  const { output: _output, window: _window, presentmon: _presentmon, prototype: _prototype, ...shown } = options;
  const report: any = { options: shown, environment, summary, differences: DIFFERENCES, breakdown };
  report.missing = findMissing({ options, cases });
  report.complete = !report.missing.length;
  report.warnings = [...notes, ...findWarnings({ options, environment, cases, summary })];
  report.hardware = hardware;
  report.cases = cases.map(({ files, exports: _exports, timing: _timing, ...item }) => ({ ...item, files: files.map(({ path: _path, ...file }: any) => file) }));
  const folder = path.join(options.output, `${environment.date.replace(/[: ]/g, '-')} ${options.profile}`);
  fs.mkdirSync(folder, { recursive: true });
  // One recorded frame of the test scene per run, to see what was really captured. Never of a real game.
  for (const name of fs.readdirSync(dir)) if (/^picture-.*\.png$/.test(name)) fs.copyFileSync(path.join(dir, name), path.join(folder, name));
  fs.writeFileSync(path.join(folder, 'report.json'), JSON.stringify(report, null, 2));
  fs.writeFileSync(path.join(folder, 'report.html'), renderHtml(report));
  if (!report.complete) {
    say('INCOMPLETE. These essential measurements are missing:');
    for (const text of report.missing) say(`  - ${text}`);
  }
  say(`${report.complete ? 'Complete' : 'The report is incomplete'}. Open this file: ${path.join(folder, 'report.html')}`);
  return report.complete ? 0 : EXIT_INCOMPLETE;
}

/** Seconds of video in the raw file. A replay also holds the first second of the buffer, which is the file header. */
function kindSeconds(item: any, file: any) {
  if (file.kind === 'recording') return item.exports[0].from / 1000 - (item.from / 1000 - file.range.from);
  return Math.min(30, options.warmup + options.measure) + 4;
}

async function describeComputer() {
  const display = screen.getPrimaryDisplay();
  const gpus = await ask('(Get-CimInstance Win32_VideoController).Name -join "|"');
  const now = new Date();
  const two = (value: number) => String(value).padStart(2, '0');
  return {
    date: `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())} ${two(now.getHours())}:${two(now.getMinutes())}:${two(now.getSeconds())}`,
    appVersion: job.version, commit: job.commit, sourceChanged: job.sourceChanged,
    system: `${os.version()} (${os.release()})`, cpu: os.cpus()[0]?.model.trim(), cores: os.cpus().length, memoryGb: Math.round(os.totalmem() / 1024 ** 3),
    gpus: gpus ? gpus.split('|').map(name => name.trim()).filter(Boolean) : null,
    display: `${Math.round(display.size.width * display.scaleFactor)}x${Math.round(display.size.height * display.scaleFactor)}`,
    displayHz: display.displayFrequency || null, onBattery: powerMonitor.isOnBatteryPower(),
    sceneSoundDelayMs: options.scene ? sceneStates().at(-1)?.soundDelayMs ?? null : null,
    recordedAs: '', convertedWith: ''
  };
}

if (process.env.HYPE_BENCH_ROLE === 'scene') runScene();
else runBenchmark().then(code => app.exit(code), error => { say(`Stopped: ${error?.message || error}`); app.exit(1); });
