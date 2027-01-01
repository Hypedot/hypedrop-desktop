/** CPU, GPU and memory. The Windows part only collects raw counters; the arithmetic is plain functions with tests. */

/** Every result is either { value } or { unavailable: reason }. Nothing is ever reported as 0 because it is missing. */
export const known = value => ({ value });
export const unavailable = reason => ({ unavailable: reason });

/**
 * One PowerShell process for the whole run, writing a line per second. It reads classes whose names are the same
 * in every Windows language, which is not true for performance counter paths.
 */
export function samplerScript(parentPid) {
  return `
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [Text.Encoding]::UTF8
$gpu = $true
while (Get-Process -Id ${Number(parentPid)} -ErrorAction SilentlyContinue) {
  $start = [Diagnostics.Stopwatch]::StartNew()
  try {
    $rows = foreach ($p in Get-CimInstance Win32_Process -Property ProcessId,ParentProcessId,KernelModeTime,UserModeTime,PrivatePageCount,CreationDate,Name) {
      $born = 0; if ($p.CreationDate) { $born = ([DateTimeOffset]$p.CreationDate).ToUnixTimeMilliseconds() }
      "$($p.ProcessId),$($p.ParentProcessId),$($p.KernelModeTime + $p.UserModeTime),$($p.PrivatePageCount),$born,$($p.Name -replace '[,;|]', '')"
    }
    [Console]::WriteLine("P|$([DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds())|" + ($rows -join ';'))
  } catch { [Console]::WriteLine("X|P|" + ($_.Exception.Message -replace '[\\r\\n|]', ' ')) }
  if ($gpu) {
    try {
      $all = @(Get-CimInstance Win32_PerfFormattedData_GPUPerformanceCounters_GPUEngine -Property Name,UtilizationPercentage)
      $busy = foreach ($e in $all) { if ($e.UtilizationPercentage -gt 0) { "$($e.Name)=$($e.UtilizationPercentage)" } }
      [Console]::WriteLine("G|$([DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds())|$($all.Count)|" + ($busy -join ';'))
    } catch { $gpu = $false; [Console]::WriteLine("X|G|" + ($_.Exception.Message -replace '[\\r\\n|]', ' ')) }
  }
  $left = 1000 - $start.ElapsedMilliseconds
  if ($left -gt 0) { Start-Sleep -Milliseconds $left }
}`;
}

export function parseSample(line) {
  const parts = String(line).trim().split('|');
  if (parts[0] === 'P') {
    const processes = (parts[2] || '').split(';').filter(Boolean).map(row => {
      const [pid, parent, time, memory, born, name] = row.split(',');
      // Windows counts processor time in units of 100 nanoseconds.
      return { pid: +pid, parent: +parent, cpuSec: +time / 1e7, memory: +memory, born: +born, name: name || '' };
    });
    return { kind: 'processes', t: +parts[1], processes };
  }
  if (parts[0] === 'G') {
    const engines = (parts[3] || '').split(';').filter(Boolean).flatMap(row => {
      const match = row.match(/^pid_(\d+)_luid_(\w+?)_phys_(\d+)_eng_(\d+)_engtype_(.*)=(\d+(?:\.\d+)?)$/i);
      return match ? [{ pid: +match[1], engine: `${match[2]}/${match[3]}/${match[4]}`, type: match[5].trim() || 'Other', percent: +match[6] }] : [];
    });
    return { kind: 'gpu', t: +parts[1], total: +parts[2], engines };
  }
  if (parts[0] === 'X') return { kind: 'error', source: parts[1], message: parts.slice(2).join(' ').trim() };
  return null;
}

/** The process and everything it started, without the branches that are not part of the recorder. */
export function processTree(processes, root, excluded = []) {
  const found = new Set([root]);
  const skip = new Set(excluded);
  const byPid = new Map(processes.map(process => [process.pid, process]));
  for (let grew = true; grew;) {
    grew = false;
    for (const process of processes) {
      if (found.has(process.pid) || skip.has(process.pid) || !found.has(process.parent)) continue;
      // Windows reuses numbers: a "parent" younger than its child is a different process.
      const parent = byPid.get(process.parent);
      if (parent && parent.born > process.born + 1000) continue;
      found.add(process.pid);
      grew = true;
    }
  }
  return found;
}

const mean = list => list.reduce((sum, value) => sum + value, 0) / list.length;
const within = (list, from, to) => list.filter(sample => sample.t >= from && sample.t <= to);

/** Processor and memory use of the recorder's processes, with child processes, between two moments. */
export function processUsage(samples, { root, excluded, labels = {}, cores, from, to, reason }) {
  const list = within(samples.filter(sample => sample.kind === 'processes'), from, to);
  if (list.length < 3) {
    const why = unavailable(reason || (to - from < 3000 ? 'The step was too short to measure' : 'Windows did not return process data'));
    return { cpu: why, cpuSeconds: why, memoryMb: why, memoryPeakMb: why, breakdown: [] };
  }
  const groups = new Map();
  const memory = [];
  let used = 0;
  const previous = new Map();
  list.forEach((sample, index) => {
    const tree = processTree(sample.processes, root, excluded);
    let total = 0;
    for (const process of sample.processes) {
      if (!tree.has(process.pid)) continue;
      const id = `${process.pid}/${process.born}`;
      const before = previous.get(id);
      // A process that started since the last sample has used all of its time inside this window.
      const delta = before === undefined ? (index ? process.cpuSec : 0) : Math.max(0, process.cpuSec - before);
      previous.set(id, process.cpuSec);
      used += delta;
      total += process.memory;
      const label = labels[process.pid] || process.name;
      const group = groups.get(label) || { label, cpuSec: 0, memory: new Map() };
      group.cpuSec += delta;
      group.memory.set(index, (group.memory.get(index) || 0) + process.memory);
      groups.set(label, group);
    }
    memory.push(total);
  });
  const seconds = (list.at(-1).t - list[0].t) / 1000;
  const percent = value => (value / seconds / cores) * 100;
  return {
    cpu: known(percent(used)),
    cpuSeconds: known(used),
    memoryMb: known(mean(memory) / 1048576),
    memoryPeakMb: known(Math.max(...memory) / 1048576),
    breakdown: [...groups.values()]
      .map(group => ({ label: group.label, cpu: percent(group.cpuSec), memoryMb: mean([...group.memory.values()]) / 1048576 }))
      .sort((a, b) => b.cpu - a.cpu)
  };
}

/** Busiest engine, the way Task Manager shows it, and video encoding on its own. `pids` limits it to some processes. */
export function gpuUsage(samples, { from, to, reason, pidsAt }) {
  const list = within(samples.filter(sample => sample.kind === 'gpu'), from, to);
  if (list.length < 3 || list.every(sample => !sample.total)) {
    const why = unavailable(reason || (to - from < 3000 ? 'The step was too short to measure' : 'The graphics driver does not report usage to Windows'));
    return { gpu: why, encode: why };
  }
  const busiest = [], encode = [];
  for (const sample of list) {
    const allowed = pidsAt?.(sample.t);
    const engines = new Map();
    for (const item of sample.engines) {
      if (allowed && !allowed.has(item.pid)) continue;
      const engine = engines.get(item.engine) || { type: item.type, percent: 0 };
      engine.percent += item.percent;
      engines.set(item.engine, engine);
    }
    const values = [...engines.values()].map(engine => ({ ...engine, percent: Math.min(100, engine.percent) }));
    busiest.push(Math.max(0, ...values.map(engine => engine.percent)));
    encode.push(Math.max(0, ...values.filter(engine => /encode|codec/i.test(engine.type)).map(engine => engine.percent)));
  }
  return { gpu: known(mean(busiest)), encode: known(mean(encode)) };
}

/** Whole-computer processor and memory use, from `os.cpus()` snapshots. */
export function systemUsage(samples, { from, to }) {
  const list = within(samples, from, to);
  if (list.length < 2) return { cpu: unavailable('The step was too short to measure'), memoryMb: unavailable('The step was too short to measure') };
  const busy = list.at(-1).busy - list[0].busy, total = list.at(-1).total - list[0].total;
  return {
    cpu: total > 0 ? known((busy / total) * 100) : unavailable('Windows did not return processor times'),
    memoryMb: known(mean(list.map(sample => sample.memory)) / 1048576)
  };
}

/**
 * What a player feels, from the time between frames. An average hides a stutter: 59 quick frames and one of
 * a quarter second still make 48 FPS.
 */
export function frameTimeStats(times) {
  const sorted = [...times].sort((a, b) => a - b);
  const slowest = sorted.slice(-Math.max(1, Math.round(sorted.length / 100)));
  const usual = sorted[sorted.length >> 1];
  return {
    fps: known(1000 / mean(sorted)),
    low: known(1000 / mean(slowest)),
    time99: known(sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.99))]),
    stutters: known((sorted.filter(time => time > usual * 2).length / sorted.length) * 100)
  };
}
export const noFrameTimes = reason => ({ fps: unavailable(reason), low: unavailable(reason), time99: unavailable(reason), stutters: unavailable(reason) });

/**
 * Frame times from a PresentMon file. Uses the swap chain that showed the most frames.
 * `first` keeps only the first seconds, for a step that was shorter than the PresentMon run.
 */
export function gameFps(csv, seconds, { first = Infinity } = {}) {
  const lines = String(csv).trim().split(/\r?\n/);
  const header = lines[0]?.split(',').map(name => name.trim().toLowerCase()) || [];
  const column = ['msbetweenpresents', 'frametime', 'msbetweenappstart'].map(name => header.indexOf(name)).find(index => index >= 0);
  if (column === undefined) return noFrameTimes('This PresentMon version writes an unknown format');
  // Version 1 counts in seconds, version 2 in milliseconds.
  const clock = ['timeinseconds', 'cpustarttime'].map((name, index) => ({ at: header.indexOf(name), unit: index ? 1000 : 1 })).find(item => item.at >= 0);
  let begin = null;
  const chain = header.indexOf('swapchainaddress');
  const chains = new Map();
  for (const line of lines.slice(1)) {
    const cells = line.split(',');
    const ms = parseFloat(cells[column]);
    if (!(ms > 0)) continue;
    if (clock) {
      const now = parseFloat(cells[clock.at]) / clock.unit;
      begin ??= now;
      if (now - begin > first) continue;
    }
    const id = chain < 0 ? '' : cells[chain];
    if (!chains.has(id)) chains.set(id, []);
    chains.get(id).push(ms);
  }
  const times = [...chains.values()].sort((a, b) => b.length - a.length)[0] || [];
  if (times.length < Math.max(30, Math.min(seconds, first) * 5)) return noFrameTimes('PresentMon saw too few frames of this window');
  return frameTimeStats(times);
}
