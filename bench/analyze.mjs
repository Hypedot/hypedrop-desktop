/** Reads recorded files: which frames are in them, how evenly they arrive, and whether sound and picture match. */
import { spawn } from 'node:child_process';
import { known, unavailable } from './metrics.mjs';

const ID_BITS = 20;
const CHECK_BITS = 4;
/** Where the frame number is drawn: a row of cells along the bottom edge, as fractions of the picture. */
export const LAYOUT = { cells: ID_BITS + CHECK_BITS, width: 0.025, height: 1 / 27, syncEvery: 120, beepHz: 1000 };

/** Also copied into scene.html as text, so it must not use anything from outside itself. */
export function encodeFrameId(id) {
  let check = 0b1010; // a black picture must not look like frame 0
  for (let shift = 0; shift < 20; shift += 4) check ^= (id >> shift) & 15;
  const value = (id & 0xfffff) * 16 + check;
  return Array.from({ length: 24 }, (_, index) => Math.floor(value / 2 ** (23 - index)) % 2);
}

export function decodeFrameId(levels) {
  const bits = Array.from(levels, level => (level > 127 ? 1 : 0));
  const id = bits.slice(0, ID_BITS).reduce((value, bit) => value * 2 + bit, 0);
  return encodeFrameId(id).every((bit, index) => bit === bits[index]) ? id : null;
}

function run(program, args) {
  return new Promise((resolve, reject) => {
    const child = spawn(program, args, { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
    const output = [];
    let errors = '';
    child.stdout.on('data', data => output.push(data));
    child.stderr.on('data', data => { errors = (errors + data).slice(-600); });
    child.on('error', reject);
    child.on('close', code => (code === 0 ? resolve(Buffer.concat(output)) : reject(new Error(errors.trim() || `Exit code ${code}`))));
  });
}

export async function probe(tools, file) {
  const text = await run(tools.ffprobe, ['-v', 'error', '-show_entries', 'format=start_time,duration,size:stream=codec_type,codec_name,width,height:stream_tags=encoder', '-of', 'json', file]);
  const data = JSON.parse(text);
  const video = data.streams.find(stream => stream.codec_type === 'video');
  const audio = data.streams.find(stream => stream.codec_type === 'audio');
  return {
    startTime: Number(data.format.start_time) || 0,
    duration: Number(data.format.duration) || null,
    size: Number(data.format.size),
    video: video && { codec: video.codec_name, width: video.width, height: video.height, encoder: video.tags?.encoder || video.tags?.ENCODER || null },
    hasAudio: !!audio
  };
}

/** Time of every video frame, in seconds from the start of the file. */
export async function frameTimes(tools, file, startTime = 0) {
  const text = String(await run(tools.ffprobe, ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'packet=pts_time', '-of', 'csv=p=0', file]));
  return text.split('\n').map(parseFloat).filter(Number.isFinite).map(time => time - startTime).sort((a, b) => a - b);
}

/** Brightness of every number cell in every frame. */
export async function readCells(tools, file) {
  const filter = `crop=iw*${LAYOUT.cells * LAYOUT.width}:ih*${LAYOUT.height}:0:ih-ih*${LAYOUT.height},scale=${LAYOUT.cells}:1:flags=area,format=gray`;
  const pixels = await run(tools.ffmpeg, ['-v', 'error', '-i', file, '-map', '0:v:0', '-vf', filter, '-fps_mode', 'passthrough', '-f', 'rawvideo', '-']);
  return Array.from({ length: Math.floor(pixels.length / LAYOUT.cells) }, (_, index) =>
    pixels.subarray(index * LAYOUT.cells, (index + 1) * LAYOUT.cells));
}

export const savePicture = (tools, file, output, time) =>
  run(tools.ffmpeg, ['-v', 'error', '-y', '-i', file, '-vf', `select='gte(t,${Number(time) || 0})'`, '-frames:v', '1', output]);

export function percentile(list, part) {
  const sorted = [...list].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.floor(part * sorted.length))];
}
export const median = list => {
  const sorted = [...list].sort((a, b) => a - b), middle = sorted.length >> 1;
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
};

/** Frame rate, missing frames and the longest pauses between two moments of a file. */
export function frameStats(times, ids, { from = -Infinity, to = Infinity, targetFps = 60 } = {}) {
  const inside = times.map((time, index) => ({ time, id: ids ? ids[index] : null })).filter(frame => frame.time >= from && frame.time <= to);
  if (inside.length < 10) {
    const why = unavailable('The recording has too few frames in the measured time');
    return { fps: why, uniqueFps: why, dropped: why, droppedPercent: why, longestGapMs: why, gap99Ms: why };
  }
  const gaps = inside.slice(1).map((frame, index) => frame.time - inside[index].time);
  const span = inside.at(-1).time - inside[0].time;
  const result = { fps: known((inside.length - 1) / span), longestGapMs: known(Math.max(...gaps) * 1000), gap99Ms: known(percentile(gaps, 0.99) * 1000) };

  if (ids) {
    const readable = inside.filter(frame => frame.id !== null);
    if (ids.length !== times.length || readable.length < inside.length * 0.9) {
      const why = unavailable('The frame numbers could not be read. The scene must be fully visible at 1920x1080');
      return { ...result, uniqueFps: why, dropped: why, droppedPercent: why };
    }
    const seen = new Set(readable.map(frame => frame.id));
    const all = readable.map(frame => frame.id);
    const expected = Math.max(...all) - Math.min(...all) + 1;
    // A frame that is there but unreadable is not a dropped one.
    const dropped = Math.max(0, expected - seen.size - (inside.length - readable.length));
    // Frames that show the same picture again do not make motion smoother.
    return {
      ...result,
      uniqueFps: known((seen.size - 1) / span),
      dropped: known(dropped),
      droppedPercent: known((dropped / expected) * 100),
      estimated: false
    };
  }
  const missing = gaps.reduce((sum, gap) => sum + Math.max(0, Math.round(gap * targetFps) - 1), 0);
  return { ...result, uniqueFps: unavailable('A real game has no frame numbers'), dropped: known(missing), droppedPercent: known((missing / (missing + inside.length)) * 100), estimated: true };
}

/** Where every video packet ends in the file, in the order of the frames. */
export async function packetEnds(tools, file) {
  const text = String(await run(tools.ffprobe, ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'packet=pos,size', '-of', 'json', file]));
  return JSON.parse(text).packets.map(packet => Number(packet.pos) + Number(packet.size));
}

/** When the scene showed a frame, from the moments it reported once a second. Null outside of them. */
export function shownAt(states, id) {
  const after = states.findIndex(state => state.frame >= id);
  if (after < 1) return after === 0 && states[0].frame === id ? states[0].frameAt : null;
  const a = states[after - 1], b = states[after];
  return a.frameAt + ((id - a.frame) / (b.frame - a.frame)) * (b.frameAt - a.frameAt);
}

/**
 * `startMs`: from asking for a recording until the first recorded picture was on the screen.
 * `behindMs`: how old the newest picture is when a piece of the recording reaches the app. This is what would be
 * missing if the computer stopped right then, on top of the pieces being a second long.
 */
export function delayStats({ ids, ends, chunks, states, askedAt, from = -Infinity, to = Infinity }) {
  const first = ids.find(id => id !== null);
  const begin = first === undefined ? null : shownAt(states, first);
  const behind = [];
  let received = 0;
  for (const chunk of chunks) {
    received += chunk.size;
    if (chunk.t < from || chunk.t > to) continue;
    let last = -1;
    while (last + 1 < ends.length && ends[last + 1] <= received) last++;
    while (last >= 0 && ids[last] === null) last--;
    const shown = last < 0 ? null : shownAt(states, ids[last]);
    if (shown !== null) behind.push(chunk.t - shown);
  }
  return {
    startMs: begin === null ? unavailable('The first recorded frame could not be read') : known(begin - askedAt),
    behindMs: behind.length >= 3 ? known(median(behind)) : unavailable('Too few pieces of the recording could be matched with the scene')
  };
}

const RATE = 48000;
/** When each beep starts, in seconds. */
export function findBeeps(samples, rate = RATE, hz = LAYOUT.beepHz) {
  const step = rate / 1000, size = Math.round(rate / 200); // every 1 ms, over 5 ms
  const levels = new Float32Array(Math.max(0, Math.floor((samples.length - size) / step)));
  for (let index = 0; index < levels.length; index++) {
    let real = 0, imaginary = 0;
    const start = Math.floor(index * step);
    for (let offset = 0; offset < size; offset++) {
      const angle = (2 * Math.PI * hz * offset) / rate;
      real += samples[start + offset] * Math.cos(angle);
      imaginary += samples[start + offset] * Math.sin(angle);
    }
    levels[index] = (2 * Math.hypot(real, imaginary)) / size;
  }
  const loudest = levels.reduce((max, level) => Math.max(max, level), 0);
  if (loudest < 0.005) return [];
  const beeps = [];
  let quietSince = 0;
  for (let index = 0; index < levels.length; index++) {
    // Half way up, the measuring window is half inside the beep.
    if (levels[index] < loudest / 2) continue;
    if (index - quietSince > 500 || !beeps.length) beeps.push((index + 2.5) / 1000);
    quietSince = index;
  }
  return beeps;
}

/** Offset of the sound from the picture. Positive means the sound is late. */
export function syncStats(times, ids, beeps, { from = -Infinity, to = Infinity } = {}) {
  if (ids.length !== times.length || !ids.some(id => id !== null)) {
    // Without numbers there is no flash to compare with. That says nothing about the sound.
    const why = unavailable('The frame numbers could not be read, so there is no picture to compare the sound with');
    return { offsetMs: why, driftMs: why, jitterMs: why };
  }
  const flashes = times.filter((time, index) => time >= from && time <= to && ids[index] !== null && ids[index] % LAYOUT.syncEvery === 0
    && ids[index] !== ids[index - 1]);
  const pairs = flashes.flatMap(flash => {
    const beep = beeps.reduce((best, time) => (Math.abs(time - flash) < Math.abs(best - flash) ? time : best), Infinity);
    return Math.abs(beep - flash) < 0.6 ? [{ at: flash, offset: (beep - flash) * 1000 }] : [];
  });
  if (pairs.length < 4) {
    const why = unavailable(beeps.length ? 'Too few flashes and beeps were recorded together' : 'No beep was recorded. Check that PC sound is on');
    return { offsetMs: why, driftMs: why, jitterMs: why };
  }
  const offsets = pairs.map(pair => pair.offset);
  const quarter = Math.max(2, Math.floor(pairs.length / 4));
  return {
    offsetMs: known(median(offsets)),
    driftMs: known(median(offsets.slice(-quarter)) - median(offsets.slice(0, quarter))),
    jitterMs: known(percentile(offsets, 0.95) - percentile(offsets, 0.05))
  };
}

async function readAudio(tools, file) {
  // Silence is added where the recording has gaps, so positions stay equal to time.
  const bytes = await run(tools.ffmpeg, ['-v', 'error', '-i', file, '-map', '0:a:0', '-af', 'aresample=async=1:first_pts=0', '-ac', '1', '-ar', String(RATE), '-f', 'f32le', '-']);
  return new Float32Array(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + (bytes.length & ~3)));
}

/**
 * Everything the report says about one raw recording.
 * `scene` is false for a real game, which has no frame numbers and no beeps. `last` measures only the newest seconds.
 */
export async function analyzeRecording(tools, file, { scene, from, to, last, pcSound = true, timing }) {
  const info = await probe(tools, file);
  const times = await frameTimes(tools, file, info.startTime);
  const range = last ? { from: (times.at(-1) ?? 0) - last } : { from, to };
  const cells = scene ? await readCells(tools, file) : null;
  // The number drawn in every frame. Null where it cannot be read.
  const ids = cells && cells.map(decodeFrameId);
  const middle = Math.floor(times.length * 0.7);
  const picture = {
    time: times[middle] ?? 0, frames: times.length, decoded: cells?.length ?? null,
    readable: ids ? ids.filter(id => id !== null).length / Math.max(1, ids.length) : null,
    cells: cells?.[middle] ? Array.from(cells[middle]) : null
  };
  const frames = frameStats(times, ids, range);
  const no = reason => ({ offsetMs: unavailable(reason), driftMs: unavailable(reason), jitterMs: unavailable(reason) });
  let sync;
  if (!scene) sync = no('A real game has no reference flash and beep');
  else if (!info.hasAudio) sync = no('The recording has no sound');
  else {
    // The app's mixer always adds a sound track, so a silent track does not mean that Windows provided sound.
    const beeps = findBeeps(await readAudio(tools, file));
    picture.beeps = beeps.length;
    sync = !beeps.length && !pcSound ? no('Windows did not provide the PC sound to the recorder') : syncStats(times, ids, beeps, range);
  }
  const noDelay = reason => ({ startMs: unavailable(reason), behindMs: unavailable(reason) });
  const delay = !scene ? noDelay('A real game has no frame numbers')
    : !timing ? noDelay('Only measured for a recording')
      : delayStats({ ids, ends: await packetEnds(tools, file), ...timing });
  return { info, frames, sync, picture, delay };
}
