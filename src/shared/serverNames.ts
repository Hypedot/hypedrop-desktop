/**
 * Names that live outside this repository. Every installed version, the website and the app share one database, so
 * renaming a column or function there would break everyone who has not updated yet. They are kept in this one place
 * and never shown to players.
 */
export const DB = {
  points: 'hype_points',
  isSpark: 'is_hypereel',
  zaps: 'hypes',
  zappedByMe: 'hyped_by_me',
  zapRows: 'clip_hypes',
  sparksFeed: 'get_hypereel_feed',
  toggleZap: 'toggle_clip_hype'
} as const;

/** Addresses that belong to the project owner. A new domain or repository name only has to be entered here. */
export const WEBSITE = 'https://hyped-rob-run-tracker.pages.dev';
export const DOWNLOAD_PAGE = 'https://github.com/Hypedot/hypedrop-desktop/releases/latest';

/** Quests and rewards get their texts from the database, where some still use the old names. */
export const currentNames = (text: string) => text
  .replace(/hypedrop( studio| desktop)?/gi, 'Bragbolt')
  .replace(/hypereels?/gi, 'Sparks')
  .replace(/hypetrim/gi, 'BoltCut')
  .replace(/hype ?points/gi, 'Volts');
