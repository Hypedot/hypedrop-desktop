export type ReleaseNote = {
  version: string;
  date: string;
  title: string;
  highlights: string[];
  /** Staff-only technical notes, shown only to moderators/devs/head mods. */
  staffHighlights?: string[];
};

export const releaseNotes: ReleaseNote[] = [
  {
    version: 'v1.9.0',
    date: 'January 2027',
    title: 'HypeDrop Is Now Bragbolt',
    highlights: [
      'A new name that is alive: 3D metal letters that breathe, with lightning running through them',
      'Lightning strikes the name when you save a clip, start a recording or reach a new level',
      'The name shows what the app is doing. Its bolt is white when calm, red while recording and violet while live',
      'A new look on every screen, cut from the same sharp shapes as the letters',
      'A new icon: a B with a bolt as its spine',
      'New names to match: the vertical feed HypeReel is now Sparks, the vertical export HypeTrim is now BoltCut, and HypePoints are now Volts',
      'Your clips, settings, level, points and account stay exactly as they were'
    ]
  },
  {
    version: 'v1.8.4',
    date: 'January 2027',
    title: 'Safer Recordings',
    highlights: [
      'Quitting or updating while a clip is still being saved no longer loses it. HypeDrop can finish saving first',
      'Auto game capture only picks the window of your game, never a browser tab or chat that mentions it',
      'Push to talk closes your microphone when you switch to another window',
      'HypeDrop tells you when your microphone is missing, blocked or unplugged, instead of recording without your voice',
      'HypeTrim captions always show up. Two-word captions and ones with % used to disappear, and long ones now wrap onto new lines',
      'HypeTrim can use any 60 seconds of a long clip, not only the first minute',
      'Trimming a WebM video cuts exactly where you chose, and trims no longer leave a hidden second copy on your disk',
      'You are told when the window you stream closes, when an import fails and when sign-in cannot start',
      'Signing out clears your level and badges from the screen',
      'Private streams are switched off for now while we improve them. Public streams work as before'
    ]
  },
  {
    version: 'v1.8.3',
    date: 'December 2026',
    title: 'Fixes for Watch Together and Capture',
    highlights: [
      'Watch Together: turning "Viewers can add links" on or off now works while you are live',
      'If the game window you record is gone, HypeDrop never switches to your whole screen by itself',
      'Private stream chat can be read only by people in that stream'
    ],
    staffHighlights: ['Chat asks the server far less often once the live connection works', 'Needs the database update 20261231235000']
  },
  {
    version: 'v1.8.0',
    date: 'December 2026',
    title: 'Safer Streams, Highlight Studio and Smooth Updates',
    highlights: [
      'Kick, time out or ban viewers right from your chat or the new Viewers list, and delete single messages. It works at once',
      'Make viewers you trust moderators, so they can help while you play',
      'Private streams are private for real: only people with the password of this stream can connect',
      'Nobody can chat under your name, and chat shows the latest messages when you open a stream',
      'Press F10 while you are live to mark a great moment. Only you see the note on screen, your viewers do not',
      'Highlight Studio: open a saved stream from your Library with the scissors button and see every marked moment on its timeline',
      'Turn each moment into its own clip, as it is or as a 9:16 vertical video. Nothing is published until you decide',
      'Choose your own marker key in Settings under Keybinds, next to the keys for recording and instant replay',
      'Updates install in one steady window with a progress bar. No more flicker or empty screen while you wait',
      'Fixed: installing HypeDrop for the first time could stop without a message',
      'Fixed: HypeDrop was opened twice after an update',
      'Everyone needs this update: older versions cannot watch or show streams together with this one'
    ],
    staffHighlights: [
      'Live rooms use private channels, and every connection and chat message is checked by the server',
      'Needs the database updates 20261231200000, 20261231210000 and 20261231220000',
      'Markers are stored with the stream recording in the local library. No database change',
      'The marker key is registered only during a stream, so other programs keep it the rest of the time',
      'Hotkey handling moved from the main process entry file into its own tested module',
      'The app closes only when the installer window is on screen, and the installer closes only when the new version is',
      'A Windows check on GitHub installs a test build, updates it and fails if the screen is ever empty'
    ]
  },
  {
    version: 'v1.7.5',
    date: 'December 2026',
    title: 'Compact LIVE Studio and Audio Controls',
    highlights: [
      'LIVE Studio fits smaller windows more comfortably across landscape, vertical and side-by-side previews',
      'Microphone and desktop meters now reflect channel gain, including when a channel is muted',
      'Studio controls and panel spacing have been refined for quicker access during a broadcast'
    ],
    staffHighlights: [
      'Added a Windows recording benchmark with repeatable capture, replay, frame-loss and audio-sync checks. Reports are saved locally and the benchmark is excluded from the installer',
      'Added regression coverage for effective audio meter gain and compact Studio layouts at multiple window sizes'
    ]
  },
  {
    version: 'v1.7.4',
    date: 'December 2026',
    title: 'LIVE Studio Control Room & Startup Updates',
    highlights: [
      'LIVE Studio brings scenes, sources, audio controls, stream health and quick clip saving into one control room',
      'Switch capture sources during a broadcast and confirm changes that could expose a different screen',
      'HypeTrim 9:16 framing follows the saved studio composition more closely',
      'The Studio fits the available window, with microphone and desktop sound meters and an off-air audio test',
      'A new animated HypeDrop startup screen shows download progress and release notes when an update is available',
      'Profile cosmetics now save with clearer error feedback, and VIP members can customize their name aura at any level'
    ],
    staffHighlights: [
      'Source swaps use a stable compositor or passthrough canvas feed where available. Degraded recording paths show a warning',
      'Broadcast camera holds survive navigation and release when no longer needed. Capture fallback changes require consent',
      'Studio audio meters read Web Audio analyser levels. Test capture is released when stopped, when leaving Studio or when going live',
      'Packaged builds check for updates on startup and can download automatically. Automatic installation is limited to before the main window is shown; explicit restarts are blocked during recording, streaming, watching and saving',
      'Startup notes use public release highlights or updater release metadata. Staff technical notes remain in the authenticated app interface',
      'Cosmetic entitlement validation protects reward ownership and prevents duplicate permanent purchases. Apply the updated Supabase migration before rollout',
      'Source-switch cancellation releases abandoned captures, and audio routing prepares replacement nodes before disconnecting the current source'
    ]
  },
  {
    version: 'v1.7.3',
    date: 'December 2026',
    title: 'Clip Playback, Recording Reliability & Studio Maintenance',
    highlights: [
      'Permanent profile cosmetics: animated name icons, name auras, name fonts, badges and chat flairs now stay equipped through Edit Profile saves and app restarts',
      'Improved local MP4 and WebM playback and seeking in the clip library',
      'Live recordings warn you when a disk error may have left the saved recording incomplete',
      'Bug report webhooks now use the desktop process for delivery'
    ],
    staffHighlights: [
      'Renderer refactor: App.tsx now connects shared state and typed capture, live studio, clip library and account action modules. AGENTS.md documents ownership and coordination for coding agents',
      'Electron web security is enabled. The hype-media protocol restricts local playback to library paths and supports byte-range requests. The splash window is isolated and renderer navigation is blocked',
      'Live recording cleanup only accepts the active temporary recording. Stream write failures are handled and surfaced to the UI',
      'Added regression tests, Windows CI checks and isolated Electron smoke tests for app navigation, local playback, seeking and both HypeTrim export modes',
      'Cosmetic profile writes use the owner-row update path. The accompanying Supabase migration and signed-in persistence check should be verified before release'
    ]
  },
  {
    version: 'v1.7.2',
    date: 'December 2026',
    title: 'HypeReel Feed, HypeTrim & Reliability Polish',
    highlights: [
      'Creator Highlights: New HypeReel vertical highlight feed (<= 60s snap-scrolling theater player), HypeTrim (9:16) vertical clip converter & caption exporter with 1-click posting to HypeReel',
      'Permanent user cosmetics across profile edits and reliable bug reporting from every view'
    ],
    staffHighlights: [
      'Staff & Technical Updates (Mods & Devs): get_hypereel_feed() RPC + duration_sec <= 60 trigger/constraint on public.clips, non-recursive bug_reports RLS policies, dynamic cosmetic column UPDATE grants, createPortal modal drag-region isolation, and silent NSIS auto-updates (quitAndInstall(true, true)).'
    ]
  },
  {
    version: 'v1.7.1',
    date: 'December 2026',
    title: 'Animated Name Icons, Chat Emotes & Bug Report Polish',
    highlights: [
      'Animated Name Icons: PRO members and staff can equip an animated icon beside their display name across Profile, HypeDrop LIVE chat, the Leaderboard, Live Directory and clip cards',
      'Chat Emotes: a compact animated icon picker in the HypeDrop LIVE chat input inserts :icon: tokens that render inline as animated icons',
      'Report a Bug is now one click away: a bug button in the NavRail utility cluster, the Profile & Plan header, and the Bug Triage header all open the bug report flow',
      'Studio micro-interactions: animated icons on the settings gear, capture mic/cam controls, HypeTrim scissors, downloads and clip favorite buttons',
      'Rewards Store polish: clearer reward descriptions and duration labels'
    ],
    staffHighlights: [
      'HEAD MOD User Management tab in Settings: beta key generator with HD-BETA-XXXX-XXXX codes, per-key and copy-all, max-uses control, and an active key list with remaining uses',
      'Team & User Roles: head mods can search users and toggle DEV and MOD role badges via admin RPCs',
      'Bug Triage header quick-submit for moderators',
      'Role badges: HEAD MOD, DEV and MOD pills render across Profile & Plan, Profile, Creator Profile, the leaderboard and chat',
      'Hardened database access: profiles, quests, rewards_catalog, user_quests and user_rewards now have explicit SELECT grants and RLS read policies',
      'Profile progress loading is resilient: tiered column fallback keeps XP, level and badges working even if optional columns are unavailable'
    ]
  },
  {
    version: 'v1.7.0',
    date: 'December 2026',
    title: 'Auto-Clips, HypeTrim, Early Access & Bug Bounty',
    highlights: [
      'Auto-Clips: optional audio spike detection listens for loud reactions while your replay buffer is active and saves them automatically as Auto-Clips with a review tray to Keep or Discard after each session',
      'One-Tap HypeTrim (9:16): export any clip as a vertical 1080x1920 video with Action Center Zoom or Blurred Backdrop framing and an optional burned-in caption',
      'Early Access guest mode: try HypeDrop Studio with no account — capture, instant replay, Auto-Clips, trimming, HypeTrim exports and public HypeDrop LIVE streams all work instantly, and your clips stay on this PC',
      'Invite-only BETA TESTER keys: redeem an HD-BETA code in Settings to unlock the BETA TESTER tag across your profile, clips, chat and the leaderboard',
      'Verified bug bounty: report bugs in-app with automatic version, OS, GPU and encoder diagnostics, and earn Hype Points when moderators verify your report',
      'New Rewards Shop items: Founding Bug Hunter badge, HypeDrop VIP name glow, 7-Day and 30-Day HypeDrop PRO Passes, and a Featured Clip Spotlight',
      'The "Ready to clip" overlay now sits in the top-left corner of your display, shows the real game icon, and the recording pill renders with zero rectangular edges'
    ]
  },
  {
    version: 'v1.6.8',
    date: 'December 2026',
    title: 'Ready to Clip, Progression & Flexible Clips',
    highlights: [
      'A new In-Game "Ready to clip" Hotkey Overlay Card appears the moment HypeDrop Studio detects your game, listing your hotkeys on styled keycaps',
      'The card shows the detected game thumbnail and title, then fades away on its own after a few seconds, and can be toggled in Settings',
      'The borderless HypeDrop Studio recording and replay pill is now fully transparent with clean rounded corners and no stray edges',
      'XP, Hype Points and the daily leaderboard now award and sync reliably across HypeDrop Studio and HypeDrop LIVE',
      'Clip publishing is hardened end to end, so your clips only ever land under your own account',
      'The auto-updater stays calm during local development and never shows a false update error'
    ]
  },
  {
    version: 'v1.6.7',
    date: 'December 2026',
    title: 'HypeDrop Studio Visual Overhaul & Installer Polish',
    highlights: [
      'HypeDrop Studio has been rebuilt around a capture-first layout with the new CaptureFrame at its center',
      'An ambient GameLight now tints the HypeDrop Studio and HypeDrop LIVE workspace to match your active capture',
      'The NavRail collapses so HypeDrop Studio and HypeDrop LIVE give the canvas maximum room',
      'The pinned CaptureBar keeps record, clip and stream controls reachable at all times',
      'The Windows uninstaller text is now fully readable with matched foreground and background colors'
    ]
  },
  {
    version: 'v1.6.6',
    date: 'December 2026',
    title: 'Auto-Updater Reliability & Manual Fallback',
    highlights: [
      'HypeDrop Studio auto-updater errors are now shown with their exact reason instead of failing silently',
      'Update downloads report live progress, and a finished download restarts straight into the new build',
      'An inline "Download Installer" button lets you grab the latest HypeDrop Studio build directly if an in-app update ever fails',
      'The update status is remembered across startup, so HypeDrop Studio and HypeDrop LIVE never miss an available update'
    ]
  },
  {
    version: 'v1.6.5',
    date: 'December 2026',
    title: 'Clip Compression & Startup Updater Fixes',
    highlights: [
      'Clip compression no longer fails with a GPU encoder error: it now forces yuv420p and even dimensions for HypeDrop Studio and HypeDrop LIVE clips',
      'Clip compression retries on the CPU encoder if GPU encoding fails, so exports always complete',
      'HypeDrop Studio now checks for updates the moment it starts, before any window or capture code can fail',
      'A startup crash now triggers an update check and a direct download link instead of a silent failure'
    ]
  },
  {
    version: 'v1.6.4',
    date: 'December 2026',
    title: 'Capture Engine & Replay Reliability',
    highlights: [
      'Recordings now stream straight to disk, fixing long captures that failed above ~134 MB',
      'GPU encoder now falls back across vendors to the CPU, each with valid presets',
      'Instant replays keep only the newest seconds, and HypeDrop LIVE clips save the last 30 seconds',
      'HypeDrop LIVE quit confirmation marks the stream as ended before closing'
    ]
  },
  {
    version: 'v1.6.3',
    date: 'December 2026',
    title: 'Layout & Stability Update',
    highlights: [
      'Centered, full-width layout across all views',
      'Restored all sidebar views and clip library functions',
      'What\'s New modal on launch and cleaner main process'
    ]
  },
  {
    version: 'v1.6.2',
    date: 'December 2026',
    title: 'Hotfix & Update Polish',
    highlights: [
      'Fixed clip card rendering and undefined Watch Together state',
      'Silent post-update relaunch via a hidden helper script',
      'Reduced installer build output by excluding build/dist folders'
    ]
  },
  {
    version: 'v1.6.1',
    date: 'December 2026',
    title: 'Installer, Clipping & UX Refresh',
    highlights: [
      'Full guided Windows installer with choose-location support',
      'Pause clipping, FPS presets and estimated disk usage',
      'Custom clips storage and troubleshooting FAQ',
      'Built-in release notes and update-ready launcher improvements'
    ]
  },
  {
    version: 'v1.6.0',
    date: 'December 2026',
    title: 'Watch Together & Player Progress',
    highlights: [
      'Watch Together parties with synced direct video playback',
      'XP, levels, HypePoints and milestone name cosmetics',
      'Private password-protected streams',
      'Instant Stream-to-Clips recording'
    ]
  },
  {
    version: 'v1.5.2',
    date: 'December 2026',
    title: 'Community & Capture Update',
    highlights: [
      'Live viewer counts and mid-stream quality switching',
      'Permanent follow and clip user IDs',
      'Post-stream recording summaries and save/discard controls',
      'Installer relaunch and capture hot-swap improvements'
    ]
  },
  {
    version: 'v1.5.x',
    date: 'December 2026',
    title: 'Live, Ads & Daily Activity',
    highlights: [
      'HypeDrop LIVE chat, follows and Creator Profiles',
      'Daily activity streak and ad-free Pro placements',
      'Streamer health, volume and fullscreen controls',
      'Stable installer and update handling'
    ]
  }
];
