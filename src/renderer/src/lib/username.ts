import { supabase } from './supabase';

export const USERNAME_HELP = '3–20 letters, numbers or underscores';
const USERNAME_RULE = /^[A-Za-z0-9_]{3,20}$/;
// Handles synced from a provider keep its format, which allows periods and longer names.
const HANDLE_RULE = /^[A-Za-z0-9_.]{2,32}$/;
const FALLBACK_NAME = /^user_(\d{4}|\d{7})$/;

// The client is created without a generated schema, so RPC and table names are untyped.
const db = supabase as any;

async function isUsernameAvailable(username: string, userId?: string): Promise<boolean> {
  const { data, error } = await db.rpc('is_username_available', {
    requested_username: username,
    ...(userId ? { current_user_id: userId } : {})
  });
  if (error) throw error;
  return data === true;
}

export async function assertUsernameAvailable(username: string, userId?: string) {
  if (!USERNAME_RULE.test(username)) throw new Error(`Username must be ${USERNAME_HELP}`);
  if (!(await isUsernameAvailable(username, userId))) throw new Error('Username is already taken');
}

export async function saveUsername(username: string, userId: string) {
  await assertUsernameAvailable(username, userId);
  await storeUsername(username, userId);
}

async function storeUsername(username: string, userId: string) {
  const { error } = await supabase.auth.updateUser({ data: { username } });
  if (error) throw error;
  // Keep an existing stream row, and therefore its watch link, on the new name.
  await db.from('live_streams').update({ username }).eq('user_id', userId);
}

/**
 * The account handle from a connected sign-in provider, if it is usable as a username.
 * Discord keeps the handle in `full_name`; other providers put a real name there, which is never published.
 */
function oauthHandle(user: any): string | undefined {
  for (const identity of user?.identities ?? []) {
    const data = identity.identity_data ?? {};
    const handle = identity.provider === 'discord'
      ? data.full_name || data.name?.split('#')[0]
      : data.preferred_username || data.user_name;
    if (typeof handle === 'string' && HANDLE_RULE.test(handle)) return handle;
  }
}

async function assignUsername(userId: string): Promise<string> {
  // The cached session can be stale, e.g. when the name was chosen on another device.
  const { data, error } = await supabase.auth.getUser();
  if (error) throw error;
  const existing = data.user?.user_metadata?.username;
  if (!existing || FALLBACK_NAME.test(existing)) {
    const handle = oauthHandle(data.user);
    if (handle && (await isUsernameAvailable(handle, userId))) {
      await storeUsername(handle, userId);
      return handle;
    }
  }
  if (existing) {
    await supabase.auth.refreshSession();
    return existing;
  }
  for (let attempt = 0; attempt < 5; attempt++) {
    const candidate = `user_${Math.floor(1000000 + Math.random() * 9000000)}`;
    if (!(await isUsernameAvailable(candidate, userId))) continue;
    await storeUsername(candidate, userId);
    return candidate;
  }
  throw new Error('Could not generate a free username. Please try again.');
}

const pendingNames = new Map<string, Promise<string>>();
const checkedFallbacks = new Set<string>();

/**
 * Returns the account's username. An account with none, or still on a `user_XXXXXXX`
 * fallback, takes its OAuth handle if that is free; otherwise it keeps or gets a fallback.
 */
export function ensureUsername(user: any): Promise<string> {
  const current = user.user_metadata?.username;
  if (current && (!FALLBACK_NAME.test(current) || checkedFallbacks.has(user.id) || !oauthHandle(user))) {
    return Promise.resolve(current);
  }
  let request = pendingNames.get(user.id);
  if (!request) {
    request = assignUsername(user.id)
      .then(name => {
        checkedFallbacks.add(user.id);
        return name;
      })
      .catch(err => {
        // A failed upgrade must not stop someone who already has a name from chatting.
        if (current) return current;
        throw err;
      })
      .finally(() => pendingNames.delete(user.id));
    pendingNames.set(user.id, request);
  }
  return request;
}
