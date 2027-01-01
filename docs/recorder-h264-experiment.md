# Recorder: VP8 today, H.264 as a test

Status: experiment, **off by default**. For after the Bragbolt release. Nothing changes for players until the numbers from real PCs are in.

Where something was read in Chromium's source, it is version 130.0.6723.191, the one inside Electron 33.4.11. It has to be checked again after an Electron update.

## Findings

### Why VP8 is first

- v1.3.4 asked for VP9 first. v1.4.0 (commit `2ba6f3f`, 28 December 2026) put VP8 first, in the same change that added the check for a valid WebM header. Neither the code nor the commit says why, so only the author can confirm it. A likely reason: VP9 costs the processor much more.
- **No part of the app needs VP8.** With H.264 the header check, the replay buffer, cutting a replay to its newest seconds and the conversion to MP4 all work. Tried with the benchmark, encoded by the processor.
- One reason remains to keep it as the fallback: it works the same on every PC.

### What VP8 costs

Chromium's list of hardware encoders on Windows is H.264, VP9 and AV1. VP8 is not in it. So **today every recording and the replay buffer are encoded by the processor while the game runs, on every graphics card.** NVENC, AMF or Quick Sync only work afterwards, in the conversion.

### `isTypeSupported()` proves nothing

- It compares the name with a fixed list. For H.264 it is `true` on a PC without any video encoder (tried).
- When there is no hardware encoder, or it fails, `MediaRecorder` **silently** uses a processor encoder (OpenH264). No event, no error.
- That is worse than VP8. On the computer used for development, which has no encoder, VP8 reached 24 recorded FPS and processor H.264 reached 10. This is one slow machine, so it shows the direction and not a size.
- Simply putting H.264 first would therefore hurt exactly the PCs that need help most.
- **Stream recordings already have this problem.** `liveStudioActions.tsx` has always asked for H.264 first without any check.

### Traps the check has to avoid

| Trap | What happens |
| --- | --- |
| Asking for 60 FPS | Chromium's Windows encoder claims a maximum of 30, so the question "can you do 60?" is answered with no on every PC. The test asks for 30 |
| Window smaller than 640x480 | `MediaRecorder` quietly uses the processor |
| Odd width or height | H.264 needs even numbers |
| NVIDIA driver 398.58 or older | Chromium blocks its H.264 encoder |
| Settings say 1080p, the window is smaller | The real size of the picture counts |

### Open question: file size

The same limit of 30 means the encoder is told "30 FPS" and gets 60. It may use up to twice the chosen bitrate. The MP4 is not affected, because it is converted again. The temporary file and the replay buffer in memory could be larger. The benchmark shows it under "Raw file size per minute".

## What was changed

- `src/renderer/src/lib/recorderCodec.ts` is the only place that chooses a format. Recording, replay and stream recordings all use it.
- **Test off (default): the same formats as before**, for recordings and for streams.
- **Test on:** the graphics card encodes six pictures in the real size. Only when they come back is H.264 used. Otherwise VP8, for streams as well.
- **When it still fails:** if the recorder cannot start, reports an error or delivers nothing for 3.5 seconds, VP8 takes over on the same recording, and the player is told that the first seconds are missing. H.264 is then not tried again until the app restarts. After the first data it never switches, because one file cannot hold two formats.
- Switch: Settings, Quality, "Test: let the graphics card encode while you play".

### What it cannot do

- The test proves that the encoder works at that moment. It cannot prove that `MediaRecorder` uses it: Chromium does not say. The benchmark checks it from outside, by looking whether the encoder was busy.
- If the encoder fails in the middle of a recording, Chromium continues on the processor without telling the app.

## Deciding

1. **B and C**: VP8, the app as it is.
2. **E and F**: H.264 on the graphics card.
3. **G**: a Rust prototype, only if E and F still cost too much.

Suggested rule, to be agreed before measuring: switch to H.264 if it costs clearly fewer game FPS and fewer stutters than VP8 on most PCs, drops no more frames, and no PC in the table below fails without falling back.

Use only full runs, with the same game scene, from the table "While playing" and "Saving a clip while playing".

## Compatibility testing

Nothing in this table has been tried yet, except the last row. The build computers have no graphics card and reach about 4 FPS in the test scene, so **they say nothing about speed**.

| PC | What to look for | Result |
| --- | --- | --- |
| NVIDIA, GTX 10 series or newer | E and F run, encoder busy. Repeat with ShadowPlay or OBS recording: drivers limit how many encoders run at once | open |
| NVIDIA, driver 398.58 or older | Skipped, records with VP8 | open |
| AMD RX 5000/6000/7000 | Encoder busy (Windows may call it "Video Codec"). Look at the picture in fast scenes | open |
| AMD processor graphics | As above. Shares memory with the game | open |
| Intel processor graphics only | Encoder busy. Compare game FPS carefully, because the same chip draws the game | open |
| Intel Arc | As above | open |
| Laptop with two graphics chips | Which one encodes? The game's FPS may fall from copying between them. Try both choices in Windows' graphics settings | open |
| No encoder, virtual machine, disabled driver | E and F skipped with a reason, the app records with VP8 | E and F were skipped with the right reason on the Windows build computer. Recording with VP8 after the failed test was tried on Linux |

On each PC, also by hand in the test app with the switch on:

- [ ] Record 2 minutes of a game. The clip plays, sound fits, no green or torn picture.
- [ ] Save a replay. It starts cleanly and has the right length.
- [ ] Save a replay after an hour of buffering. Watch the memory in Task Manager.
- [ ] Change the size of a windowed game while recording.
- [ ] Record a window smaller than 640x480 and one with an odd width.
- [ ] Close the game while recording. The clip is still saved.
- [ ] Record at 1440p and 4K, if the screen allows.
- [ ] Trim the clip and export it as 9:16.
- [ ] End a stream and save its recording.
- [ ] Task Manager, Performance, GPU: "Video Encode" moves while recording.
