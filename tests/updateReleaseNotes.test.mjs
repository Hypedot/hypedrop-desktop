import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';

const bundle = await build({
  entryPoints: ['src/main/updateReleaseNotes.ts'],
  bundle: true, write: false, platform: 'node', format: 'esm'
});
const { getUpdateReleaseSummary } = await import(
  'data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].text).toString('base64')
);

test('matching local notes expose public highlights only', () => {
  const summary = getUpdateReleaseSummary('1.7.4', 'Remote title', 'Remote notes');
  assert.equal(summary.title, 'LIVE Studio Control Room & Startup Updates');
  assert.ok(summary.highlights.length > 0);
  assert.equal(summary.staffHighlights, undefined);
});

test('unknown versions use the matching public updater notes as plain text', () => {
  const summary = getUpdateReleaseSummary('2.0.0', 'New release', [
    { version: '1.9.0', note: 'Old' },
    { version: 'v2.0.0', note: '## What’s new\n- **Scenes** and [clips](https://example.com)\n<script>hello</script>' }
  ]);
  assert.deepEqual(summary, { title: 'New release', highlights: ['What’s new', 'Scenes and clips', 'hello'] });
});

test('missing notes never show notes from a different version', () => {
  assert.equal(getUpdateReleaseSummary('9.0.0', null, [{ version: '8.0.0', note: 'Old' }]), undefined);
});
