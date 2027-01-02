/** Carries over what the app remembered under its old name, before anything reads it. See src/main/oldName.ts. */
for (const name of ['last_seen_version', 'seen_welcome']) {
  const old = localStorage.getItem(`hypedrop_${name}`);
  if (old === null) continue;
  if (localStorage.getItem(`bragbolt_${name}`) === null) localStorage.setItem(`bragbolt_${name}`, old);
  localStorage.removeItem(`hypedrop_${name}`);
}

// The points of a player without an account are only saved on this PC, and had another name until version 1.8.3.
// Both are there only if the new version was used before it knew this, and then started counting from zero.
try {
  const { hypePoints, ...progress } = JSON.parse(localStorage.getItem('hd_profile_progress') || '{}');
  if (hypePoints !== undefined) localStorage.setItem('hd_profile_progress', JSON.stringify({ ...progress, volts: (Number(progress.volts) || 0) + (Number(hypePoints) || 0) }));
} catch { /* A damaged entry is ignored by the app too. */ }
