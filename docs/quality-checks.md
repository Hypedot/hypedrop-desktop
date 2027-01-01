# Desktop quality checks

Use Node.js 24 and run `npm ci` to install dependencies. Run `npm test`, `npm run typecheck` and `npm run build` to check the desktop app. The Windows CI workflow runs the same checks on pushes and pull requests.

The automated tests cover byte ranges, local clip URLs, chat validation, settings navigation and recording writes after a simulated disk error.

## Windows playback and capture smoke test

1. Start the app with `npm run dev` and import an MP4 and a WebM clip.
2. Open each clip in the library, seek through it and open the trimmer and publisher.
3. Record a screen or game with audio, stop and verify the saved clip plays.
4. Save an instant replay and verify its beginning and audio.
5. Start and stop a live broadcast with recording enabled, then save the recording.
6. Verify sign-in, watch-party embeds and optional bug-report webhook delivery in a test account.

The automated checks do not exercise Windows capture devices, external services or the packaged installer.

## Electron media and cosmetics checks

Run `npm run test:media` on Windows. The isolated Electron window checks generated MP4 and WebM playback and seeking from file and localhost origins, both BoltCut portrait exports, and denial of files outside the library. It uses the app's media handler and export code.

If Electron cannot start its OS sandbox, set `BRAGBOLT_TEST_NO_SANDBOX=1` for the test run only. Web security remains enabled. Run the normal test on Windows with the sandbox available before release.

The automated cosmetics test simulates the database and checks saving and reloading aura, font and icon settings. Verify the migration on staging, then equip cosmetics with a signed-in test account and restart the app. Check the settings and chat appearance. Publish a portrait clip and verify playback in the Sparks feed.
