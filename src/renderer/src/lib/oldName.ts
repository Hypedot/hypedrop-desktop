/** Carries over what the app remembered under its old name, before anything reads it. See src/main/oldName.ts. */
for (const name of ['last_seen_version', 'seen_welcome']) {
  const old = localStorage.getItem(`hypedrop_${name}`);
  if (old === null) continue;
  if (localStorage.getItem(`bragbolt_${name}`) === null) localStorage.setItem(`bragbolt_${name}`, old);
  localStorage.removeItem(`hypedrop_${name}`);
}
