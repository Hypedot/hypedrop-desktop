export type SettingsTab =
  | 'profile'
  | 'integrations'
  | 'video'
  | 'replay'
  | 'keybinds'
  | 'audio'
  | 'storage'
  | 'publishing'
  | 'overlay'
  | 'updates'
  | 'bugtriage'
  | 'usermgmt';

export const settingsGroups: { category: string; items: { id: SettingsTab; label: string }[] }[] = [
  {
    category: 'Account',
    items: [
      { id: 'profile', label: 'Profile & Plan' },
      { id: 'integrations', label: 'Discord & Web Hub' },
      { id: 'bugtriage', label: 'Bug Triage' },
      { id: 'usermgmt', label: 'User Management' }
    ]
  },
  {
    category: 'Capture',
    items: [
      { id: 'video', label: 'Quality' },
      { id: 'replay', label: 'Replay & Game Detect' },
      { id: 'keybinds', label: 'Keybinds' },
      { id: 'audio', label: 'Audio Sources' }
    ]
  },
  {
    category: 'Clips',
    items: [
      { id: 'storage', label: 'Local Storage' },
      { id: 'publishing', label: 'Cloud Defaults' }
    ]
  },
  {
    category: 'App',
    items: [
      { id: 'overlay', label: 'Overlay & Chimes' },
      { id: 'updates', label: 'Updates & About' }
    ]
  }
];

export const settingsItems = settingsGroups.flatMap(group =>
  group.items.map(item => ({ ...item, category: group.category }))
);

