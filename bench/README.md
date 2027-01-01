# Recording benchmark

Measures what recording costs on a Windows PC, using the app's own recording code. It is a developer tool: it is not part of the installer, and it changes nothing in HypeDrop.

## Run it

You need Windows 10 or 11, Node.js, a main screen of at least 1920x1080 and 4 GB of free space.

```
git fetch
git checkout feat/recorder-h264-experiment
npm install
node bench/run.mjs --check
```

`--check` takes about a minute and only shows whether everything works. Then:

```
node bench/run.mjs            full run, about 15 minutes
node bench/run.mjs --quick    one round, about 3 minutes, not for comparing
node bench/run.mjs --h264     also H.264 on the graphics card, about 10 minutes more
node bench/run.mjs --with-d   also recording and replay together
```

Without Node.js: open the `HypeDrop-Benchmark` download of the "Recorder test builds" workflow and double-click `Start benchmark.cmd`.

Before you start:

- Close HypeDrop, browsers and downloads. Plug a laptop in.
- Set the screen to 60, 120 or 240 Hz.
- Turn PC sound on. Beeps are played, and the report uses them to check sound sync.
- Do not use the computer until it is done. Press **Esc** on the test scene to stop.

The report is saved in `Documents\HypeDrop Benchmark` as `report.html` and `report.json`. Temporary recordings are deleted. A picture of what was recorded from the test scene is saved next to the report, never of a real game.

### Complete or incomplete

A run is only useful when the essential numbers are there: CPU and memory, recording FPS, dropped frames, file sizes, conversion time and, with the test scene, sound sync. If one is missing in any round, the console and the report say **INCOMPLETE** and list what and why.

| Exit code | Meaning |
| --- | --- |
| 0 | Complete |
| 1 | The benchmark stopped before the end |
| 2 | It finished, but essential numbers are missing |

GPU numbers are not essential, because some drivers do not report them.

### `ProcessFrame failed, using existing frame: -2147467259`

Chromium prints this when it asks Windows for a new picture before there is one. It then uses the previous picture again. It is not a failed capture. Whether pictures were really lost is shown by "Dropped frames".

## Modes

| Mode | In the app? |
| --- | --- |
| A. Game only | Yes |
| B. Recording | Yes |
| C. Replay buffer | Yes |
| D. Recording + replay | No. The app stops the buffer while recording. Only with `--with-d` |
| E. Recording, H.264 test | Only with the test switched on in Settings. `--h264` |
| F. Replay buffer, H.264 test | Only with the test switched on in Settings. `--h264` |
| G. Recording, prototype | No. Another program, see below. `--prototype` |

E and F are skipped when the graphics card does not pass a real encoding test, and the report says why. They fail when the app went back to VP8 during the run. When they ran but the graphics card's encoder was idle, the report warns that the processor did the work.

A full run has 3 rounds, each in a different order: 20 s warm-up, 60 s measured, 15 s rest.

## A real game

```
node bench/run.mjs --window "part of the window title" --presentmon "C:\Tools\PresentMon.exe"
```

Use a borderless window and an offline or built-in benchmark scene, and play the same thing every time.

Game FPS needs the [PresentMon console program](https://github.com/GameTechDev/PresentMon/releases). It reads Windows' own frame events and puts nothing into the game. It may need a terminal opened as administrator. Without it, game FPS is "Unavailable". Dropped frames are estimates in a real game, and sound sync is unavailable.

## How each number is measured

| Number | Source |
| --- | --- |
| Recorder CPU and memory | Windows process data for the recorder and everything it starts: main process, page, GPU process, capture and audio services, FFmpeg. Memory is private memory |
| Whole-PC CPU and memory | Node.js `os` |
| GPU and video encoder | Windows GPU engine counters. The busiest engine, like Task Manager |
| Time per frame, stutters | The scene notes the time between its own frames. In a real game, PresentMon does. A stutter took more than twice as long as the middle frame |
| Saving a clip while playing | The same numbers from the moment the clip is saved until it is converted, at least 4 seconds |
| Delay to the first picture | From asking for a recording until the first recorded frame was on the screen. Without the app's countdown |
| Delay from the screen to the app | How old the newest frame is when a piece of the recording arrives. Counted from the start of the screen refresh |
| Recording FPS, pauses | Frame times in the raw recording |
| Dropped frames | Every scene frame carries a number. Missing numbers between the first and last are dropped frames |
| Sound sync | A beep starts with every 120th frame. Offset, drift and variation between the two |
| Conversion | From the moment FFmpeg is asked to convert until the MP4 is ready. Never mixed with the numbers during play |

A number that cannot be measured says "Unavailable" with the reason. It is never shown as 0.

## Testing another recorder

`--prototype "C:\path\recorder.exe"` adds mode G. The program is started like this:

```
recorder.exe --window 1234567 --output "C:\...\file.mkv" --width 1920 --height 1080 --fps 60 --bitrate-kbps 12000
```

- `--window` is the Windows handle (HWND) of the window to record.
- It prints a line that begins with `started` once it records.
- It stops when it reads `stop` from its input, finishes the file and ends with exit code 0 within 30 seconds.
- Any file FFmpeg can read is fine. For sound sync it needs the PC sound in it.

Its processor, memory and graphics card use is counted like the app's own. Start and screen delay are left out, because they depend on how a program reports them.

## Same as the app

`captureActions.tsx`, `clipLibraryActions.tsx`, `desktopCapture.ts`, `liveAudio.ts`, `captureFile.ts`, the preload file, `mediaLibraryIpc.ts` and `encoding.ts` run unchanged. The settings are the app's defaults: 1080p60, 12 Mbps, a 30-second replay and H.264 on the graphics card.

`tests/benchHarness.test.mjs` fails when the app changes in a way that makes this untrue.

## Different from the app

- **No interface.** Its own cost is not included. The app hides its preview while a game is in front, so no preview is missing.
- **No recording timer** over the game.
- **No microphone.** The app mixes one in and runs a noise gate on it.
- **No countdown, sounds or saved Auto-Clips.** The Auto-Clips loudness timer still runs.
- **The window is chosen directly**, not through game detection.
- **"Game only" has an idle recorder window open**, like the app in the background.
- **The raw file is linked or copied before conversion**, because the app deletes it. This is outside the measured time.
- **The sound offset includes the scene's own delay** (sound output and one screen refresh). Compare it between modes, not as an exact value.
- **The counters cost a little CPU.** It is the same in every mode and is not counted as the recorder's.
