import fs from 'fs';
import { randomUUID } from 'crypto';

/**
 * Publishing is three steps on two services, and any of them can succeed without the answer arriving. What was
 * already tried is written down first, so a retry continues instead of posting the clip a second time.
 */
export type Attempt = {
  key: string;
  /** The uploaded file, and through its address the recognisable part of the published clip. */
  fileName: string;
  uploaded: boolean;
  /** The clip may be in the database, whatever the answer was. */
  inserting: boolean;
  /** The Discord post was sent off. It cannot be checked, so it never happens a second time. */
  announced: boolean;
  startedAt: number;
};

export type DiscordResult = 'none' | 'sent' | 'failed' | 'unknown';

const KEEP_MS = 30 * 24 * 3600 * 1000;

/** Remembers attempts across restarts. A problem with the file never stops anyone from publishing. */
export function createPublishJournal(file: string, now = () => Date.now()) {
  let attempts: Attempt[] = [];
  try {
    const stored = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (Array.isArray(stored)) attempts = stored.filter(item => item?.key && item.fileName && now() - item.startedAt < KEEP_MS);
  } catch { /* nothing was being published */ }
  const write = () => {
    try {
      fs.writeFileSync(`${file}.tmp`, JSON.stringify(attempts));
      fs.renameSync(`${file}.tmp`, file);
    } catch (err) {
      console.error('[Main] Could not remember the publishing step:', err);
    }
  };
  return {
    get: (key: string) => attempts.find(item => item.key === key),
    put(attempt: Attempt) {
      attempts = [...attempts.filter(item => item.key !== attempt.key), { ...attempt }];
      write();
    },
    remove(key: string) {
      attempts = attempts.filter(item => item.key !== key);
      write();
    }
  };
}

type Deps = {
  journal: ReturnType<typeof createPublishJournal>;
  urlOf: (fileName: string) => string;
  /** Resolves to a message when it failed or got no answer. */
  upload: (fileName: string) => Promise<string | null>;
  /** Whether the complete file is online. False also when that could not be found out. */
  isUploaded: (url: string) => Promise<boolean>;
  /** One function per sign-in to try. Each resolves to a message when it failed or got no answer. */
  inserts: ((url: string) => Promise<string | null>)[];
  /** Whether a clip with this address is published, or null when that could not be found out. */
  isPublished: (url: string) => Promise<boolean | null>;
  /** Writes the address into the library on this PC. */
  remember: (url: string) => void;
  announce: ((url: string) => Promise<DiscordResult>) | null;
};

const UNCONFIRMED = 'Bragbolt could not confirm whether the clip is online. Check your connection and publish it again. It will not be posted twice.';

export async function publishClip(key: string, deps: Deps): Promise<{ publicUrl: string; discord: DiscordResult; resumed: boolean }> {
  const { journal, urlOf, isPublished } = deps;
  const earlier = journal.get(key);
  let attempt: Attempt | null = earlier ? { ...earlier } : null;
  const note = (change: Partial<Attempt>) => {
    attempt = { ...attempt!, ...change };
    journal.put(attempt);
  };

  let online = false;
  if (attempt?.inserting) {
    const found = await isPublished(urlOf(attempt.fileName));
    if (found === null) throw new Error(UNCONFIRMED);
    online = found;
  }
  const resumed = online;

  if (!online) {
    // An upload that got no answer may have arrived. If not, a new name avoids half a file under the old one.
    if (attempt && !attempt.uploaded && await deps.isUploaded(urlOf(attempt.fileName))) note({ uploaded: true });
    if (!attempt?.uploaded) {
      attempt = { key, fileName: `desktop/${randomUUID()}.mp4`, uploaded: false, inserting: false, announced: false, startedAt: Date.now() };
      journal.put(attempt);
      const problem = await deps.upload(attempt.fileName);
      if (problem && !await deps.isUploaded(urlOf(attempt.fileName))) throw new Error(problem);
      note({ uploaded: true });
    }

    const url = urlOf(attempt.fileName);
    note({ inserting: true });
    let problem: string | null = null;
    for (const insert of deps.inserts) {
      const error = await insert(url);
      if (!error) { online = true; break; }
      problem ??= error;
      // An error can also mean that only the answer got lost, so look before trying another way.
      const found = await isPublished(url);
      if (found === null) throw new Error(UNCONFIRMED);
      if (found) { online = true; break; }
    }
    if (!online) {
      note({ inserting: false });
      throw new Error(problem || 'The clip could not be published.');
    }
  }

  const publicUrl = urlOf(attempt!.fileName);
  // The clip is online. From here on nothing may look like a failed publication.
  let remembered = true;
  try { deps.remember(publicUrl); } catch (err) {
    remembered = false;
    console.error('[Main] The clip is online, but the library on this PC could not be updated:', err);
  }

  let discord: DiscordResult = 'none';
  if (deps.announce && attempt!.announced) discord = 'unknown';
  else if (deps.announce) {
    note({ announced: true });
    discord = await deps.announce(publicUrl);
  }
  // Without the address in the library the clip still looks unpublished, so the attempt must not be forgotten.
  if (remembered) journal.remove(key);
  return { publicUrl, discord, resumed };
}

/** Whether Discord refused the post, never got it, or may have posted it without us hearing back. */
export function discordFailure(err: any): DiscordResult {
  if (err?.response) return err.response.status >= 500 ? 'unknown' : 'failed';
  return ['ENOTFOUND', 'EAI_AGAIN', 'ECONNREFUSED', 'ERR_INVALID_URL', 'ERR_BAD_OPTION'].includes(err?.code) ? 'failed' : 'unknown';
}
